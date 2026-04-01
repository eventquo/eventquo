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
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(<App />);

