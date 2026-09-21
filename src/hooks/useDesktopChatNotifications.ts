import { useCallback, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/**
 * Shows a native desktop notification when a new web chat / support chat
 * message arrives while the app is open in a browser.
 */

const PERMISSION_ASKED_KEY = "eq-desktop-notify-asked";

function canNotify() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function requestDesktopNotificationPermission() {
  if (!canNotify()) return Promise.resolve<NotificationPermission>("denied");
  if (Notification.permission !== "default") return Promise.resolve(Notification.permission);
  try {
    return Notification.requestPermission();
  } catch {
    return Promise.resolve<NotificationPermission>("denied");
  }
}

function showDesktopNotification(title: string, body: string, url: string, tag: string) {
  if (!canNotify() || Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, {
      body,
      tag,
      icon: "/pwa-icon-192.png",
      badge: "/pwa-icon-192.png",
    });
    n.onclick = () => {
      window.focus();
      if (window.location.pathname + window.location.search !== url) {
        window.location.href = url;
      }
      n.close();
    };
  } catch {
    // Notification constructor unavailable (e.g. some mobile browsers)
  }
}

export function useDesktopChatNotifications() {
  const { user, role } = useAuth();
  const isSuperAdmin = role === "super_admin";
  const seen = useRef<Set<string>>(new Set());

  // Ask once, on the first interaction in the app (browsers want a gesture).
  useEffect(() => {
    if (!user || !canNotify()) return;
    if (Notification.permission !== "default") return;
    if (sessionStorage.getItem(PERMISSION_ASKED_KEY) === "1") return;

    const ask = () => {
      sessionStorage.setItem(PERMISSION_ASKED_KEY, "1");
      requestDesktopNotificationPermission();
      window.removeEventListener("pointerdown", ask);
    };
    window.addEventListener("pointerdown", ask, { once: true });
    return () => window.removeEventListener("pointerdown", ask);
  }, [user]);

  const notifyOnce = useCallback((id: string, title: string, body: string, url: string, tag: string) => {
    if (seen.current.has(id)) return;
    seen.current.add(id);
    showDesktopNotification(title, body, url, tag);
  }, []);

  useEffect(() => {
    if (!user || !canNotify()) return;

    const chatUrl = isSuperAdmin ? "/super-admin/support?tab=website" : "/admin/messages";
    const supportUrl = isSuperAdmin ? "/super-admin/support?tab=support" : "/admin/support";

    const channel = supabase
      .channel(`desktop-notify-${user.id}`)
      // Website / live chat messages from visitors and clients
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        async (payload) => {
          const row = payload.new as { id: string; content: string | null; sender_role: string | null; client_id: string | null };
          if (row.sender_role !== "client") return;

          let name = "Website visitor";
          if (row.client_id) {
            const { data } = await supabase
              .from("clients")
              .select("first_name, last_name")
              .eq("id", row.client_id)
              .maybeSingle();
            const full = [data?.first_name, data?.last_name].filter(Boolean).join(" ").trim();
            if (full) name = full;
          }

          notifyOnce(
            row.id,
            `New chat from ${name}`,
            row.content || "New message",
            chatUrl,
            "eq-web-chat",
          );
        },
      )
      // Support chat messages
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages" },
        (payload) => {
          const row = payload.new as { id: string; content: string | null; sender_role: string | null };
          const incoming = isSuperAdmin ? "admin" : "super_admin";
          if (row.sender_role !== incoming) return;

          notifyOnce(
            row.id,
            isSuperAdmin ? "New support chat" : "Reply from EventQuo support",
            row.content || "New message",
            supportUrl,
            "eq-support-chat",
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, isSuperAdmin, notifyOnce]);
}
