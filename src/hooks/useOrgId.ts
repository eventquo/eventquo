import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

let cachedOrgId: string | null = null;

export const useOrgId = () => {
  const [orgId, setOrgId] = useState<string | null>(cachedOrgId);
  const [loading, setLoading] = useState(!cachedOrgId);

  useEffect(() => {
    if (cachedOrgId) return;
    supabase.rpc("get_user_org_id").then(({ data }) => {
      cachedOrgId = data ?? null;
      setOrgId(cachedOrgId);
      setLoading(false);
    });
  }, []);

  return { orgId, loading };
};

/** Reset cache on sign-out or session change */
export const clearOrgIdCache = () => {
  cachedOrgId = null;
};
