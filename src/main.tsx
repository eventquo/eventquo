import { createRoot } from "react-dom/client";
import { analytics } from "@heycatch/sdk";
import App from "./App.tsx";
import "./index.css";
import { registerPWAIfAdmin } from "@/lib/registerPWA";
import { captureReferral } from "@/lib/referral";

analytics.init({
  projectKey: "hck_pk_g_XYigu2lMApCszjnz0j8hPn-PGjBEQ4",
  install: {
    framework: "vite-react",
    frameworkVersion: "5",
    agent: "lovable",
  },
});

if (typeof window !== "undefined") {
  registerPWAIfAdmin();
  captureReferral();

  const recoverOnce = async (reason: string) => {
    // Recover at most once per session so a permanently broken asset
    // can't put the app into an endless refresh loop.
    if (sessionStorage.getItem("eq-recovered") === "1") return;
    sessionStorage.setItem("eq-recovered", "1");
    console.warn("[eventquo] recovering from stale assets:", reason);
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore — reload anyway
    }
    window.location.reload();
  };

  window.addEventListener("vite:preloadError", (event: Event) => {
    event.preventDefault();
    recoverOnce("chunk preload failed");
  });

  // A cached HTML shell pointing at deleted CSS renders the app unstyled.
  // Detect that after load and self-heal by clearing caches + worker once.
  window.addEventListener("load", () => {
    setTimeout(() => {
      const hasStyles = Array.from(document.styleSheets).some((s) => {
        try {
          return (s.cssRules?.length ?? 0) > 0;
        } catch {
          return true; // cross-origin sheet loaded fine
        }
      });
      if (!hasStyles) recoverOnce("no stylesheet loaded");
    }, 1500);
  });

}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);

// Tell the boot watchdog in index.html that the app mounted successfully.
if (typeof window !== "undefined") {
  (window as unknown as { __eqMounted?: boolean }).__eqMounted = true;
  try { sessionStorage.removeItem("eq-boot-recovered"); } catch {}
}

