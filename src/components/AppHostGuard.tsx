import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Belt-and-braces redirect during the eventquo.com → app.eventquo.com split.
 *
 * If the SPA is loaded on the marketing root domain (eventquo.com / www.eventquo.com)
 * AND the path is an app-only path, push the user to app.eventquo.com.
 *
 * This protects against:
 *  - DNS still pointing the root domain at this (app) project
 *  - Bookmarks pointing at eventquo.com/admin, /auth, /portal, ...
 *
 * No-ops on the app subdomain, on the Lovable preview, and on truly public paths
 * (forms, booking, rsvp, wedding website, proposal, etc.) which are linked from
 * client-facing emails and should keep working on either host.
 */
const MARKETING_HOSTS = new Set(["eventquo.com", "www.eventquo.com"]);
const APP_TARGET = "https://app.eventquo.com";

// Paths that should always live on the app subdomain.
const APP_PATH_PREFIXES = [
  "/auth",
  "/admin",
  "/super-admin",
  "/portal",
  "/staff",
  "/vendor-portal",
  "/partner",
  "/referrer",
  "/dashboard",
  "/complete-profile",
  "/select-org",
  "/reset-password",
  "/email-callback",
  "/setup",
  "/my-trips",
  "/signup-confirm",
];

function isAppPath(pathname: string) {
  return APP_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export default function AppHostGuard() {
  const location = useLocation();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const host = window.location.hostname;
    if (!MARKETING_HOSTS.has(host)) return;
    if (!isAppPath(location.pathname)) return;
    window.location.replace(
      `${APP_TARGET}${location.pathname}${location.search}${location.hash}`,
    );
  }, [location]);
  return null;
}
