import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";

export const DAILY_EMAIL_LIMIT = 2000;

export interface PlanLimits {
  emailsSentToday: number;
  emailDailyLimit: number;
  isOverEmailLimit: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

export const usePlanLimits = (): PlanLimits => {
  const { subscription } = useAuth();
  const { orgId, loading: orgLoading } = useOrgId();
  const [emailsSentToday, setEmailsSentToday] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchCounts = useCallback(async () => {
    if (!orgId) return;

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const { count } = await supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("direction", "outbound")
      .gte("sent_at", todayStart.toISOString());

    setEmailsSentToday(count || 0);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (!subscription.loading && !orgLoading && orgId) fetchCounts();
  }, [subscription.loading, orgLoading, orgId, fetchCounts]);

  return {
    emailsSentToday,
    emailDailyLimit: DAILY_EMAIL_LIMIT,
    isOverEmailLimit: emailsSentToday >= DAILY_EMAIL_LIMIT,
    loading: loading || subscription.loading || orgLoading,
    refresh: fetchCounts,
  };
};
