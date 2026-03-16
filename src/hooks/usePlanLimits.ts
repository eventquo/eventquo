import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, PLAN_TIERS, OVERAGE_RATES } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

export const DAILY_EMAIL_LIMIT = 2000;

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
  emailsSentToday: number;
  emailDailyLimit: number;
  isOverEmailLimit: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

export const usePlanLimits = (): PlanLimits => {
  const { subscription, user } = useAuth();
  const { orgId, loading: orgLoading } = useOrgId();
  const [contactCount, setContactCount] = useState(0);
  const [eventCount, setEventCount] = useState(0);
  const [emailsSentToday, setEmailsSentToday] = useState(0);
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

    // Start of today in UTC
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [clientsRes, tripsRes, emailsRes] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }).eq("org_id", orgId),
      supabase.from("trips").select("id", { count: "exact", head: true }).eq("org_id", orgId).not("status", "in", '("cancelled","lost")'),
      supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("direction", "outbound")
        .gte("sent_at", todayStart.toISOString()),
    ]);
    setContactCount(clientsRes.count || 0);
    setEventCount(tripsRes.count || 0);
    setEmailsSentToday(emailsRes.count || 0);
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
    emailsSentToday,
    emailDailyLimit: DAILY_EMAIL_LIMIT,
    isOverEmailLimit: emailsSentToday >= DAILY_EMAIL_LIMIT,
    loading: loading || subscription.loading || orgLoading,
    refresh: fetchCounts,
  };
};
