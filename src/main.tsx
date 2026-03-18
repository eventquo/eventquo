import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerPWAIfAdmin } from "@/lib/registerPWA";

if (typeof window !== "undefined") {
  registerPWAIfAdmin();

  window.addEventListener("vite:preloadError", (event: Event) => {
    event.preventDefault();
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(<App />);

