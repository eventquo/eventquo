import { registerSW } from "virtual:pwa-register";

let registered = false;

export function registerPWAIfAdmin() {
  if (registered) return;
  const path = window.location.pathname;
  if (path.startsWith("/admin") || path.startsWith("/super-admin")) {
    registered = true;
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        // Prevent stale asset blank screens after pull-to-refresh/app updates
        updateSW(true);
      },
    });
  }
}

