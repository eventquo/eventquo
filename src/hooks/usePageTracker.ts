import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

/**
 * Tracks page views via edge function for IP/geo capture.
 * Skips admin routes to avoid inflating stats.
 */
export const usePageTracker = () => {
  const location = useLocation();

  useEffect(() => {
    const p = location.pathname.toLowerCase();
    if (p.startsWith("/admin") || p.startsWith("/super-admin")) return;

    supabase.functions.invoke("track-page-view", {
      body: {
        path: location.pathname,
        referrer: document.referrer || null,
        user_agent: navigator.userAgent || null,
      },
    }).then(() => {}, () => {}); // fire-and-forget, never surface errors
  }, [location.pathname]);
};
