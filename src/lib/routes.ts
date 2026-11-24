/**
 * Centralised public route paths for the app (app.eventquo.com).
 * Marketing routes live on the separate marketing project (eventquo.com).
 */

export const ROUTES = {
  home: "/",
  auth: "/auth",
} as const;

/** Marketing site origin — a separate project from this app. */
export const MARKETING_SITE = "https://eventquo.com";

/** Public blog post URL, always on the marketing site (never app.eventquo.com). */
export const blogPostUrl = (slug: string) => `${MARKETING_SITE}/blog/${slug}`;

/**
 * Old → new redirect pairs for backwards compatibility.
 * (Marketing redirects are handled by AppHostGuard which sends them to eventquo.com.)
 */
export const REDIRECTS: Record<string, string> = {};
