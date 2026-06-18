import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Belt-and-braces host redirects for the three-way split:
 *   eventquo.com         → marketing site
 *   app.eventquo.com     → CRM (this project)
 *   super.eventquo.com   → super-admin (separate project)
 *
 * 1. If loaded on eventquo.com (marketing root) AND the path is an app-only
 *    path, bounce to app.eventquo.com.
 * 2. If loaded on app.eventquo.com AND the path is /super-admin*, bounce to
 *    super.eventquo.com (in addition to the ExternalRedirect route, which
 *    only fires once React Router mounts).
 * 3. If loaded on super.eventquo.com AND the path is NOT /super-admin*,
 *    bounce to app.eventquo.com.
 *
 * No-ops on the Lovable preview and on truly public paths (forms, booking,
 * rsvp, wedding website, proposal, etc.) which are linked from client emails.
 */
const MARKETING_HOSTS = new Set(["eventquo.com", "www.eventquo.com"]);
const APP_HOSTS = new Set(["app.eventquo.com"]);
const SUPER_HOSTS = new Set(["super.eventquo.com"]);

const APP_TARGET = "https://app.eventquo.com";
const SUPER_TARGET = "https://super.eventquo.com";

// Paths that should always live on the app subdomain.
const APP_PATH_PREFIXES = [
  "/auth",
  "/admin",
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

function startsWithAny(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

function isAppPath(pathname: string) {
  return startsWithAny(pathname, APP_PATH_PREFIXES);
}

function isSuperPath(pathname: string) {
  return pathname === "/super-admin" || pathname.startsWith("/super-admin/");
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

    // App host → bounce /super-admin* to super.
    if (APP_HOSTS.has(host) && isSuperPath(pathname)) {
      window.location.replace(`${SUPER_TARGET}${pathname}${search}${hash}`);
      return;
    }

    // Super host → bounce anything that's NOT /super-admin* back to app.
    if (SUPER_HOSTS.has(host) && !isSuperPath(pathname)) {
      window.location.replace(`${APP_TARGET}${pathname}${search}${hash}`);
      return;
    }
  }, [location]);
  return null;
}
