/**
 * Centralised public route paths for the app (app.eventquo.com).
 * Marketing routes live on the separate marketing project (eventquo.com).
 */

export const ROUTES = {
  home: "/",
  auth: "/auth",
} as const;

/**
 * Old → new redirect pairs for backwards compatibility.
 * (Marketing redirects are handled by AppHostGuard which sends them to eventquo.com.)
 */
export const REDIRECTS: Record<string, string> = {};
