import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

let cachedOrgId: string | null = null;

export const useOrgId = () => {
  const [orgId, setOrgId] = useState<string | null>(cachedOrgId);
  const [loading, setLoading] = useState(!cachedOrgId);

  useEffect(() => {
    if (cachedOrgId) return;
    let cancelled = false;
    // Safety net: never leave the app stuck on the loading screen
    const safety = setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 8000);

    (async () => {
      try {
        const { data } = await supabase.rpc("get_user_org_id");
        cachedOrgId = data ?? null;
        if (!cancelled) setOrgId(cachedOrgId);
      } catch (err) {
        console.warn("get_user_org_id failed:", err);
      } finally {
        clearTimeout(safety);
        if (!cancelled) setLoading(false);
      }
    })();


    return () => {
      cancelled = true;
      clearTimeout(safety);
    };
  }, []);


  return { orgId, loading };
};

/** Reset cache on sign-out or session change */
export const clearOrgIdCache = () => {
  cachedOrgId = null;
};
