import { registerSW } from "virtual:pwa-register";

let registered = false;

export function registerPWAIfAdmin() {
  if (registered || typeof window === "undefined") return;

  registered = true;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Prevent stale asset blank screens after pull-to-refresh/app updates
      updateSW(true);
    },
    onRegisterError(error) {
      console.error("PWA registration failed", error);
      // Allow retry if registration fails at startup
      registered = false;
    },
  });
}

