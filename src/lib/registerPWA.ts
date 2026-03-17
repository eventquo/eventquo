import { registerSW } from "virtual:pwa-register";

let registered = false;

export function registerPWAIfAdmin() {
  if (registered) return;
  const path = window.location.pathname;
  if (path.startsWith("/admin") || path.startsWith("/super-admin")) {
    registered = true;
    registerSW({ immediate: true });
  }
}
