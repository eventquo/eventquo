/**
 * Centralised public route paths – long-tail SEO URLs.
 * Import from here so every Link/NavLink stays in sync.
 */

export const ROUTES = {
  home: "/",
  about: "/about-eventquo-event-planning-crm",
  pricing: "/event-planner-crm-pricing",
  features: "/event-planning-crm-features",
  featureContacts: "/features/contact-management-for-event-planners",
  featureVendors: "/features/vendor-management-for-events",
  featureEvents: "/features/event-budget-management-software",
  featureTaskFlows: "/features/task-automation-for-event-planners",
  featureGuestSeating: "/features/guest-list-floor-planner-for-events",
  featureEmailMarketing: "/features/email-marketing-template-builder-for-events",
  featureAccounting: "/features/accounting-and-reports-for-event-planners",
  featureMobileApp: "/features/mobile-app-pwa-for-event-planners",
  featureAi: "/features/ai-tools-for-event-planners",
  contact: "/contact-eventquo",
  demo: "/book-demo-event-planner-crm",
  beta: "/beta-signup-event-planning-crm",
  help: "/help-center-for-event-planners",
  privacy: "/privacy-policy",
  conditions: "/terms-and-conditions",
  knownIssues: "/known-issues",
  modes: "/quo-modes-for-wedding-event-professionals",
  blog: "/blog",
  modePlanner: "/best-wedding-planner-crm-software-with-floorplans",
  modePhoto: "/best-wedding-photographer-crm-software",
  modeVibe: "/modes/vibequo-dj-entertainer-crm",
  modeBooth: "/modes/boothquo-photo-booth-crm",
  auth: "/auth",
} as const;

/**
 * Old → new redirect pairs for backwards compatibility.
 * Each old path maps to the canonical new path.
 */
export const REDIRECTS: Record<string, string> = {
  "/about": ROUTES.about,
  "/pricing": ROUTES.pricing,
  "/features": ROUTES.features,
  "/features/contacts": ROUTES.featureContacts,
  "/features/vendors": ROUTES.featureVendors,
  "/features/events": ROUTES.featureEvents,
  "/features/task-flows": ROUTES.featureTaskFlows,
  "/features/guest-seating": ROUTES.featureGuestSeating,
  "/features/email-marketing": ROUTES.featureEmailMarketing,
  "/contact": ROUTES.contact,
  "/demo": ROUTES.demo,
  "/webinar": ROUTES.demo,
  "/beta": ROUTES.beta,
  "/help": ROUTES.help,
  "/privacy": ROUTES.privacy,
  "/conditions": ROUTES.conditions,
  "/modes": ROUTES.modes,
  "/modes/plannerquo-wedding-planner-crm": ROUTES.modePlanner,
  "/modes/photoquo-photographer-crm": ROUTES.modePhoto,
};
