// Shared helpers for Nylas folder/label sync.
// Used by email-webhook, sync-inbox-incremental, and email-action-dispatcher.

export const NYLAS_BASE = "https://api.us.nylas.com/v3";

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
  const type = classifyFolder(folder);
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
    console.warn("syncAccountFolders list failed:", res.status, await res.text());
  }

  // 2) Gmail system labels are NOT returned by the listing endpoint —
  //    fetch each well-known label by id so users get Inbox/Sent/Trash/etc.
  const GMAIL_SYSTEM_IDS = [
    "INBOX", "SENT", "DRAFT", "TRASH", "SPAM", "IMPORTANT", "STARRED",
    "CATEGORY_PERSONAL", "CATEGORY_SOCIAL", "CATEGORY_UPDATES",
    "CATEGORY_FORUMS", "CATEGORY_PROMOTIONS",
  ];
  for (const sid of GMAIL_SYSTEM_IDS) {
    if (map.has(sid)) continue;
    try {
      const r = await fetch(`${NYLAS_BASE}/grants/${account.account_id}/folders/${sid}`, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      });
      if (!r.ok) continue;
      const j = await r.json();
      const f = j.data;
      if (!f) continue;
      if (!f.display_name && !f.name) f.display_name = sid;
      const row = await upsertFolder(supabaseAdmin, account.id, f);
      map.set(String(f.id || sid), row);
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
  if (!providerFolderIds || providerFolderIds.length === 0) return;

  const { data: folders } = await supabaseAdmin
    .from("email_folders")
    .select("id, provider_folder_id, type")
    .eq("account_id", accountRowId)
    .in("provider_folder_id", providerFolderIds.map(String));

  const rows = (folders || []).map((f: any) => ({ email_id: emailId, folder_id: f.id }));

  // Replace existing memberships
  await supabaseAdmin.from("email_message_folders").delete().eq("email_id", emailId);
  if (rows.length > 0) {
    await supabaseAdmin.from("email_message_folders").insert(rows);
  }

  // Derive convenience flags on emails row
  const types = new Set((folders || []).map((f: any) => f.type));
  await supabaseAdmin
    .from("emails")
    .update({
      is_trashed: types.has("trash"),
      is_draft: types.has("drafts"),
      is_archived: !types.has("inbox") && !types.has("trash") && !types.has("drafts") && !types.has("spam"),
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
