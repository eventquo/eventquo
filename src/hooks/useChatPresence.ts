import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

const HEARTBEAT_MS = 30_000;

/**
 * Keeps a live "I have the app open" heartbeat for the signed-in team member so
 * the public chat widget can show who is actually available right now.
 * Stops as soon as the tab/browser closes or the user signs out.
 */
export const useChatPresence = () => {
  const { user, role } = useAuth();
  const { orgId } = useOrgId();
  const [status, setStatus] = useState<"available" | "away">("available");
  const [ready, setReady] = useState(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      accessTokenRef.current = data.session?.access_token ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });
    return () => sub.subscription.unsubscribe();
  }, []);


  const active = !!user && !!orgId && (role === "admin" || role === "staff" || role === "super_admin");

  const beat = useCallback(async () => {
    if (!active || !user || !orgId) return;
    try {
      await supabase.from("chat_presence").upsert(
        {
          org_id: orgId,
          user_id: user.id,
          last_seen_at: new Date().toISOString(),
          manual_status: statusRef.current,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "org_id,user_id" }
      );
    } catch {
      /* non-critical */
    }
  }, [active, user, orgId]);

  // Load existing manual status once
  useEffect(() => {
    if (!active || !user || !orgId) return;
    let cancelled = false;
    supabase
      .from("chat_presence")
      .select("manual_status")
      .eq("org_id", orgId)
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.manual_status === "away") setStatus("away");
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [active, user, orgId]);

  // Heartbeat loop
  useEffect(() => {
    if (!active) return;
    beat();
    const interval = setInterval(beat, HEARTBEAT_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    const onUnload = () => {
      if (!user || !orgId) return;
      // Best-effort: drop the row so we stop showing as available immediately
      try {
        const token = accessTokenRef.current;
        if (!token) return;
        fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/chat_presence?org_id=eq.${orgId}&user_id=eq.${user.id}`,
          {
            method: "DELETE",
            keepalive: true,
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${token}`,
            },
          }
        ).catch(() => {});
      } catch {
        /* ignore */
      }
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", beat);
    window.addEventListener("pagehide", onUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", beat);
      window.removeEventListener("pagehide", onUnload);
    };
  }, [active, beat, user, orgId]);

  const setManualStatus = useCallback(
    async (next: "available" | "away") => {
      setStatus(next);
      statusRef.current = next;
      if (!user || !orgId) return;
      await supabase.from("chat_presence").upsert(
        {
          org_id: orgId,
          user_id: user.id,
          last_seen_at: new Date().toISOString(),
          manual_status: next,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "org_id,user_id" }
      );
    },
    [user, orgId]
  );

  return {
    enabled: active,
    ready,
    status,
    setManualStatus,
    toggle: () => setManualStatus(status === "available" ? "away" : "available"),
  };
};
