import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Host redirects for the two-way split:
 *   eventquo.com         → marketing site
 *   app.eventquo.com     → CRM (this project, includes /super-admin)
 *
 * If loaded on eventquo.com (marketing root) AND the path is an app-only
 * path, bounce to app.eventquo.com.
 *
 * No-ops on the Lovable preview and on truly public paths (forms, booking,
 * rsvp, wedding website, proposal, etc.) which are linked from client emails.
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
  "/company-portal",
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
  "/appsumo",
];

function startsWithAny(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function isAppPath(pathname: string) {
  return startsWithAny(pathname, APP_PATH_PREFIXES);
}

export default function AppHostGuard() {
  const location = useLocation();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const host = window.location.hostname;
    const { pathname, search, hash } = location;

    // Marketing host → bounce app-only paths to app.
    if (MARKETING_HOSTS.has(host) && isAppPath(pathname)) {
      window.location.replace(`${APP_TARGET}${pathname}${search}${hash}`);
      return;
    }
  }, [location]);
  return null;
}
