import { registerSW } from "virtual:pwa-register";

let registered = false;

/** Lovable preview/dev hosts must never run a service worker — it serves stale HTML. */
function isPreviewOrDev() {
  const host = window.location.hostname;
  return (
    import.meta.env.DEV ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".lovableproject.com") ||
    host.includes("id-preview") ||
    host.includes("-preview--")
  );
}

export function registerPWAIfAdmin() {
  if (registered || typeof window === "undefined") return;
  registered = true;

  if (isPreviewOrDev()) {
    // Clean up any worker that was registered here previously.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
    }
    return;
  }

  registerSW({
    immediate: true,
    // No forced reload here: skipWaiting + clientsClaim already activate the new
    // worker, and calling updateSW(true) on every update check caused reload loops.
    onNeedRefresh() {},
    onRegisterError(error) {
      console.error("PWA registration failed", error);
      registered = false;
    },
  });
}
