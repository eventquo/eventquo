import { useEffect, useState } from "react";
import monogram from "@/assets/eq-monogram-white.png";

/**
 * Full-page loading screen with a built-in watchdog so the app can never sit
 * on the splash forever:
 *   - after 8s  → show a hint + manual "Reload" button
 *   - after 14s → clear caches + service workers and reload once per session
 */
const RECOVER_KEY = "eq-loader-recovered";

async function hardReload() {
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
}

const FullPageLoader = () => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setSlow(true), 8000);
    const t2 = setTimeout(() => {
      let already = false;
      try {
        already = sessionStorage.getItem(RECOVER_KEY) === "1";
        sessionStorage.setItem(RECOVER_KEY, "1");
      } catch {
        already = true;
      }
      if (!already) hardReload();
    }, 14000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-[#13191A] px-6 text-center">
      <img
        src={monogram}
        alt="EventQuo"
        className="w-20 h-auto object-contain opacity-90 animate-pulse"
      />
      {slow && (
        <div className="space-y-3">
          <p className="text-sm text-white/70">
            This is taking longer than usual.
          </p>
          <button
            onClick={() => hardReload()}
            className="rounded-full border border-white/25 px-5 py-2 text-sm text-white/90 hover:bg-white/10 transition-colors"
          >
            Reload
          </button>
        </div>
      )}
    </div>
  );
};

export default FullPageLoader;
