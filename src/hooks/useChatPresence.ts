import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

const HEARTBEAT_MS = 30_000;

/**
 * Keeps a live "I have the app open" heartbeat for the signed-in team member so
 * the public chat widget can show who is actually available right now.
 * Stops as soon as the tab/browser closes, the user signs out, or the computer
 * has been idle longer than the user's configured inactivity timeout.
 */
export const useChatPresence = () => {
  const { user, role } = useAuth();
  const { orgId } = useOrgId();
  const [status, setStatus] = useState<"available" | "away">("available");
  const [ready, setReady] = useState(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  const accessTokenRef = useRef<string | null>(null);
  // null = idle detection disabled ("Never")
  const idleMinutesRef = useRef<number | null>(15);
  const lastActivityRef = useRef<number>(Date.now());
  const idleRef = useRef(false);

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

  const dropPresence = useCallback(() => {
    if (!user || !orgId) return;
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
  }, [user, orgId]);

  const isIdle = useCallback(() => {
    const mins = idleMinutesRef.current;
    if (!mins) return false;
    return Date.now() - lastActivityRef.current > mins * 60_000;
  }, []);

  const beat = useCallback(async () => {
    if (!active || !user || !orgId) return;
    if (isIdle()) {
      // Transitioned into idle: stop refreshing and drop off immediately.
      if (!idleRef.current) {
        idleRef.current = true;
        dropPresence();
      }
      return;
    }
    idleRef.current = false;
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
  }, [active, user, orgId, isIdle, dropPresence]);

  // Load existing manual status + idle preference once
  useEffect(() => {
    if (!active || !user || !orgId) return;
    let cancelled = false;
    supabase
      .from("profiles")
      .select("chat_idle_minutes")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const mins = (data as any)?.chat_idle_minutes;
        idleMinutesRef.current = mins === null || mins === undefined ? null : Number(mins);
      });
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

  // Heartbeat loop + activity tracking
  useEffect(() => {
    if (!active) return;
    lastActivityRef.current = Date.now();
    beat();
    const interval = setInterval(beat, HEARTBEAT_MS);

    let lastMark = 0;
    const markActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      // Throttle the "came back" beat so noisy events don't spam the database.
      if (idleRef.current && now - lastMark > 2_000) {
        lastMark = now;
        if (statusRef.current === "available") beat();
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        markActivity();
        beat();
      }
    };
    const onUnload = () => dropPresence();

    const activityEvents: (keyof WindowEventMap)[] = [
      "mousemove",
      "keydown",
      "pointerdown",
      "scroll",
      "touchstart",
      "wheel",
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, markActivity, { passive: true })
    );
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pagehide", onUnload);

    return () => {
      clearInterval(interval);
      activityEvents.forEach((evt) => window.removeEventListener(evt, markActivity));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pagehide", onUnload);
    };
  }, [active, beat, dropPresence]);

  const setManualStatus = useCallback(
    async (next: "available" | "away") => {
      setStatus(next);
      statusRef.current = next;
      lastActivityRef.current = Date.now();
      idleRef.current = false;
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
