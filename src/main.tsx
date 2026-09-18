import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerPWAIfAdmin } from "@/lib/registerPWA";
import { captureReferral } from "@/lib/referral";

if (typeof window !== "undefined") {
  registerPWAIfAdmin();
  captureReferral();

  window.addEventListener("vite:preloadError", (event: Event) => {
    event.preventDefault();
    // Reload at most once per session so a permanently missing chunk
    // can't put the app into an endless refresh loop.
    if (sessionStorage.getItem("eq-preload-reloaded") === "1") return;
    sessionStorage.setItem("eq-preload-reloaded", "1");
    window.location.reload();
  });

}

createRoot(document.getElementById("root")!).render(<App />);

