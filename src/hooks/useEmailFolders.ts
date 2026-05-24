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
}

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

    const { data } = await (supabase as any)
      .from("email_folders")
      .select("id, account_id, name, display_name, type, unread_count, total_count, is_system")
      .in("account_id", accountIds)
      .order("type", { ascending: true })
      .order("name", { ascending: true });

    setFolders((data as EmailFolder[]) || []);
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
