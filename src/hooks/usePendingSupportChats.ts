import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface PendingSupportChat {
  orgId: string;
  orgName: string;
  lastMessage: string;
  lastAt: string;
}

interface SupportMessageRow {
  org_id: string | null;
  content: string | null;
  created_at: string | null;
  sender_role: string | null;
}

const PAGE_SIZE = 1000;
const POLL_MS = 60_000;

async function fetchAllSupportMessages() {
  const rows: SupportMessageRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("support_messages")
      .select("org_id, content, created_at, sender_role")
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    const batch = ((data || []) as SupportMessageRow[]).filter((row) => row.org_id && row.created_at);
    rows.push(...batch);

    if (batch.length < PAGE_SIZE) break;
  }

  return rows;
}

export function usePendingSupportChats({ enabled = true }: { enabled?: boolean } = {}) {
  const { user, role } = useAuth();
  const [pendingChats, setPendingChats] = useState<PendingSupportChat[]>([]);
  const [loading, setLoading] = useState(true);
  const refreshInFlight = useRef(false);
  const refreshQueued = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canLoad = enabled && !!user && role === "super_admin";

  const refresh = useCallback(async () => {
    if (!canLoad) {
      setPendingChats([]);
      setLoading(false);
      return;
    }

    if (refreshInFlight.current) {
      refreshQueued.current = true;
      return;
    }

    refreshInFlight.current = true;
    try {
      const messages = await fetchAllSupportMessages();
      const latestByOrg = new Map<string, SupportMessageRow>();

      messages.forEach((message) => {
        if (!message.org_id || latestByOrg.has(message.org_id)) return;
        latestByOrg.set(message.org_id, message);
      });

      const pendingRows = Array.from(latestByOrg.entries()).filter(([, message]) => message.sender_role === "admin");
      const orgIds = pendingRows.map(([orgId]) => orgId);
      let orgNames = new Map<string, string>();

      if (orgIds.length > 0) {
        const { data: orgs } = await supabase
          .from("organizations")
          .select("id, name")
          .in("id", orgIds);

        orgNames = new Map((orgs || []).map((org) => [org.id, org.name || "Unknown account"]));
      }

      setPendingChats(
        pendingRows
          .map(([orgId, message]) => ({
            orgId,
            orgName: orgNames.get(orgId) || "Unknown account",
            lastMessage: message.content || "New support message",
            lastAt: message.created_at || new Date().toISOString(),
          }))
          .sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime()),
      );
    } catch {
      setPendingChats([]);
    } finally {
      setLoading(false);
      refreshInFlight.current = false;
      if (refreshQueued.current) {
        refreshQueued.current = false;
        setTimeout(() => { refresh(); }, 300);
      }
    }
  }, [canLoad]);

  const scheduleRefresh = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { refresh(); }, 500);
  }, [refresh]);

  useEffect(() => {
    if (!canLoad) {
      setPendingChats([]);
      setLoading(false);
      return;
    }

    refresh();
    const channel = supabase
      .channel(`pending-support-chats-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, scheduleRefresh)
      .subscribe();
    const tick = setInterval(refresh, POLL_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [canLoad, refresh, scheduleRefresh, user]);

  const latestChat = useMemo(() => pendingChats[0] || null, [pendingChats]);

  return {
    pendingChats,
    latestChat,
    count: pendingChats.length,
    loading,
    refresh,
  };
}
