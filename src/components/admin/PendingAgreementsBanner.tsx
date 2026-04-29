import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { ScrollText, ChevronRight } from "lucide-react";

/** Small alert card shown on the admin dashboard when one or more agreements
 *  have been fully signed by clients and are awaiting the planner's
 *  counter-signature. Hidden when there are no pending items. */
const PendingAgreementsBanner = () => {
  const { orgId } = useOrgId();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    (async () => {
      const { count: c } = await (supabase.from("agreements" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("status", "signed")
        .eq("is_planner_approved", false);
      if (active) setCount(c || 0);
    })();
    return () => { active = false; };
  }, [orgId]);

  if (count === 0) return null;

  return (
    <Link
      to="/admin/agreements"
      className="block mb-4 rounded-xl border-2 border-amber-300/60 dark:border-amber-500/30 bg-gradient-to-r from-amber-50 to-amber-50/50 dark:from-amber-950/30 dark:to-amber-900/10 p-4 hover:shadow-md transition-all group"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
          <ScrollText className="w-5 h-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {count} agreement{count === 1 ? "" : "s"} awaiting your counter-signature
          </p>
          <p className="text-xs text-muted-foreground">
            All client signers have signed. Add your signature to fully execute.
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-amber-600 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
      </div>
    </Link>
  );
};

export default PendingAgreementsBanner;
