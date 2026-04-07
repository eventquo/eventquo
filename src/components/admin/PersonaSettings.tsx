import { useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { useOrgPersona, PersonaPreset } from "@/hooks/useOrgPersona";
import { useOrgModules, ALL_MODULE_KEYS, MODULE_META } from "@/hooks/useOrgModules";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PersonaSwitchOverlay from "@/components/admin/PersonaSwitchOverlay";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Check, Camera, CalendarHeart, Music, Building2, Sparkles, Film, CalendarCheck, Workflow, CheckSquare, UserPlus, Receipt, Package } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PRESET_ICONS: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  "camera": Camera,
  "music": Music,
  "building-2": Building2,
  "film": Film,
};

const MODULE_ICONS: Record<string, React.ElementType> = {
  events: CalendarCheck,
  vendors: Building2,
  task_flows: Workflow,
  todos: CheckSquare,
  staff: UserPlus,
  expenses: Receipt,
  rentals: Package,
};

const PersonaSettings = () => {
  const {
    presets,
    orgPersona,
    config,
    loading,
    selectPreset,
  } = useOrgPersona();

  const { modules, loading: modulesLoading, toggleModule } = useOrgModules();

  const [switchOverlay, setSwitchOverlay] = useState<{
    name: string;
    icon: string;
    color: string;
  } | null>(null);

  const selectedPresetId = orgPersona?.preset_id;
  const isCustom = orgPersona?.is_custom || false;

  const handleSelectPreset = async (preset: PersonaPreset) => {
    const didSave = await selectPreset(preset.id);
    if (!didSave) {
      toast.error("Could not switch modes. Please try again.");
      return;
    }
    setSwitchOverlay({ name: preset.name, icon: preset.icon, color: preset.color });
  };

  const handleOverlayComplete = useCallback(() => {
    setSwitchOverlay(null);
    window.location.replace(`/admin?persona-refresh=${Date.now()}`);
  }, []);

  // Figure out which modules are available for the active preset
  const activePreset = presets.find(p => p.id === selectedPresetId);
  const availableModules = activePreset?.enabled_modules || config.modules || ALL_MODULE_KEYS;

  if (loading) {
    return (
      <div>
        <AdminPageHeader title="Business QuoModes" subtitle="Choose how EventQuo is configured for your business type." />
        <div className="grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-40 rounded-xl bg-muted animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence>
        {switchOverlay && (
          <PersonaSwitchOverlay
            personaName={switchOverlay.name}
            icon={switchOverlay.icon}
            color={switchOverlay.color}
            onComplete={handleOverlayComplete}
          />
        )}
      </AnimatePresence>
    <div>
      <AdminPageHeader title="Business QuoModes" subtitle="Select a mode that matches your business — this reconfigures modules, sidebar, and event tabs." />

      {/* Preset Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
        {presets.filter(p => p.is_system).map((preset) => {
          const Icon = PRESET_ICONS[preset.icon] || Sparkles;
          const isSelected = !isCustom && selectedPresetId === preset.id;

          return (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              className={cn(
                "group relative text-left rounded-2xl border-2 p-5 transition-all duration-200",
                isSelected
                  ? "border-primary bg-primary/5 shadow-md"
                  : "border-border/60 bg-card hover:border-border hover:shadow-sm hover:-translate-y-0.5"
              )}
            >
              {isSelected && (
                <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-primary flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-primary-foreground" />
                </div>
              )}

              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
                style={{ backgroundColor: `${preset.color}15` }}
              >
                <Icon className="w-6 h-6" style={{ color: preset.color }} />
              </div>

              <h3 className="text-base font-semibold text-foreground mb-1">{preset.name}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed mb-3">{preset.description}</p>

              <div className="flex flex-wrap gap-1.5">
                {preset.enabled_modules.slice(0, 4).map(m => (
                  <Badge key={m} variant="secondary" className="text-[10px] px-1.5 py-0 capitalize">
                    {MODULE_META[m as keyof typeof MODULE_META]?.label || m}
                  </Badge>
                ))}
                {preset.enabled_modules.length > 4 && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    +{preset.enabled_modules.length - 4}
                  </Badge>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Current config summary */}
      {config.presetName && (
        <div className="rounded-xl border border-border/50 bg-muted/30 p-4">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Active QuoMode:</span> {config.presetName} — {config.modules.length} modules, {config.eventTabs.length} event tabs, {config.sidebar.length} sidebar items
          </p>
        </div>
      )}

      <Separator className="my-8" />

      {/* Module toggles */}
      <div>
        <h2 className="text-lg font-serif font-semibold text-foreground mb-1">Module Visibility</h2>
        <p className="text-sm text-muted-foreground mb-5">
          Your QuoMode enables the modules below. Toggle any off if you don't need them — your data is always preserved.
        </p>

        {modulesLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card divide-y divide-border">
            {availableModules.map((key) => {
              const meta = MODULE_META[key as keyof typeof MODULE_META];
              if (!meta) return null;
              const Icon = MODULE_ICONS[key] || Sparkles;
              return (
                <div key={key} className="flex items-center gap-3.5 px-4 py-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{meta.label}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{meta.description}</p>
                  </div>
                  <Switch
                    checked={modules[key as keyof typeof modules] ?? true}
                    onCheckedChange={(checked) => toggleModule(key as any, checked)}
                  />
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-3">
          Disabling a module hides it from navigation and the dashboard. Your data is preserved and will reappear when re-enabled.
        </p>
      </div>
    </div>
    </>
  );
};

export default PersonaSettings;
