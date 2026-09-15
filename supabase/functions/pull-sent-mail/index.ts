import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { ingestNylasMessage } from "../_shared/ingest-email.ts";
import { isAuthFailure, markAccountAuthFailure, clearAccountAuthFailure } from "../_shared/email-account-health.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const NYLAS_BASE = "https://api.us.nylas.com/v3";

interface PullRequest {
  account_id?: string; // internal connected_email_accounts.id (single-account run)
  backfill_days?: number; // override the cursor with now-N days (e.g. 30 on first connect)
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) {
      return new Response(JSON.stringify({ error: "NYLAS_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Parse optional body
    let body: PullRequest = {};
    if (req.method === "POST") {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }

    // Fetch accounts to process
    let query = supabaseAdmin
      .from("connected_email_accounts")
      .select("id, user_id, account_id, email_address, last_sent_pull_at")
      .eq("is_active", true);

    if (body.account_id) {
      query = query.eq("id", body.account_id);
    } else {
      // Skip mailboxes already flagged as needing reconnection.
      query = query.or("needs_reauth.is.null,needs_reauth.eq.false");
    }

    const { data: accounts, error: accountsErr } = await query;
    if (accountsErr) {
      console.error("Failed to fetch accounts:", accountsErr);
      return new Response(JSON.stringify({ error: accountsErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const summary: Array<Record<string, unknown>> = [];

    for (const acct of accounts || []) {
      try {
        // Determine cursor (UNIX seconds)
        let sinceMs: number;
        if (body.backfill_days && body.backfill_days > 0) {
          sinceMs = Date.now() - body.backfill_days * 24 * 60 * 60 * 1000;
        } else if (acct.last_sent_pull_at) {
          sinceMs = new Date(acct.last_sent_pull_at).getTime();
        } else {
          // First-ever pull with no override: default to last 7 days
          sinceMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
        }
        const sinceSec = Math.floor(sinceMs / 1000);

        // Nylas v3: list messages from Sent folder.
        // `in=SENT` works for Gmail; for IMAP/Outlook the folder name may differ —
        // we fall back to `?sent_after=...` filter which Nylas supports across providers.
        const url = new URL(`${NYLAS_BASE}/grants/${acct.account_id}/messages`);
        url.searchParams.set("in", "SENT");
        url.searchParams.set("limit", "50");
        url.searchParams.set("received_after", String(sinceSec));

        const res = await fetch(url.toString(), {
          headers: {
            Authorization: `Bearer ${NYLAS_API_KEY}`,
            Accept: "application/json",
          },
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
          continue;
        }

        const json = await res.json();
        const messages: any[] = json.data || [];

        let inserted = 0;
        let duplicates = 0;
        let skipped = 0;

        for (const msg of messages) {
          const result = await ingestNylasMessage(
            supabaseAdmin,
            { id: acct.id, user_id: acct.user_id, email_address: acct.email_address },
            msg,
          );
          if (result.status === "inserted") inserted++;
          else if (result.status === "duplicate") duplicates++;
          else skipped++;
        }

        // Update cursor to now
        await supabaseAdmin
          .from("connected_email_accounts")
          .update({ last_sent_pull_at: new Date().toISOString() })
          .eq("id", acct.id);
        await clearAccountAuthFailure(supabaseAdmin, acct.id);

        summary.push({
          account: acct.email_address,
          fetched: messages.length,
          inserted,
          duplicates,
          skipped,
        });
      } catch (acctErr) {
        console.error(`Account ${acct.email_address} failed:`, acctErr);
        summary.push({
          account: acct.email_address,
          status: "error",
          message: acctErr instanceof Error ? acctErr.message : String(acctErr),
        });
      }
    }

    return new Response(
      JSON.stringify({ ok: true, processed: (accounts || []).length, summary }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("pull-sent-mail error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
