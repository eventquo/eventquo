import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

/**
 * Override keys that Super Admins can toggle per organization.
 * Admins read these to unlock features beyond their plan.
 */
export const OVERRIDE_KEYS = [
  "unlimited_users",
  "white_label",
  "all_modules",
  "all_addons",
  "priority_support",
  "custom_domain",
  "api_access",
  "mass_email",
] as const;

export type OverrideKey = (typeof OVERRIDE_KEYS)[number];

export const OVERRIDE_META: Record<OverrideKey, { label: string; description: string }> = {
  unlimited_users: { label: "Unlimited Users", description: "Remove seat limits for this organization" },
  white_label: { label: "Full White Label", description: "Custom sidebar logo & monogram, remove EventQuo branding" },
  all_modules: { label: "All Modules", description: "Unlock every module regardless of plan tier" },
  all_addons: { label: "All Add-ons", description: "Grant all add-ons (seating, todos, design review, etc.)" },
  priority_support: { label: "Priority Support", description: "Flag this org for priority support handling" },
  custom_domain: { label: "Custom Domain", description: "Allow custom domain for client portal" },
  api_access: { label: "API & Webhooks", description: "Grant API & webhook integration access" },
  mass_email: { label: "Mass Email", description: "Unlock bulk email sending beyond standard limits" },
};

export type OverrideState = Record<OverrideKey, { enabled: boolean; value_text: string | null }>;

const DEFAULT_STATE: OverrideState = Object.fromEntries(
  OVERRIDE_KEYS.map((k) => [k, { enabled: false, value_text: null }])
) as OverrideState;

/**
 * Hook for Super Admin to manage overrides for a specific org.
 * Pass targetOrgId explicitly (super admin context).
 */
export function useOrgOverridesAdmin(targetOrgId: string | undefined) {
  const [overrides, setOverrides] = useState<OverrideState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    if (!targetOrgId) return;
    const { data } = await (supabase.from("org_feature_overrides" as any) as any)
      .select("override_key, enabled, value_text")
      .eq("org_id", targetOrgId);

    const state = { ...DEFAULT_STATE };
    ((data as any[]) || []).forEach((row: any) => {
      if (row.override_key in state) {
        state[row.override_key as OverrideKey] = { enabled: row.enabled, value_text: row.value_text };
      }
    });
    setOverrides(state);
    setLoading(false);
  }, [targetOrgId]);

  useEffect(() => { fetch(); }, [fetch]);

  const toggle = useCallback(async (key: OverrideKey, enabled: boolean) => {
    if (!targetOrgId) return;
    setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], enabled } }));

    const { error } = await (supabase.from("org_feature_overrides" as any) as any).upsert(
      { org_id: targetOrgId, override_key: key, enabled },
      { onConflict: "org_id,override_key" }
    );
    if (error) {
      setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], enabled: !enabled } }));
    }
  }, [targetOrgId]);

  const setValue = useCallback(async (key: OverrideKey, value_text: string | null) => {
    if (!targetOrgId) return;
    setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], value_text } }));

    await (supabase.from("org_feature_overrides" as any) as any).upsert(
      { org_id: targetOrgId, override_key: key, enabled: overrides[key].enabled, value_text },
      { onConflict: "org_id,override_key" }
    );
  }, [targetOrgId, overrides]);

  return { overrides, loading, toggle, setValue, refresh: fetch };
}

/**
 * Hook for admin-side: reads overrides for the current org.
 * Used by gating hooks to check if a feature is unlocked.
 */
export function useOrgOverrides() {
  const { orgId, loading: orgLoading } = useOrgId();
  const [overrides, setOverrides] = useState<OverrideState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (orgLoading || !orgId) { setLoading(false); return; }

    (async () => {
      const { data } = await (supabase.from("org_feature_overrides" as any) as any)
        .select("override_key, enabled, value_text")
        .eq("org_id", orgId);

      const state = { ...DEFAULT_STATE };
      ((data as any[]) || []).forEach((row: any) => {
        if (row.override_key in state) {
          state[row.override_key as OverrideKey] = { enabled: row.enabled, value_text: row.value_text };
        }
      });
      setOverrides(state);
      setLoading(false);
    })();
  }, [orgId, orgLoading]);

  const has = useCallback((key: OverrideKey) => overrides[key]?.enabled ?? false, [overrides]);

  return { overrides, loading: loading || orgLoading, has };
}
