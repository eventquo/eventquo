import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

const PUSH_ENABLED_KEY = "eq-push-enabled";

export function usePushNotifications() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);

  useEffect(() => {
    const isSupported =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(isSupported);

    if (isSupported) {
      setPermission(Notification.permission);
      setEnabled(localStorage.getItem(PUSH_ENABLED_KEY) === "true");
    }
  }, []);

  // Fetch VAPID public key
  useEffect(() => {
    if (!supported) return;
    supabase.functions
      .invoke("setup-push", { method: "POST", body: {} })
      .then(({ data }) => {
        if (data?.public_key) setVapidPublicKey(data.public_key);
      })
      .catch((e) => console.error("Failed to fetch VAPID key:", e));
  }, [supported]);

  const subscribe = useCallback(async () => {
    if (!supported || !vapidPublicKey) return false;
    setLoading(true);

    try {
      // Request permission
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setLoading(false);
        return false;
      }

      // Get service worker registration
      const registration = await navigator.serviceWorker.ready;

      // Subscribe to push
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey).buffer as ArrayBuffer,
      });

      const subJson = subscription.toJSON();

      // Send to backend
      const { error } = await supabase.functions.invoke("subscribe-push", {
        body: {
          action: "subscribe",
          subscription: {
            endpoint: subJson.endpoint,
            keys: subJson.keys,
          },
        },
      });

      if (error) throw error;

      setEnabled(true);
      localStorage.setItem(PUSH_ENABLED_KEY, "true");
      setLoading(false);
      return true;
    } catch (e) {
      console.error("Push subscribe error:", e);
      setLoading(false);
      return false;
    }
  }, [supported, vapidPublicKey]);

  const unsubscribe = useCallback(async () => {
    setLoading(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
      }

      await supabase.functions.invoke("subscribe-push", {
        body: { action: "unsubscribe" },
      });

      setEnabled(false);
      localStorage.removeItem(PUSH_ENABLED_KEY);
    } catch (e) {
      console.error("Push unsubscribe error:", e);
    }
    setLoading(false);
  }, []);

  const toggle = useCallback(async () => {
    if (enabled) {
      await unsubscribe();
    } else {
      await subscribe();
    }
  }, [enabled, subscribe, unsubscribe]);

  return { supported, permission, enabled, loading, toggle };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
