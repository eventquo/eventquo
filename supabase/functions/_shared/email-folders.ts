// Shared helpers for Nylas folder/label sync.
// Used by email-webhook, sync-inbox-incremental, and email-action-dispatcher.

import { isAuthFailure, markAccountAuthFailure } from "./email-account-health.ts";

export const NYLAS_BASE = "https://api.us.nylas.com/v3";

const SYNTHETIC_GMAIL_SYSTEM_FOLDERS = [
  { id: "INBOX", name: "Inbox", display_name: "Inbox", type: "inbox" },
  { id: "STARRED", name: "Starred", display_name: "Starred", type: "starred" },
  { id: "IMPORTANT", name: "Important", display_name: "Important", type: "important" },
  { id: "SENT", name: "Sent", display_name: "Sent", type: "sent" },
  { id: "DRAFT", name: "Drafts", display_name: "Drafts", type: "drafts" },
  { id: "TRASH", name: "Trash", display_name: "Trash", type: "trash" },
  { id: "SPAM", name: "Spam", display_name: "Spam", type: "spam" },
  { id: "CATEGORY_PERSONAL", name: "Personal", display_name: "Personal", type: "personal" },
  { id: "CATEGORY_SOCIAL", name: "Social", display_name: "Social", type: "social" },
  { id: "CATEGORY_UPDATES", name: "Updates", display_name: "Updates", type: "updates" },
  { id: "CATEGORY_FORUMS", name: "Forums", display_name: "Forums", type: "forums" },
  { id: "CATEGORY_PROMOTIONS", name: "Promotions", display_name: "Promotions", type: "promotions" },
  { id: "ALL_MAIL", name: "All Mail", display_name: "All Mail", type: "all" },
];

/** Map a Nylas folder/label to one of our canonical types. */
export function classifyFolder(folder: any): string {
  const attrs: string[] = Array.isArray(folder.attributes) ? folder.attributes.map((a: string) => a.toLowerCase()) : [];
  const name = (folder.name || folder.display_name || "").toLowerCase();
  const sys = (folder.system_folder || folder.type || "").toLowerCase();

  const has = (s: string) => attrs.includes(`\\${s}`) || attrs.includes(s) || name === s || sys === s;

  if (has("inbox")) return "inbox";
  if (has("sent")) return "sent";
  if (has("drafts") || has("draft")) return "drafts";
  if (has("trash") || has("deleted") || name === "deleted items" || name === "deleted_items") return "trash";
  if (has("spam") || has("junk")) return "spam";
  if (has("archive") || name === "archive") return "archive";
  if (has("all") || name === "all mail") return "all";
  if (has("important")) return "important";
  if (has("starred") || has("flagged")) return "starred";
  if (has("snoozed") || name === "snoozed") return "snoozed";
  if (has("scheduled") || name === "scheduled") return "scheduled";
  if (name === "category_social" || name === "social") return "social";
  if (name === "category_updates" || name === "updates") return "updates";
  if (name === "category_forums" || name === "forums") return "forums";
  if (name === "category_promotions" || name === "promotions") return "promotions";
  if (name === "category_purchases" || name === "purchases") return "purchases";
  if (name === "category_personal" || name === "personal") return "personal";
  return "custom";
}

/** Upsert a single Nylas folder/label row. */
export async function upsertFolder(
  supabaseAdmin: any,
  accountRowId: string,
  folder: any,
): Promise<{ id: string; type: string }> {
  const type = folder.type && folder.is_system ? String(folder.type) : classifyFolder(folder);
  const providerId = String(folder.id);
  const name = folder.name || folder.display_name || providerId;

  const { data, error } = await supabaseAdmin
    .from("email_folders")
    .upsert(
      {
        account_id: accountRowId,
        provider_folder_id: providerId,
        name,
        display_name: folder.display_name || folder.name || null,
        type,
        unread_count: folder.unread_count ?? 0,
        total_count: folder.total_count ?? 0,
        attributes: folder.attributes || [],
        is_system: type !== "custom",
      },
      { onConflict: "account_id,provider_folder_id" },
    )
    .select("id, type")
    .single();

  if (error) {
    console.error("upsertFolder error:", error);
    throw error;
  }
  return { id: data.id, type: data.type };
}

/**
 * Sync the folder/label set for a single account from Nylas and return a
 * lookup map keyed by provider folder id → { id, type }.
 */
export async function syncAccountFolders(
  supabaseAdmin: any,
  apiKey: string,
  account: { id: string; account_id: string },
): Promise<Map<string, { id: string; type: string }>> {
  const map = new Map<string, { id: string; type: string }>();

  // 1) List user-visible folders/labels.
  const url = `${NYLAS_BASE}/grants/${account.account_id}/folders?limit=200`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  if (res.ok) {
    const json = await res.json();
    const folders: any[] = json.data || [];
    for (const f of folders) {
      try {
        const row = await upsertFolder(supabaseAdmin, account.id, f);
        map.set(String(f.id), row);
      } catch { /* ignore */ }
    }
  } else {
    const text = await res.text();
    console.warn("syncAccountFolders list failed:", res.status, text);
    if (isAuthFailure(res.status, text)) {
      await markAccountAuthFailure(
        supabaseAdmin,
        account.id,
        `Mailbox authorization expired or was revoked (${res.status}). Reconnect this inbox.`,
      );
    }
  }

  // 2) Ensure standard Gmail system folders exist even when the provider API
  //    only returns custom labels for this account.
  for (const folder of SYNTHETIC_GMAIL_SYSTEM_FOLDERS) {
    if (map.has(folder.id)) continue;
    try {
      const row = await upsertFolder(supabaseAdmin, account.id, {
        ...folder,
        attributes: [folder.id],
        unread_count: folder.type === "inbox" ? 0 : 0,
        total_count: 0,
        is_system: true,
      });
      map.set(folder.id, row);
    } catch { /* ignore */ }
  }

  await supabaseAdmin
    .from("connected_email_accounts")
    .update({ last_folder_sync_at: new Date().toISOString() })
    .eq("id", account.id);

  return map;
}

/**
 * Replace the folder membership for an email with the given provider folder ids.
 * Unknown provider ids are skipped silently (will be backfilled on next folder sync).
 */
export async function setEmailFolders(
  supabaseAdmin: any,
  emailId: string,
  accountRowId: string,
  providerFolderIds: string[],
): Promise<void> {
  const ids = (providerFolderIds || []).map(String);

  const { data: folders } = ids.length > 0
    ? await supabaseAdmin
        .from("email_folders")
        .select("id, provider_folder_id, type")
        .eq("account_id", accountRowId)
        .in("provider_folder_id", ids)
    : { data: [] as any[] };

  const rows = (folders || []).map((f: any) => ({ email_id: emailId, folder_id: f.id }));

  // Replace existing memberships
  await supabaseAdmin.from("email_message_folders").delete().eq("email_id", emailId);
  if (rows.length > 0) {
    await supabaseAdmin.from("email_message_folders").insert(rows);
  }

  // Derive convenience flags on emails row. CRITICAL: when the message has no
  // INBOX membership (e.g. archived in Gmail, in All Mail / a custom label /
  // Sent / Spam only), is_archived MUST be true so the EventQuo Inbox mirrors
  // the user's actual Gmail inbox instead of acting like "All Mail".
  const types = new Set((folders || []).map((f: any) => f.type));
  const inInbox = types.has("inbox");
  const inTrash = types.has("trash");
  const inDrafts = types.has("drafts");
  const inSpam = types.has("spam");

  await supabaseAdmin
    .from("emails")
    .update({
      is_trashed: inTrash,
      is_draft: inDrafts,
      // Archived = not currently in Inbox (and not in trash/drafts/spam, which
      // have their own views). Mirrors Gmail semantics: no INBOX label = archived.
      is_archived: !inInbox && !inTrash && !inDrafts && !inSpam,
    })
    .eq("id", emailId);
}

/**
 * Extract a flat list of provider folder ids from a Nylas message payload.
 * Gmail uses `folders` (label ids); Outlook also exposes `folders`.
 */
export function extractFolderIds(message: any): string[] {
  const raw = message.folders || message.folder_ids || message.labels || [];
  if (!Array.isArray(raw)) return [];
  return raw.map((f: any) => (typeof f === "string" ? f : f?.id)).filter(Boolean).map(String);
}
