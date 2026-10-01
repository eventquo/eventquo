// Outbound action dispatcher — pushes EventQuo state changes (read/unread, star,
// move, trash, untrash, delete) back to Gmail/Outlook via Nylas v3 so the two
// inboxes stay in lock-step. Called optimistically from the UI; the webhook
// then reconciles the authoritative provider state.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { NYLAS_BASE } from "../_shared/email-folders.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type Action =
  | "mark_read"
  | "mark_unread"
  | "star"
  | "unstar"
  | "move"        // payload: { folder_ids: string[] }  (replace folder membership)
  | "add_folder"  // payload: { folder_ids: string[] }  (add label, keep existing — Gmail drag-onto-label behavior)
  | "trash"
  | "untrash"
  | "delete";     // permanent

interface Body {
  email_ids: string[];
  action: Action;
  payload?: Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) {
      return json({ error: "NYLAS_API_KEY not configured" }, 500);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify caller
    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return json({ error: "Unauthorized" }, 401);

    const body = (await req.json()) as Body;
    if (!body?.email_ids?.length || !body.action) {
      return json({ error: "email_ids and action required" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Load emails + accounts; enforce ownership server-side.
    const { data: emails } = await admin
      .from("emails")
      .select("id, account_id, external_message_id, user_id, is_read, is_starred, is_trashed, sync_version")
      .in("id", body.email_ids);

    if (!emails || emails.length === 0) return json({ ok: true, processed: 0 });

    const accountIds = [...new Set(emails.map((e) => e.account_id).filter(Boolean))];
    const { data: accounts } = await admin
      .from("connected_email_accounts")
      .select("id, user_id, account_id")
      .in("id", accountIds as string[]);

    const accountMap = new Map((accounts || []).map((a) => [a.id, a]));

    // Resolve folder ids if move/add_folder action
    let moveFolderProviderIds: string[] = [];
    let targetFolderIds: string[] = [];
    let targetIncludesInbox = false;
    if (body.action === "move" || body.action === "add_folder") {
      targetFolderIds = (body.payload?.folder_ids as string[]) || [];
      if (targetFolderIds.length === 0) return json({ error: "folder_ids required" }, 400);
      const { data: folders } = await admin
        .from("email_folders")
        .select("id, provider_folder_id, type")
        .in("id", targetFolderIds);
      moveFolderProviderIds = (folders || []).map((f: any) => f.provider_folder_id).filter(Boolean);
      targetIncludesInbox = (folders || []).some((f: any) => f.type === "inbox");
    }

    const results: Array<Record<string, unknown>> = [];

    // Accounts the caller may act on: their own, or ones shared with their org.
    const allowedAccounts = new Set<string>();
    for (const a of accounts || []) {
      if (a.user_id === userId) { allowedAccounts.add(a.id); continue; }
      const { data: ok } = await userClient.rpc("can_access_shared_email_account", { _account_id: a.id });
      if (ok) allowedAccounts.add(a.id);
    }

    for (const e of emails) {
      const acct = accountMap.get(e.account_id || "");
      if (!acct || !allowedAccounts.has(acct.id)) {
        results.push({ email_id: e.id, status: "forbidden" });
        continue;
      }
      if (!e.external_message_id) {
        results.push({ email_id: e.id, status: "skipped_no_external_id" });
        continue;
      }

      // Optimistic local update — webhook will reconcile authoritative state.
      const localPatch: Record<string, unknown> = { sync_version: (e.sync_version || 0) + 1 };
      switch (body.action) {
        case "mark_read":   localPatch.is_read = true; break;
        case "mark_unread": localPatch.is_read = false; break;
        case "star":        localPatch.is_starred = true; break;
        case "unstar":      localPatch.is_starred = false; break;
        case "trash":       localPatch.is_trashed = true; break;
        case "untrash":     localPatch.is_trashed = false; break;
        case "delete":      localPatch.is_trashed = true; break;
        case "move":
          // Moving into a label takes the message out of the Inbox (Gmail drag behavior)
          localPatch.is_archived = !targetIncludesInbox;
          localPatch.is_trashed = false;
          break;
      }
      await admin.from("emails").update(localPatch).eq("id", e.id);

      // Keep local folder membership in step so the label view is correct right away
      if (body.action === "move" || body.action === "add_folder") {
        if (body.action === "move") {
          await admin.from("email_message_folders").delete().eq("email_id", e.id);
        }
        await admin
          .from("email_message_folders")
          .upsert(
            targetFolderIds.map((fid) => ({ email_id: e.id, folder_id: fid })),
            { onConflict: "email_id,folder_id" },
          );
      }

      // Build provider request
      let providerOk = false;
      let providerErr: string | null = null;
      try {
        if (body.action === "delete") {
          const res = await nylasFetch(
            NYLAS_API_KEY,
            `${NYLAS_BASE}/grants/${acct.account_id}/messages/${e.external_message_id}`,
            { method: "DELETE" },
          );
          providerOk = res.ok;
          if (!res.ok) providerErr = await res.text();
        } else {
          const updateBody: Record<string, unknown> = {};
          if (body.action === "mark_read") updateBody.unread = false;
          if (body.action === "mark_unread") updateBody.unread = true;
          if (body.action === "star") updateBody.starred = true;
          if (body.action === "unstar") updateBody.starred = false;
          if (body.action === "trash" || body.action === "untrash" || body.action === "move") {
            // Use folder swap — caller passes resolved provider ids
            updateBody.folders = await resolveTargetFolderIds(admin, acct, body.action, moveFolderProviderIds);
          }
          if (body.action === "add_folder") {
            // Union current folder membership with the new target(s) — Gmail "add label" behavior.
            const { data: current } = await admin
              .from("email_message_folders")
              .select("email_folders!inner(provider_folder_id)")
              .eq("email_id", e.id);
            const currentIds: string[] = (current || [])
              .map((r: any) => r.email_folders?.provider_folder_id)
              .filter(Boolean);
            const merged = Array.from(new Set([...currentIds, ...moveFolderProviderIds]));
            updateBody.folders = merged;
          }
          const res = await nylasFetch(
            NYLAS_API_KEY,
            `${NYLAS_BASE}/grants/${acct.account_id}/messages/${e.external_message_id}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updateBody),
            },
          );
          providerOk = res.ok;
          if (!res.ok) providerErr = await res.text();
        }
      } catch (err) {
        providerErr = err instanceof Error ? err.message : String(err);
      }

      // Log to pending actions table for audit / retry visibility
      await admin.from("email_pending_actions").insert({
        account_id: acct.id,
        email_id: e.id,
        external_message_id: e.external_message_id,
        action: body.action,
        payload: (body.payload || {}) as any,
        status: providerOk ? "done" : "failed",
        last_error: providerErr,
        processed_at: new Date().toISOString(),
        attempts: 1,
      });

      results.push({ email_id: e.id, status: providerOk ? "ok" : "failed", error: providerErr });
    }

    return json({ ok: true, results });
  } catch (err) {
    console.error("email-action-dispatcher error:", err);
    return json({ error: err instanceof Error ? err.message : "Unknown" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function nylasFetch(apiKey: string, url: string, init: RequestInit) {
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      ...(init.headers || {}),
    },
  });
}

/** Resolve which provider folder ids the message should belong to after the action. */
async function resolveTargetFolderIds(
  admin: any,
  acct: { id: string; account_id: string },
  action: string,
  moveTargets: string[],
): Promise<string[]> {
  if (action === "move") return moveTargets;

  // For trash/untrash we look up the canonical folder id for the account.
  const targetType = action === "trash" ? "trash" : "inbox";
  const { data } = await admin
    .from("email_folders")
    .select("provider_folder_id")
    .eq("account_id", acct.id)
    .eq("type", targetType)
    .limit(1);
  return (data || []).map((f: any) => f.provider_folder_id);
}
