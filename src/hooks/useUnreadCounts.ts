import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface UnreadCounts {
  email: number;
  sms: number;
  chat: number;
  support: number;
  voicemail: number;
  total: number;
}

const EMPTY: UnreadCounts = { email: 0, sms: 0, chat: 0, support: 0, voicemail: 0, total: 0 };

/**
 * Single source of truth for unread counts across every conversation channel.
 * Used by the sidebar badge and the Conversations channel tabs so the numbers agree.
 */
export function useUnreadCounts() {
  const { user } = useAuth();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [counts, setCounts] = useState<UnreadCounts>(EMPTY);

  useEffect(() => {
    if (!user) { setOrgId(null); setCounts(EMPTY); return; }
    supabase.rpc("get_user_org_id").then(({ data }) => { if (data) setOrgId(data as string); });
  }, [user]);

  const inFlightRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {

    const safeCount = async (p: PromiseLike<{ count: number | null; error: any }>) => {
      try {
        const { count, error } = await p;
        if (error) return 0;
        return count ?? 0;
      } catch {
        return 0;
      }
    };

    const [email, sms, chat, support, voicemail] = await Promise.all([
      // Emails have no org_id — RLS scopes them to mailboxes owned by this org's admins.
      safeCount(
        supabase.from("emails")
          .select("id", { count: "exact", head: true })
          .eq("direction", "inbound")
          .eq("is_read", false)
          .not("is_archived", "is", true)
          .not("is_trashed", "is", true)
          .not("is_draft", "is", true) as any
      ),
      safeCount(
        (supabase.from("sms_log" as any) as any)
          .select("id", { count: "exact", head: true })
          .eq("org_id", orgId)
          .eq("direction", "inbound")
          .eq("is_read", false)
      ),
      safeCount(
        supabase.from("chat_messages")
          .select("id", { count: "exact", head: true })
          .eq("read", false)
          .eq("sender_role", "client") as any
      ),
      safeCount(
        supabase.from("support_messages")
          .select("id", { count: "exact", head: true })
          .eq("org_id", orgId)
          .eq("read", false)
          .eq("sender_role", "super_admin") as any
      ),
      safeCount(
        (supabase.from("voicemails" as any) as any)
          .select("id", { count: "exact", head: true })
          .eq("org_id", orgId)
          .eq("is_read", false)
      ),
    ]);

    setCounts({
      email, sms, chat, support, voicemail,
      total: email + sms + chat + support + voicemail,
    });
    } finally {
      inFlightRef.current = false;
    }
  }, [orgId]);

  // Coalesce bursts of realtime events into a single refresh
  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { refresh(); }, 4000);
  }, [refresh]);

  useEffect(() => {
    if (!orgId) return;
    refresh();
    const tables = ["emails", "sms_log", "chat_messages", "support_messages", "voicemails"];
    const channel = supabase.channel(`unread-counts-${orgId}`);
    tables.forEach((table) => {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => scheduleRefresh());
    });
    channel.subscribe();
    const tick = setInterval(refresh, 2 * 60 * 1000);
    return () => {
      clearInterval(tick);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [orgId, refresh, scheduleRefresh]);

  return { counts, refresh, orgId };
}
