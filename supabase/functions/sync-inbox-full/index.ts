// Full inbox backfill — pulls all Nylas messages (inbound + sent) for a connected
// account and ingests them via the shared ingestNylasMessage helper. The ingest
// helper auto-matches contacts by email, so each ingested message gets a `client_id`
// when a matching contact exists, which makes them appear in that contact's
// communications timeline (sorted by date).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { ingestNylasMessage } from "../_shared/ingest-email.ts";
import { syncAccountFolders, setEmailFolders, extractFolderIds } from "../_shared/email-folders.ts";
import { isAuthFailure, markAccountAuthFailure, clearAccountAuthFailure } from "../_shared/email-account-health.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const NYLAS_BASE = "https://api.us.nylas.com/v3";
const PAGE_LIMIT = 50;
const MAX_PAGES = 500; // 25k messages cap per run as a safety bound

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) {
      return new Response(JSON.stringify({ error: "NYLAS_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify caller
    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    let body: { account_id?: string; days?: number } = {};
    try { body = await req.json(); } catch { /* ignore */ }

    // Default to last 365 days when not specified; 0 means no time filter (full history)
    const days = typeof body.days === "number" ? body.days : 365;

    // Fetch user's active accounts (optionally filter by account_id)
    let query = supabaseAdmin
      .from("connected_email_accounts")
      .select("id, user_id, account_id, email_address")
      .eq("user_id", userId)
      .eq("is_active", true);
    if (body.account_id) query = query.eq("id", body.account_id);
    else query = query.or("needs_reauth.is.null,needs_reauth.eq.false");

    const { data: accounts, error: accountsErr } = await query;
    if (accountsErr) {
      return new Response(JSON.stringify({ error: accountsErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!accounts || accounts.length === 0) {
      return new Response(JSON.stringify({ ok: true, processed: 0, summary: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const summary: Array<Record<string, unknown>> = [];

    for (const acct of accounts) {
      let inserted = 0;
      let duplicates = 0;
      let skipped = 0;
      let fetched = 0;
      let pageToken: string | undefined;
      let pages = 0;
      let authFailed = false;

      try {
        await syncAccountFolders(supabaseAdmin, NYLAS_API_KEY, acct);

        while (pages < MAX_PAGES) {
          const url = new URL(`${NYLAS_BASE}/grants/${acct.account_id}/messages`);
          url.searchParams.set("limit", String(PAGE_LIMIT));
          if (days > 0) {
            const sinceSec = Math.floor((Date.now() - days * 86400000) / 1000);
            url.searchParams.set("received_after", String(sinceSec));
          }
          if (pageToken) url.searchParams.set("page_token", pageToken);

          const res = await fetch(url.toString(), {
            headers: { Authorization: `Bearer ${NYLAS_API_KEY}`, Accept: "application/json" },
          });
          if (!res.ok) {
            const text = await res.text();
            console.warn(`Nylas list failed for ${acct.email_address}: ${res.status} ${text.substring(0, 200)}`);
            const needsReauth = isAuthFailure(res.status, text);
            if (needsReauth) {
              await markAccountAuthFailure(
                supabaseAdmin,
                acct.id,
                `Mailbox authorization expired or was revoked (${res.status}). Reconnect this inbox to resume syncing.`,
              );
            }
            summary.push({ account: acct.email_address, status: "error", code: res.status, needs_reauth: needsReauth });
            authFailed = true;
            break;
          }

          const json = await res.json();
          const messages: any[] = json.data || [];
          fetched += messages.length;

          for (const msg of messages) {
            const result = await ingestNylasMessage(
              supabaseAdmin,
              { id: acct.id, user_id: acct.user_id, email_address: acct.email_address },
              msg,
            );
            if (result.emailId) {
              const providerFolderIds = extractFolderIds(msg);
              if (providerFolderIds.length > 0) {
                await setEmailFolders(supabaseAdmin, result.emailId, acct.id, providerFolderIds);
              }
              await supabaseAdmin
                .from("emails")
                .update({
                  is_read: msg.unread === false || msg.unread === undefined ? true : !msg.unread,
                  is_starred: !!msg.starred,
                  provider_updated_at: new Date().toISOString(),
                })
                .eq("id", result.emailId);
            }
            if (result.status === "inserted") inserted++;
            else if (result.status === "duplicate") duplicates++;
            else skipped++;
          }

          pageToken = json.next_cursor || json.next_page_token || undefined;
          pages++;
          if (!pageToken || messages.length < PAGE_LIMIT) break;
        }

        if (authFailed) continue;
        await clearAccountAuthFailure(supabaseAdmin, acct.id);

        summary.push({
          account: acct.email_address,
          fetched, inserted, duplicates, skipped, pages,
        });
      } catch (e) {
        console.error(`Account ${acct.email_address} failed:`, e);
        summary.push({
          account: acct.email_address,
          status: "error",
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return new Response(
      JSON.stringify({ ok: true, processed: accounts.length, summary }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("sync-inbox-full error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
