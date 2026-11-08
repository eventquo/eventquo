// Folder + message backfill / reconciliation. Replaces the simple time-window
// sync with one that mirrors Gmail/Outlook folders into email_folders and
// keeps email_message_folders membership accurate.
//
// Body: { account_id?: string, full?: boolean, all_accounts?: boolean }
//   - account_id: restrict to one connected account (defaults: all of caller's)
//   - full: ignore delta_cursor and re-page everything (one-time backfill)
//   - all_accounts: service-role only — iterate every active account (used by cron)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { NYLAS_BASE, syncAccountFolders, setEmailFolders, extractFolderIds } from "../_shared/email-folders.ts";
import { ingestNylasMessage } from "../_shared/ingest-email.ts";
import { isAuthFailure, markAccountAuthFailure, clearAccountAuthFailure } from "../_shared/email-account-health.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PAGE_LIMIT = 50;
const MAX_PAGES = 500;
// Stop paging well before the runtime's wall-clock limit; the next run picks up the rest.
const TIME_BUDGET_MS = 90_000;
const MSG_CONCURRENCY = 5;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const startedAt = Date.now();

  try {
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) return json({ error: "NYLAS_API_KEY not configured" }, 500);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    let body: { account_id?: string; full?: boolean; all_accounts?: boolean } = {};
    try { body = await req.json(); } catch { /* ignore */ }

    const admin = createClient(supabaseUrl, serviceKey);

    // Determine caller: service-role (cron) vs user.
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "");
    const isService = bearer && bearer === serviceKey;

    let query = admin
      .from("connected_email_accounts")
      .select("id, user_id, account_id, email_address, delta_cursor")
      .eq("is_active", true);

    // Back-off: never re-hit the provider for grants already flagged as dead,
    // unless this run explicitly targets that one account (a reconnect check).
    if (!body.account_id) query = query.or("needs_reauth.is.null,needs_reauth.eq.false");

    if (isService) {
      if (body.account_id) query = query.eq("id", body.account_id);
      // else: all active accounts (cron path)
    } else {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData } = await userClient.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) return json({ error: "Unauthorized" }, 401);
      query = query.eq("user_id", userId);
      if (body.account_id) query = query.eq("id", body.account_id);
    }

    const { data: accounts } = await query;
    if (!accounts || accounts.length === 0) return json({ ok: true, summary: [] });


    // Cron path: fan out one invocation per account so a slow mailbox can't
    // starve the others or push a single worker past its resource limits.
    if (isService && !body.account_id) {
      const selfUrl = `${supabaseUrl}/functions/v1/sync-inbox-incremental`;
      const calls = accounts.map((a) =>
        fetch(selfUrl, {
          method: "POST",
          headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ account_id: a.id, full: !!body.full }),
        }).then((r) => r.body?.cancel()).catch((e) => console.error(`fan-out ${a.email_address} failed:`, e))
      );
      // @ts-ignore EdgeRuntime is provided by the Supabase runtime
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(Promise.allSettled(calls));
      return json({ ok: true, dispatched: accounts.length }, 202);
    }

    const summary: Array<Record<string, unknown>> = [];

    for (const acct of accounts) {
      try {
        // 1. Sync folder set first so we can attach memberships below.
        const folderMap = await syncAccountFolders(admin, NYLAS_API_KEY, acct);

        // 2. Page through messages. Full = re-paginate; otherwise use received_after delta.
        let pageToken: string | undefined;
        let pages = 0;
        let fetched = 0, inserted = 0, updated = 0;
        let authFailed = false;
        let partial = false;

        const sinceSec = body.full
          ? 0
          : Math.floor((Date.now() - 7 * 86400000) / 1000); // 7d safety window between cron runs

        while (pages < MAX_PAGES) {
          if (Date.now() - startedAt > TIME_BUDGET_MS) { partial = true; break; }
          const url = new URL(`${NYLAS_BASE}/grants/${acct.account_id}/messages`);
          url.searchParams.set("limit", String(PAGE_LIMIT));
          if (sinceSec > 0) url.searchParams.set("received_after", String(sinceSec));
          if (pageToken) url.searchParams.set("page_token", pageToken);

          const res = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${NYLAS_API_KEY}`, Accept: "application/json" },
          });
          if (!res.ok) {
            const text = await res.text();
            console.warn(`sync messages failed for ${acct.email_address}: ${res.status} ${text.substring(0, 200)}`);
            if (isAuthFailure(res.status, text)) {
              authFailed = true;
              await markAccountAuthFailure(
                admin,
                acct.id,
                `Mailbox authorization expired or was revoked (${res.status}). Reconnect this inbox to resume syncing.`,
              );
            }
            break;
          }
          const json = await res.json();
          const messages: any[] = json.data || [];
          fetched += messages.length;

          const handle = async (msg: any) => {
            const ingest = await ingestNylasMessage(
              admin,
              { id: acct.id, user_id: acct.user_id, email_address: acct.email_address },
              msg,
            );
            if (ingest.status === "inserted") inserted++;
            else if (ingest.status === "duplicate") updated++;

            // Always (re)sync folder membership + read flag, regardless of insert vs dup
            const emailId = ingest.emailId;
            if (emailId) {
              const providerFolderIds = extractFolderIds(msg);
              await Promise.all([
                providerFolderIds.length > 0
                  ? setEmailFolders(admin, emailId, acct.id, providerFolderIds)
                  : Promise.resolve(),
                admin
                  .from("emails")
                  .update({
                    is_read: msg.unread === false || msg.unread === undefined ? true : !msg.unread,
                    is_starred: !!msg.starred,
                    provider_updated_at: new Date().toISOString(),
                  })
                  .eq("id", emailId),
              ]);
            }
          };
          for (let i = 0; i < messages.length; i += MSG_CONCURRENCY) {
            await Promise.all(messages.slice(i, i + MSG_CONCURRENCY).map((m) =>
              handle(m).catch((e) => console.warn(`message ingest failed for ${acct.email_address}:`, e))
            ));
          }

          pageToken = json.next_cursor || json.next_page_token || undefined;
          pages++;
          if (!pageToken || messages.length < PAGE_LIMIT) break;
        }

        if (!authFailed) {
          await admin
            .from("connected_email_accounts")
            .update({ last_message_sync_at: new Date().toISOString() })
            .eq("id", acct.id);
          await clearAccountAuthFailure(admin, acct.id);
        }

        summary.push({
          account: acct.email_address,
          folders: folderMap.size,
          needs_reauth: authFailed,
          fetched, inserted, updated, pages, partial,
        });
      } catch (e) {
        console.error(`account ${acct.email_address} sync failed:`, e);
        summary.push({ account: acct.email_address, error: e instanceof Error ? e.message : String(e) });
      }
    }

    return json({ ok: true, summary });
  } catch (err) {
    console.error("sync-inbox-incremental error:", err);
    return json({ error: err instanceof Error ? err.message : "Unknown" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
