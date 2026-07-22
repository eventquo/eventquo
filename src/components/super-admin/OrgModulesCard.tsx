import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ALL_MODULE_KEYS, MODULE_META, type ModuleKey } from "@/hooks/useOrgModules";
import {
  CalendarCheck, Store, Workflow, ListChecks, Users, Receipt, Package, Loader2, LayoutGrid, Clock, Megaphone
} from "lucide-react";
import { toast } from "sonner";

const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  events: CalendarCheck,
  vendors: Store,
  task_flows: Workflow,
  todos: ListChecks,
  staff: Users,
  expenses: Receipt,
  rentals: Package,
  appointments: Clock,
  newsletters: Megaphone,
};

const DEFAULT_ENABLED: Record<ModuleKey, boolean> = {
  events: true,
  vendors: true,
  task_flows: true,
  todos: true,
  staff: true,
  expenses: true,
  rentals: false,
  appointments: false,
  newsletters: false,
};

interface Props {
  orgId: string;
}

const OrgModulesCard = ({ orgId }: Props) => {
  const [modules, setModules] = useState<Record<ModuleKey, boolean>>(DEFAULT_ENABLED);
  const [loading, setLoading] = useState(true);

  const fetchModules = useCallback(async () => {
    const { data } = await supabase
      .from("org_modules")
      .select("module_key, enabled")
      .eq("org_id", orgId);

    const state = { ...DEFAULT_ENABLED };
    ((data as any[]) || []).forEach((row: any) => {
      if (row.module_key in state) {
        state[row.module_key as ModuleKey] = row.enabled;
      }
    });
    setModules(state);
    setLoading(false);
  }, [orgId]);

  useEffect(() => { fetchModules(); }, [fetchModules]);

  const toggle = useCallback(async (key: ModuleKey, enabled: boolean) => {
    setModules((prev) => ({ ...prev, [key]: enabled }));
    const { error } = await supabase
      .from("org_modules")
      .upsert(
        { org_id: orgId, module_key: key, enabled },
        { onConflict: "org_id,module_key" }
      );
    if (error) {
      setModules((prev) => ({ ...prev, [key]: !enabled }));
      toast.error("Failed to update module");
    } else {
      toast.success(enabled ? `${MODULE_META[key].label} enabled` : `${MODULE_META[key].label} disabled`);
    }
  }, [orgId]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-6">
        <div className="flex items-center gap-2 text-[hsl(220,10%,50%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading modules…
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
          <LayoutGrid className="w-4 h-4 text-blue-400" />
        </div>
        <div>
          <p className="text-sm font-medium text-white">Module Access</p>
          <p className="text-xs text-[hsl(220,10%,50%)]">Enable or disable specific modules for this organization</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {ALL_MODULE_KEYS.map((key) => {
          const meta = MODULE_META[key];
          const Icon = MODULE_ICONS[key];
          const isActive = modules[key];

          return (
            <div
              key={key}
              className={`flex items-center justify-between p-3.5 rounded-lg border transition-colors ${
                isActive
                  ? "border-blue-500/30 bg-blue-500/5"
                  : "border-[hsl(220,15%,20%)] bg-[hsl(220,15%,10%)]"
              }`}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isActive ? "bg-blue-500/15" : "bg-[hsl(220,15%,18%)]"}`}>
                  <Icon className={`w-4 h-4 ${isActive ? "text-blue-400" : "text-[hsl(220,10%,50%)]"}`} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white">{meta.label}</span>
                    {isActive && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-blue-500/20 text-blue-400">On</span>
                    )}
                  </div>
                  <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5">{meta.description}</p>
                </div>
              </div>
              <button
                onClick={() => toggle(key, !isActive)}
                className={`ml-4 shrink-0 relative w-11 h-6 rounded-full transition-colors ${
                  isActive ? "bg-blue-500" : "bg-[hsl(220,15%,25%)]"
                }`}
              >
                <span className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${isActive ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[hsl(220,10%,40%)] pt-2 border-t border-[hsl(220,15%,20%)]">
        Disabled modules are hidden from the organization's sidebar and dashboard. Data is preserved.
      </p>
    </div>
  );
};

export default OrgModulesCard;
