import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";

export type ModuleKey = "events" | "vendors" | "task_flows" | "todos" | "staff" | "expenses" | "rentals" | "appointments" | "newsletters";

export const MODULE_META: Record<ModuleKey, { label: string; description: string }> = {
  events: { label: "Events", description: "Event planning, calendar, budgets & seating plans" },
  vendors: { label: "Companies", description: "Company management and company portal" },
  task_flows: { label: "Task Flows", description: "Automation flows and step sequences" },
  todos: { label: "To Do", description: "Task lists and to-do management" },
  staff: { label: "Staff", description: "Staff scheduling, roster & open shifts" },
  expenses: { label: "Expenses", description: "Expense tracking and categories" },
  rentals: { label: "Rentals", description: "Equipment rental orders, inventory & scheduling" },
  appointments: { label: "Appointments", description: "Scheduling pages, calendar sync & bookings" },
  newsletters: { label: "Newsletters", description: "Curated contact lists + branded broadcasts, scheduled or recurring" },
};

export const ALL_MODULE_KEYS: ModuleKey[] = ["events", "vendors", "task_flows", "todos", "staff", "expenses", "rentals", "appointments", "newsletters"];

type ModuleState = Record<ModuleKey, boolean>;

const DEFAULT_STATE: ModuleState = {
  events: true,
  vendors: true,
  task_flows: true,
  todos: true,
  staff: true,
  expenses: true,
  rentals: false,
  appointments: false,
  newsletters: true,
};

export function useOrgModules() {
  const { orgId, loading: orgLoading } = useOrgId();
  const { has: hasOverride } = useOrgOverrides();
  const [modules, setModules] = useState<ModuleState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  const fetchModules = useCallback(async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("org_modules")
      .select("module_key, enabled")
      .eq("org_id", orgId);

    if (data && data.length > 0) {
      const state = { ...DEFAULT_STATE };
      data.forEach((row: { module_key: string; enabled: boolean }) => {
        if (row.module_key in state) {
          state[row.module_key as ModuleKey] = row.enabled;
        }
      });
      setModules(state);
    }
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (orgLoading) return;
    if (!orgId) { setLoading(false); return; }
    fetchModules();
  }, [orgId, orgLoading, fetchModules]);

  const toggleModule = useCallback(async (key: ModuleKey, enabled: boolean) => {
    if (!orgId) return false;
    setModules((prev) => ({ ...prev, [key]: enabled }));

    const { error } = await supabase
      .from("org_modules")
      .upsert(
        { org_id: orgId, module_key: key, enabled },
        { onConflict: "org_id,module_key" }
      );

    if (error) {
      setModules((prev) => ({ ...prev, [key]: !enabled }));
      return false;
    }

    return true;
  }, [orgId]);

  // If "all_modules" override is active, force all modules on
  const effectiveModules = hasOverride("all_modules")
    ? Object.fromEntries(ALL_MODULE_KEYS.map((k) => [k, true])) as ModuleState
    : modules;

  return { modules: effectiveModules, loading: loading || orgLoading, toggleModule };
}
