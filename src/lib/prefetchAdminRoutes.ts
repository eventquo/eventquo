// Prefetch the major admin route chunks during idle time so that
// in-app navigation between admin pages feels instant (the JS chunk is
// already in the browser cache by the time the user clicks a link).
//
// Each entry mirrors a `lazy(() => import(...))` declaration in src/App.tsx.
// Keep this list in sync when new high-traffic admin routes are added.

let started = false;

const loaders: Array<() => Promise<unknown>> = [
  () => import("@/pages/admin/AdminDashboard"),
  () => import("@/pages/admin/AdminClients"),
  () => import("@/pages/admin/AdminClientDetail"),
  () => import("@/pages/admin/AdminTrips"),
  () => import("@/pages/admin/AdminTripDetail"),
  () => import("@/pages/admin/AdminVendors"),
  () => import("@/pages/admin/AdminVendorDetail"),
  () => import("@/pages/admin/AdminCompanies"),
  () => import("@/pages/admin/AdminConversations"),
  () => import("@/pages/admin/AdminTodos"),
  () => import("@/pages/admin/AdminAppointments"),
  () => import("@/pages/admin/AdminFlows"),
  () => import("@/pages/admin/AdminForms"),
  () => import("@/pages/admin/AdminPayments"),
  () => import("@/pages/admin/AdminAgreements"),
  () => import("@/pages/admin/AdminStaff"),
  () => import("@/pages/admin/AdminRentals"),
  () => import("@/pages/admin/AdminSettings"),
  () => import("@/pages/admin/AdminProfile"),
  () => import("@/pages/admin/AdminBilling"),
];

type IdleCb = (cb: () => void, opts?: { timeout?: number }) => number;

const schedule = (cb: () => void, delay: number) => {
  if (typeof window === "undefined") return;
  const ric = (window as unknown as { requestIdleCallback?: IdleCb })
    .requestIdleCallback;
  if (typeof ric === "function") {
    ric(cb, { timeout: delay + 2000 });
  } else {
    window.setTimeout(cb, delay);
  }
};

export function prefetchAdminRoutes() {
  if (started) return;
  started = true;
  // Stagger so we don't saturate the network on first paint.
  loaders.forEach((load, i) => {
    schedule(() => {
      // Swallow errors silently — this is best-effort warming.
      load().catch(() => {});
    }, 800 + i * 120);
  });
}
