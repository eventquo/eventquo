import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

/**
 * Tracks page views by inserting into the page_views table.
 * Skips admin routes to avoid inflating stats with admin activity.
 */
export const usePageTracker = () => {
  const location = useLocation();

  useEffect(() => {
    // Don't track admin pages
    if (location.pathname.startsWith("/admin")) return;

    supabase.from("page_views").insert({
      path: location.pathname,
      referrer: document.referrer || null,
      user_agent: navigator.userAgent || null,
    }).then(); // fire-and-forget
  }, [location.pathname]);
};
