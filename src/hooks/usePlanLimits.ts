import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS, OVERAGE_RATES } from "@/hooks/useAuth";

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
    const [clientsRes, tripsRes] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }),
      supabase.from("trips").select("id", { count: "exact", head: true }),
    ]);
    setContactCount(clientsRes.count || 0);
    setEventCount(tripsRes.count || 0);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!subscription.loading) fetchCounts();
  }, [subscription.loading, fetchCounts]);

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
    loading: loading || subscription.loading,
    refresh: fetchCounts,
  };
};
