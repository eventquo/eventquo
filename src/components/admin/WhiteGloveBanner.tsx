import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Sparkles, Loader2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

/** Shown only to subscribers a Super Admin has toggled White Glove Onboarding on for. */
const WhiteGloveBanner = () => {
  const { orgId } = useOrgId();
  const location = useLocation();
  const [state, setState] = useState<"hidden" | "offer" | "in_progress">("hidden");

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    (async () => {
      const { data: org } = await supabase.from("organizations").select("white_glove_enabled").eq("id", orgId).maybeSingle();
      if (!org?.white_glove_enabled) { if (!cancelled) setState("hidden"); return; }
      const { data: reqs } = await supabase.from("white_glove_requests").select("status").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1);
      if (cancelled) return;
      const latest = reqs?.[0]?.status;
      setState(!latest ? "offer" : latest === "complete" ? "hidden" : "in_progress");
    })();
    return () => { cancelled = true; };
  }, [orgId, location.pathname]);

  if (state === "hidden" || location.pathname.startsWith("/admin/white-glove")) return null;

  return (
    <div className="bg-primary text-primary-foreground px-4 py-2.5">
      <div className="flex items-center justify-center gap-3 flex-wrap text-xs md:text-sm font-medium">
        {state === "offer" ? (
          <>
            <Sparkles className="w-4 h-4 text-accent" />
            <span><strong>Free White Glove Onboarding</strong> — we'll move your old CRM or spreadsheets into EventQuo for you.</span>
            <Link to="/admin/white-glove-onboarding" className="rounded-full bg-accent text-accent-foreground px-3 py-1 font-semibold hover:opacity-90">
              Upload your data →
            </Link>
          </>
        ) : (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Your White Glove migration is in progress — we'll email you when it's done.</span>
            <Link to="/admin/white-glove-onboarding" className="underline underline-offset-2">View</Link>
          </>
        )}
      </div>
    </div>
  );
};

export default WhiteGloveBanner;
export { CheckCircle2 };
