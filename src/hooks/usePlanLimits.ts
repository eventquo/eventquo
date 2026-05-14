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

export interface ProjectCap {
  activeCount: number;
  cap: number;
  isAtCap: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * Active project cap. Starter tier (package_one) is limited to 3 active trips.
 * Other tiers / overrides return Infinity.
 */
export const useProjectCap = (): ProjectCap => {
  const { subscription, role } = useAuth();
  const { orgId, loading: orgLoading } = useOrgId();
  const { has: hasOverride, loading: overrideLoading } = useOrgOverrides();
  const [activeCount, setActiveCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : null;
  const baseCap = subscription.onTrial
    ? Infinity
    : (tier && "max_active_projects" in tier ? (tier as any).max_active_projects : Infinity);
  const bypass = role === "super_admin" || hasOverride("all_modules");
  const cap = bypass ? Infinity : (baseCap ?? Infinity);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const { count } = await supabase
      .from("trips")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .not("status", "in", "(archived,cancelled,completed)");
    setActiveCount(count || 0);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (!subscription.loading && !orgLoading && !overrideLoading && orgId) refresh();
  }, [subscription.loading, orgLoading, overrideLoading, orgId, refresh]);

  return {
    activeCount,
    cap,
    isAtCap: cap !== Infinity && activeCount >= cap,
    loading: loading || subscription.loading || orgLoading || overrideLoading,
    refresh,
  };
};
