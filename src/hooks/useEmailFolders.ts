import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface EmailFolder {
  id: string;
  account_id: string;
  name: string;
  display_name: string | null;
  type: string;
  unread_count: number;
  total_count: number;
  is_system: boolean;
  synthetic?: boolean;
}

const FALLBACK_SYSTEM_FOLDERS: Array<{ type: string; label: string }> = [
  { type: "inbox", label: "Inbox" },
  { type: "starred", label: "Starred" },
  { type: "sent", label: "Sent" },
  { type: "drafts", label: "Drafts" },
  { type: "important", label: "Important" },
  { type: "all", label: "All Mail" },
  { type: "archive", label: "Archive" },
  { type: "spam", label: "Spam" },
  { type: "trash", label: "Trash" },
];

/**
 * Load all Gmail/Outlook folders + labels for the current user's connected
 * inbox(es). Subscribes to realtime so counts refresh as messages move.
 */
export const useEmailFolders = () => {
  const { user } = useAuth();
  const [folders, setFolders] = useState<EmailFolder[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFolders = useCallback(async () => {
    if (!user) return;
    const { data: accts } = await supabase
      .from("connected_email_accounts")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true);

    const accountIds = (accts || []).map((a: any) => a.id);
    if (accountIds.length === 0) {
      setFolders([]);
      setLoading(false);
      return;
    }

    const [{ data }, { count: inboxUnreadCount }] = await Promise.all([
      (supabase as any)
        .from("email_folders")
        .select("id, account_id, name, display_name, type, unread_count, total_count, is_system")
        .in("account_id", accountIds)
        .order("type", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("direction", "inbound")
        .eq("is_read", false)
        .eq("is_trashed", false)
        .eq("is_draft", false)
        .eq("is_archived", false),
    ]);

    const nextFolders = ([...(data as EmailFolder[] | null) || []] as EmailFolder[]);
    const fallbackAccountId = accountIds[0];

    for (const fallback of FALLBACK_SYSTEM_FOLDERS) {
      if (nextFolders.some((folder) => folder.type === fallback.type)) continue;
      nextFolders.push({
        id: `synthetic:${fallback.type}`,
        account_id: fallbackAccountId,
        name: fallback.label,
        display_name: fallback.label,
        type: fallback.type,
        unread_count: fallback.type === "inbox" ? inboxUnreadCount ?? 0 : 0,
        total_count: 0,
        is_system: true,
        synthetic: true,
      });
    }

    setFolders(nextFolders);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchFolders();
    const channel = supabase
      .channel("email-folders")
      .on("postgres_changes", { event: "*", schema: "public", table: "email_folders" }, () => fetchFolders())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchFolders]);

  return { folders, loading, refetch: fetchFolders };
};
