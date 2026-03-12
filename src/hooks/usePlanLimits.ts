import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS, OVERAGE_RATES } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

export interface PlanLimits {
  contactCount: number;
  eventCount: number;
  contactLimit: number;
  eventLimit: number;
  isUnlimited: boolean;
  isOverContactLimit: boolean;
  isOverEventLimit: boolean;
  contactOverage: number;
  eventOverage: number;
  contactOverageCost: number;
  eventOverageCost: number;
  loading: boolean;
  refresh: () => Promise<void>;
}

export const usePlanLimits = (): PlanLimits => {
  const { subscription } = useAuth();
  const { orgId, loading: orgLoading } = useOrgId();
  const [contactCount, setContactCount] = useState(0);
  const [eventCount, setEventCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Trial accounts get full access (package_three limits)
  const tier = subscription.tier
    ? PLAN_TIERS[subscription.tier]
    : subscription.onTrial
    ? PLAN_TIERS.package_three
    : null;

  const contactLimit = tier?.contacts ?? 0;
  const eventLimit = tier?.events ?? 0;
  const isUnlimited = false; // No tier is unlimited anymore

  const fetchCounts = useCallback(async () => {
    if (!orgId) return;
    const [clientsRes, tripsRes] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }).eq("org_id", orgId),
      supabase.from("trips").select("id", { count: "exact", head: true }).eq("org_id", orgId).not("status", "in", '("cancelled","lost")'),
    ]);
    setContactCount(clientsRes.count || 0);
    setEventCount(tripsRes.count || 0);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (!subscription.loading && !orgLoading && orgId) fetchCounts();
  }, [subscription.loading, orgLoading, orgId, fetchCounts]);

  const contactOverage = Math.max(0, contactCount - contactLimit);
  const eventOverage = Math.max(0, eventCount - eventLimit);

  return {
    contactCount,
    eventCount,
    contactLimit,
    eventLimit,
    isUnlimited,
    isOverContactLimit: contactOverage > 0,
    isOverEventLimit: eventOverage > 0,
    contactOverage,
    eventOverage,
    contactOverageCost: contactOverage * OVERAGE_RATES.contact,
    eventOverageCost: eventOverage * OVERAGE_RATES.event,
    loading: loading || subscription.loading || orgLoading,
    refresh: fetchCounts,
  };
};
