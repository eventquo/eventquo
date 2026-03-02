import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";

export interface PlanLimits {
  contactCount: number;
  eventCount: number;
  contactLimit: number;
  eventLimit: number;
  isUnlimited: boolean;
  canAddContact: boolean;
  canAddEvent: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

export const usePlanLimits = (): PlanLimits => {
  const { subscription } = useAuth();
  const [contactCount, setContactCount] = useState(0);
  const [eventCount, setEventCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const tier = subscription.tier
    ? PLAN_TIERS[subscription.tier]
    : subscription.onTrial
    ? PLAN_TIERS.package_one
    : null;

  const contactLimit = tier?.contacts ?? 0;
  const eventLimit = tier?.events ?? 0;
  const isUnlimited = contactLimit === -1;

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

  return {
    contactCount,
    eventCount,
    contactLimit,
    eventLimit,
    isUnlimited,
    canAddContact: isUnlimited || contactCount < contactLimit,
    canAddEvent: isUnlimited || eventCount < eventLimit,
    loading: loading || subscription.loading,
    refresh: fetchCounts,
  };
};
