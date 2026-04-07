import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { Bell, BellOff, Clock, Zap, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type AlertMode = "instant" | "daily" | "off";

interface AlertAction {
  key: string;
  label: string;
  description: string | null;
  category: string;
  sort_order: number;
}

interface Preference {
  action_key: string;
  mode: AlertMode;
}

const CATEGORY_LABELS: Record<string, string> = {
  contacts: "Contacts & Leads",
  financials: "Payments & Invoices",
  communications: "Communications",
  events: "Events & Bookings",
  tasks: "Tasks & To-Dos",
  general: "General",
};

const MODE_CONFIG: Record<AlertMode, { icon: React.ElementType; label: string; color: string }> = {
  instant: { icon: Zap, label: "Instant", color: "text-amber-500" },
  daily: { icon: Clock, label: "Daily", color: "text-blue-500" },
  off: { icon: BellOff, label: "Off", color: "text-muted-foreground" },
};

const AlertSettings = () => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [actions, setActions] = useState<AlertAction[]>([]);
  const [prefs, setPrefs] = useState<Record<string, AlertMode>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || !orgId) return;
    const load = async () => {
      const [{ data: actionsData }, { data: prefsData }] = await Promise.all([
        supabase.from("alert_actions").select("*").order("sort_order"),
        supabase.from("alert_preferences").select("action_key, mode").eq("user_id", user.id).eq("org_id", orgId),
      ]);

      setActions((actionsData as AlertAction[]) || []);

      const prefMap: Record<string, AlertMode> = {};
      (prefsData as Preference[] || []).forEach((p) => {
        prefMap[p.action_key] = p.mode;
      });
      setPrefs(prefMap);
      setLoading(false);
    };
    load();
  }, [user, orgId]);

  const setMode = useCallback((actionKey: string, mode: AlertMode) => {
    setPrefs((prev) => ({ ...prev, [actionKey]: mode }));
  }, []);

  const setAllMode = useCallback((mode: AlertMode) => {
    const updated: Record<string, AlertMode> = {};
    actions.forEach((a) => { updated[a.key] = mode; });
    setPrefs(updated);
  }, [actions]);

  const handleSave = async () => {
    if (!user || !orgId) return;
    setSaving(true);
    try {
      const rows = actions.map((a) => ({
        user_id: user.id,
        org_id: orgId!,
        action_key: a.key,
        mode: (prefs[a.key] || "instant") as string,
      }));

      // Upsert all preferences
      const { error } = await supabase
        .from("alert_preferences")
        .upsert(rows, { onConflict: "user_id,org_id,action_key" } as any);

      if (error) throw error;
      toast.success("Alert preferences saved!");
    } catch (e: any) {
      toast.error(e.message || "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  // Group actions by category
  const grouped = actions.reduce<Record<string, AlertAction[]>>((acc, action) => {
    const cat = action.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(action);
    return acc;
  }, {});

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-foreground mb-1">Email Alerts</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Choose how you want to be notified for each type of activity. Instant sends an email immediately, Daily bundles everything into a morning digest, and Off disables the alert.
      </p>

      {/* Bulk actions */}
      <div className="flex items-center gap-2 mb-6">
        <span className="text-sm text-muted-foreground mr-1">Set all to:</span>
        {(["instant", "daily", "off"] as AlertMode[]).map((mode) => {
          const cfg = MODE_CONFIG[mode];
          return (
            <Button
              key={mode}
              variant="outline"
              size="sm"
              onClick={() => setAllMode(mode)}
              className="gap-1.5"
            >
              <cfg.icon className={`w-3.5 h-3.5 ${cfg.color}`} />
              {cfg.label}
            </Button>
          );
        })}
      </div>

      <div className="space-y-6">
        {Object.entries(grouped).map(([category, categoryActions]) => (
          <div key={category}>
            <h3 className="text-sm font-semibold text-foreground mb-3">
              {CATEGORY_LABELS[category] || category}
            </h3>
            <div className="border border-border rounded-lg divide-y divide-border">
              {categoryActions.map((action) => {
                const currentMode = prefs[action.key] || "instant";
                return (
                  <div key={action.key} className="flex items-center justify-between px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{action.label}</p>
                      {action.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{action.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 ml-4">
                      {(["instant", "daily", "off"] as AlertMode[]).map((mode) => {
                        const cfg = MODE_CONFIG[mode];
                        const isActive = currentMode === mode;
                        return (
                          <button
                            key={mode}
                            onClick={() => setMode(action.key, mode)}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                              isActive
                                ? "bg-accent text-accent-foreground"
                                : "text-muted-foreground hover:bg-muted"
                            }`}
                          >
                            <cfg.icon className={`w-3 h-3 ${isActive ? cfg.color : ""}`} />
                            {cfg.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</> : "Save Preferences"}
        </Button>
      </div>
    </div>
  );
};

export default AlertSettings;
