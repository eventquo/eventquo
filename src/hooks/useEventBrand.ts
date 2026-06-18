import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgPersona, PersonaPreset } from "@/hooks/useOrgPersona";
import { useOrgId } from "@/hooks/useOrgId";

export interface BrandIdentity {
  id?: string;
  org_id?: string;
  preset_id: string;
  name: string | null;
  logo_url: string | null;
  monogram_url: string | null;
  brand_color: string | null;
  tagline: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  social_website: string | null;
  mailing_address: string | null;
  email_from_name: string | null;
}

/**
 * Resolves the active brand (QuoMode preset) for an event and its identity overrides.
 * - Falls back to the org's primary brand when the event has no `brand_preset_id`.
 * - Returns the matching identity row from `org_brand_identities` if one exists,
 *   otherwise returns nulls so callers can fall back to org defaults.
 */
export function useEventBrand(brandPresetId: string | null | undefined) {
  const { orgId } = useOrgId();
  const { presets, brands } = useOrgPersona();
  const [identity, setIdentity] = useState<BrandIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  const resolvedId = brandPresetId || brands[0]?.id || null;
  const preset: PersonaPreset | null = resolvedId
    ? presets.find((p) => p.id === resolvedId) || brands.find((b) => b.id === resolvedId) || null
    : null;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!orgId || !resolvedId) { setIdentity(null); setLoading(false); return; }
      setLoading(true);
      const { data } = await (supabase.from("org_brand_identities" as any) as any)
        .select("*")
        .eq("org_id", orgId)
        .eq("preset_id", resolvedId)
        .maybeSingle();
      if (!cancelled) {
        setIdentity(data as BrandIdentity | null);
        setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [orgId, resolvedId]);

  return { preset, identity, brandPresetId: resolvedId, loading };
}

/**
 * Returns a function that checks if an event tab is enabled for the given brand.
 * If `brandPresetId` is set, uses ONLY that brand's preset; otherwise falls back
 * to the org-wide union (current useOrgPersona behavior).
 */
export function useEventTabResolver(brandPresetId: string | null | undefined) {
  const { presets, brands, isEventTabEnabled, isCardHidden } = useOrgPersona();
  // Fall back to the org's primary brand so events are always scoped to a single
  // QuoMode preset rather than the union of all enabled brands.
  const resolvedId = brandPresetId || brands[0]?.id || null;
  const preset = resolvedId ? presets.find((p) => p.id === resolvedId) || brands.find((b) => b.id === resolvedId) || null : null;

  if (preset) {
    return {
      isEventTabEnabled: (key: string) => preset.enabled_event_tabs.includes(key),
      isCardHidden: (key: string) => (preset.hidden_event_cards || []).includes(key),
      brandPreset: preset,
    };
  }
  return { isEventTabEnabled, isCardHidden, brandPreset: null as PersonaPreset | null };
}

/**
 * Returns a map of presetId -> display label using the org's Company Name for the
 * primary brand and the per-brand identity name (falling back to the preset name)
 * for additional brands.
 */
export function useBrandLabels() {
  const { orgId } = useOrgId();
  const { brands } = useOrgPersona();
  const [labels, setLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!orgId || brands.length === 0) { setLabels({}); return; }
      const [{ data: org }, { data: idents }] = await Promise.all([
        supabase.from("organizations").select("name").eq("id", orgId).maybeSingle(),
        (supabase.from("org_brand_identities" as any) as any)
          .select("preset_id,name")
          .eq("org_id", orgId),
      ]);
      if (cancelled) return;
      const map: Record<string, string> = {};
      brands.forEach((b, i) => {
        if (i === 0) {
          map[b.id] = (org as any)?.name || b.name;
        } else {
          const ident = (idents || []).find((r: any) => r.preset_id === b.id);
          map[b.id] = ident?.name || b.name;
        }
      });
      setLabels(map);
    };
    run();
    return () => { cancelled = true; };
  }, [orgId, brands.map((b) => b.id).join(",")]);

  return labels;
}


