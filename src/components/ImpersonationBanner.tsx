import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { clearOrgIdCache } from "@/hooks/useOrgId";
import { ArrowLeft, Shield } from "lucide-react";

const ImpersonationBanner = () => {
  const [impersonatingAs, setImpersonatingAs] = useState<string | null>(null);

  useEffect(() => {
    setImpersonatingAs(sessionStorage.getItem("impersonating_as"));
  }, []);

  const handleReturn = async () => {
    const stored = sessionStorage.getItem("superadmin_return_session");
    if (!stored) {
      // Fallback: just sign out
      sessionStorage.removeItem("impersonating_as");
      sessionStorage.removeItem("superadmin_return_session");
      await supabase.auth.signOut();
      window.location.href = "/auth";
      return;
    }

    try {
      const { access_token } = JSON.parse(stored);
      sessionStorage.removeItem("impersonating_as");
      sessionStorage.removeItem("superadmin_return_session");
      clearOrgIdCache();

      // We intentionally do NOT persist the refresh token (XSS exfiltration risk).
      // Pass an empty refresh_token; if the access token is still valid the user
      // is restored. Otherwise we sign out and redirect to /auth for re-login.
      const { error } = await supabase.auth.setSession({
        access_token,
        refresh_token: "",
      });

      if (error) {
        console.warn("Super admin token expired, redirecting to login.");
        await supabase.auth.signOut();
        window.location.href = "/auth";
        return;
      }

      window.location.href = "/super-admin";
    } catch (e) {
      console.error("Failed to restore session:", e);
      sessionStorage.removeItem("impersonating_as");
      sessionStorage.removeItem("superadmin_return_session");
      await supabase.auth.signOut();
      window.location.href = "/auth";
    }
  };

  if (!impersonatingAs) return null;

  return (
    <div className="bg-[hsl(210,100%,55%)] text-white px-4 py-2 flex items-center justify-between text-sm z-[100] sticky top-0">
      <div className="flex items-center gap-2">
        <Shield className="w-4 h-4" />
        <span>
          You are viewing as <strong>{impersonatingAs}</strong>
        </span>
      </div>
      <button
        onClick={handleReturn}
        className="flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 rounded text-xs font-semibold transition-colors"
      >
        <ArrowLeft className="w-3 h-3" />
        Return to Super Admin
      </button>
    </div>
  );
};

export default ImpersonationBanner;
