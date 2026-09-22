import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

export interface PersonaPreset {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  enabled_modules: string[];
  enabled_event_tabs: string[];
  sidebar_config: string[];
  hidden_event_cards: string[];
  is_system: boolean;
  is_hidden?: boolean;
}

export interface OrgPersona {
  preset_id: string | null;
  is_custom: boolean;
  custom_modules: string[];
  custom_event_tabs: string[];
  custom_sidebar: string[];
  custom_hidden_cards: string[];
  extra_preset_ids: string[];
}

interface PersonaConfig {
  modules: string[];
  eventTabs: string[];
  sidebar: string[];
  hiddenCards: string[];
  presetName: string | null;
  presetColor: string | null;
  isCustom: boolean;
}

// All possible event tabs
export const ALL_EVENT_TABS = [
  { key: "details", label: "Event Details" },
  { key: "todos", label: "To-Dos" },
  { key: "guests", label: "Guest List" },
  { key: "floorplans", label: "Floor Plans" },
  { key: "itinerary", label: "Itinerary Planner" },
  { key: "approvals", label: "Client Approvals" },
  { key: "shot_list", label: "Shot List" },
  { key: "gallery", label: "Gallery" },
  { key: "sneak_peek", label: "Sneak Peek" },
  { key: "sessions", label: "Sessions" },
  { key: "tech_rider", label: "Tech Rider" },
  { key: "music", label: "Music" },
  { key: "emcee", label: "Emcee Script" },
  { key: "cues", label: "Performance Cues" },
  { key: "discovery", label: "Discovery" },
  { key: "script", label: "Ceremony Script" },
  { key: "vow_vault", label: "Vow Vault" },
  { key: "license", label: "License" },
  { key: "cue_sheet", label: "Cue Sheet" },
  { key: "rehearsal", label: "Rehearsal" },
  { key: "script_approval", label: "Script Sign-Off" },
] as const;

// All possible sidebar items
export const ALL_SIDEBAR_ITEMS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "todos", label: "To Do" },
  { key: "conversations", label: "Conversations" },
  { key: "clients", label: "Contacts" },
  { key: "companies", label: "Companies" },
  { key: "vendors", label: "Companies" },
  { key: "events", label: "Events" },
  { key: "task_flows", label: "Task Flows" },
  { key: "staff", label: "Staff" },
  { key: "rentals", label: "Rentals" },
  { key: "appointments", label: "Appointments" },
  { key: "forms", label: "Forms" },
  { key: "payments", label: "Accounting" },
  { key: "newsletters", label: "Newsletters" },
] as const;

// Default planner config (all enabled)
const DEFAULT_CONFIG: PersonaConfig = {
  modules: ["events", "vendors", "task_flows", "todos", "staff", "expenses", "rentals", "appointments", "newsletters"],
  eventTabs: ["details", "todos", "guests", "floorplans", "itinerary", "approvals"],
  sidebar: ["dashboard", "todos", "conversations", "clients", "vendors", "events", "task_flows", "staff", "rentals", "appointments", "forms", "payments", "newsletters"],
  hiddenCards: [],
  presetName: null,
  presetColor: null,
  isCustom: false,
};

const uniq = <T,>(arr: T[]) => Array.from(new Set(arr));
const intersection = <T,>(arrs: T[][]): T[] => {
  if (arrs.length === 0) return [];
  const [first, ...rest] = arrs;
  return first.filter((x) => rest.every((a) => a.includes(x)));
};

export function useOrgPersona() {
  const { orgId, loading: orgLoading } = useOrgId();
  const [presets, setPresets] = useState<PersonaPreset[]>([]);
  const [orgPersona, setOrgPersona] = useState<OrgPersona | null>(null);
  const [config, setConfig] = useState<PersonaConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);

  const fetchPresets = useCallback(async () => {
    const { data } = await (supabase.from("persona_presets" as any) as any)
      .select("*")
      .or(`is_system.eq.true,org_id.eq.${orgId}`)
      .order("is_system", { ascending: false })
      .order("name");
    setPresets((data || []) as PersonaPreset[]);
  }, [orgId]);

  const fetchOrgPersona = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("org_persona" as any) as any)
      .select("*")
      .eq("org_id", orgId)
      .maybeSingle();
    const persona = data
      ? { ...(data as any), extra_preset_ids: (data as any).extra_preset_ids || [] } as OrgPersona
      : null;
    setOrgPersona(persona);
    return persona;
  }, [orgId]);

  const resolveConfig = useCallback((persona: OrgPersona | null, presetList: PersonaPreset[]): PersonaConfig => {
    if (!persona) return DEFAULT_CONFIG;

    if (persona.is_custom) {
      return {
        modules: persona.custom_modules.length > 0 ? persona.custom_modules : DEFAULT_CONFIG.modules,
        eventTabs: persona.custom_event_tabs.length > 0 ? persona.custom_event_tabs : DEFAULT_CONFIG.eventTabs,
        sidebar: persona.custom_sidebar.length > 0 ? persona.custom_sidebar : DEFAULT_CONFIG.sidebar,
        hiddenCards: persona.custom_hidden_cards || [],
        presetName: "Custom",
        presetColor: "hsl(var(--accent))",
        isCustom: true,
      };
    }

    if (persona.preset_id) {
      const primary = presetList.find(p => p.id === persona.preset_id);
      if (primary) {
        const extras = (persona.extra_preset_ids || [])
          .map((id) => presetList.find((p) => p.id === id))
          .filter(Boolean) as PersonaPreset[];
        const all = [primary, ...extras];
        return {
          modules: uniq(all.flatMap((p) => p.enabled_modules)),
          eventTabs: uniq(all.flatMap((p) => p.enabled_event_tabs)),
          sidebar: uniq(all.flatMap((p) => p.sidebar_config)),
          hiddenCards: intersection(all.map((p) => p.hidden_event_cards || [])),
          presetName: primary.name,
          presetColor: primary.color,
          isCustom: false,
        };
      }
    }

    return DEFAULT_CONFIG;
  }, []);

  useEffect(() => {
    if (orgLoading || !orgId) {
      if (!orgLoading) setLoading(false);
      return;
    }
    let cancelled = false;
    const safety = setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 8000);
    const load = async () => {
      try {
        await Promise.all([fetchPresets(), fetchOrgPersona()]);
      } catch (err) {
        console.warn("persona load failed:", err);
      } finally {
        clearTimeout(safety);
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(safety);
    };
  }, [orgId, orgLoading]);


  // Resolve config whenever presets or orgPersona change
  useEffect(() => {
    setConfig(resolveConfig(orgPersona, presets));
  }, [orgPersona, presets, resolveConfig]);

  const selectPreset = useCallback(async (presetId: string) => {
    if (!orgId) return false;
    // Remove this preset from extras if it was an extra before
    const newExtras = (orgPersona?.extra_preset_ids || []).filter((id) => id !== presetId);
    const { error } = await (supabase.from("org_persona" as any) as any)
      .upsert({
        org_id: orgId,
        preset_id: presetId,
        is_custom: false,
        custom_modules: [],
        custom_event_tabs: [],
        custom_sidebar: [],
        custom_hidden_cards: [],
        extra_preset_ids: newExtras,
      }, { onConflict: "org_id" });
    if (error) return false;

    setOrgPersona({
      preset_id: presetId,
      is_custom: false,
      custom_modules: [],
      custom_event_tabs: [],
      custom_sidebar: [],
      custom_hidden_cards: [],
      extra_preset_ids: newExtras,
    });
    return true;
  }, [orgId, orgPersona]);

  const addBrand = useCallback(async (presetId: string) => {
    if (!orgId || !orgPersona) return false;
    const current = orgPersona.extra_preset_ids || [];
    if (current.includes(presetId)) return false;
    if (presetId === orgPersona.preset_id) return false;
    // No cap on additional brands (Business plan gets unlimited)
    const next = [...current, presetId];
    const { error } = await (supabase.from("org_persona" as any) as any)
      .update({ extra_preset_ids: next })
      .eq("org_id", orgId);
    if (error) return false;
    setOrgPersona({ ...orgPersona, extra_preset_ids: next });
    return true;
  }, [orgId, orgPersona]);

  const removeBrand = useCallback(async (presetId: string) => {
    if (!orgId || !orgPersona) return false;
    const next = (orgPersona.extra_preset_ids || []).filter((id) => id !== presetId);
    const { error } = await (supabase.from("org_persona" as any) as any)
      .update({ extra_preset_ids: next })
      .eq("org_id", orgId);
    if (error) return false;
    setOrgPersona({ ...orgPersona, extra_preset_ids: next });
    return true;
  }, [orgId, orgPersona]);

  const saveCustomConfig = useCallback(async (customConfig: {
    modules: string[];
    eventTabs: string[];
    sidebar: string[];
    hiddenCards: string[];
  }) => {
    if (!orgId) return false;
    const { error } = await (supabase.from("org_persona" as any) as any)
      .upsert({
        org_id: orgId,
        preset_id: null,
        is_custom: true,
        custom_modules: customConfig.modules,
        custom_event_tabs: customConfig.eventTabs,
        custom_sidebar: customConfig.sidebar,
        custom_hidden_cards: customConfig.hiddenCards,
        extra_preset_ids: [],
      }, { onConflict: "org_id" });
    if (error) return false;

    setOrgPersona({
      preset_id: null,
      is_custom: true,
      custom_modules: customConfig.modules,
      custom_event_tabs: customConfig.eventTabs,
      custom_sidebar: customConfig.sidebar,
      custom_hidden_cards: customConfig.hiddenCards,
      extra_preset_ids: [],
    });
    return true;
  }, [orgId]);

  // Helper: derived brands list (primary first, then extras)
  const brands: PersonaPreset[] = (() => {
    if (!orgPersona || orgPersona.is_custom || !orgPersona.preset_id) return [];
    const primary = presets.find((p) => p.id === orgPersona.preset_id);
    if (!primary) return [];
    const extras = (orgPersona.extra_preset_ids || [])
      .map((id) => presets.find((p) => p.id === id))
      .filter(Boolean) as PersonaPreset[];
    return [primary, ...extras];
  })();

  const isModuleEnabled = useCallback((key: string) => config.modules.includes(key), [config.modules]);
  const isEventTabEnabled = useCallback((key: string) => config.eventTabs.includes(key), [config.eventTabs]);
  const isSidebarItemEnabled = useCallback((key: string) => config.sidebar.includes(key), [config.sidebar]);
  const isCardHidden = useCallback((key: string) => config.hiddenCards.includes(key), [config.hiddenCards]);

  return {
    presets,
    orgPersona,
    config,
    brands,
    loading: loading || orgLoading,
    selectPreset,
    saveCustomConfig,
    addBrand,
    removeBrand,
    isModuleEnabled,
    isEventTabEnabled,
    isSidebarItemEnabled,
    isCardHidden,
    refetch: async () => { await fetchPresets(); await fetchOrgPersona(); },
  };
}
