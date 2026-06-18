import { useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { useOrgPersona, PersonaPreset } from "@/hooks/useOrgPersona";
import { useOrgModules, ALL_MODULE_KEYS, MODULE_META, type ModuleKey } from "@/hooks/useOrgModules";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PersonaSwitchOverlay from "@/components/admin/PersonaSwitchOverlay";
import UpgradeGate from "@/components/admin/UpgradeGate";
import BrandIdentitiesSection from "@/components/admin/BrandIdentitiesSection";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Check, Camera, CalendarHeart, Music, Building2, Sparkles, Film, BookHeart, CalendarCheck, Workflow, CheckSquare, UserPlus, Receipt, Package, Clock } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PRESET_ICONS: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  "camera": Camera,
  "music": Music,
  "building-2": Building2,
  "film": Film,
  "book-heart": BookHeart,
};

const MODULE_ICONS: Record<string, React.ElementType> = {
  events: CalendarCheck,
  vendors: Building2,
  task_flows: Workflow,
  todos: CheckSquare,
  staff: UserPlus,
  expenses: Receipt,
  rentals: Package,
  appointments: Clock,
};

const MODULE_SIDEBAR_KEYS: Partial<Record<ModuleKey, string>> = {
  events: "events",
  vendors: "vendors",
  task_flows: "task_flows",
  todos: "todos",
  staff: "staff",
  rentals: "rentals",
  appointments: "appointments",
};

const PersonaSettings = () => {
  const {
    presets,
    orgPersona,
    config,
    brands,
    loading,
    selectPreset,
    saveCustomConfig,
    addBrand,
    removeBrand,
  } = useOrgPersona();

  const { modules, loading: modulesLoading, toggleModule } = useOrgModules();

  const [switchOverlay, setSwitchOverlay] = useState<{
    name: string;
    icon: string;
    color: string;
  } | null>(null);

  const selectedPresetId = orgPersona?.preset_id;
  const isCustom = orgPersona?.is_custom || false;
  const extraBrands = brands.slice(1);
  const availableExtras = presets.filter(
    (p) => p.is_system && !p.is_hidden && p.id !== selectedPresetId && !extraBrands.find((b) => b.id === p.id)
  );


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

  const handleToggleModule = useCallback(async (key: ModuleKey, enabled: boolean) => {
    const didToggle = await toggleModule(key, enabled);
    if (!didToggle) {
      toast.error("Could not update module. Please try again.");
      return;
    }
    // Intentionally do NOT call saveCustomConfig — module on/off is persisted
    // independently in org_modules and must not flip the persona to "Custom".
    // The selected QuoMode preset stays intact.
    toast.success(enabled ? `${MODULE_META[key].label} enabled` : `${MODULE_META[key].label} disabled`);
  }, [toggleModule]);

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
        {presets.filter(p => p.is_system && !p.is_hidden).map((preset) => {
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

      {/* Additional brands (Business tier) */}
      {!isCustom && selectedPresetId && (
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg font-serif font-semibold text-foreground">Additional Brands</h2>
              <p className="text-sm text-muted-foreground">
                Run multiple QuoModes side-by-side in one CRM. Sidebar, modules, and event tabs from every brand will appear together.
              </p>
            </div>
            <Badge variant="outline" className="text-[10px]">Business plan · {extraBrands.length}/2</Badge>
          </div>
          <UpgradeGate minTier="package_three" featureName="Additional Brands" upgradeMessage="Run multiple QuoModes (e.g. Planner + Officiant + DJ) in one CRM. Upgrade to Business to add up to 2 additional brands.">
            <div className="rounded-xl border border-border/60 bg-card p-4">
              <div className="flex flex-wrap gap-2">
                {extraBrands.map((b) => {
                  const Icon = PRESET_ICONS[b.icon] || Sparkles;
                  return (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-2 rounded-full pl-2 pr-1 py-1 text-xs border"
                      style={{ borderColor: `${b.color}55`, backgroundColor: `${b.color}11` }}
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: b.color }}>
                        <Icon className="h-3 w-3 text-white" />
                      </span>
                      {b.name}
                      <button
                        onClick={async () => {
                          const ok = await removeBrand(b.id);
                          if (ok) toast.success(`${b.name} brand removed`);
                          else toast.error("Could not remove brand");
                        }}
                        className="ml-0.5 h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground"
                        aria-label={`Remove ${b.name}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
                {extraBrands.length === 0 && (
                  <p className="text-xs text-muted-foreground">No additional brands yet.</p>
                )}
              </div>

              {extraBrands.length < 2 && availableExtras.length > 0 && (
                <div className="mt-4 border-t border-border/50 pt-4">
                  <p className="text-xs font-medium text-foreground mb-2">Add a brand</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {availableExtras.map((p) => {
                      const Icon = PRESET_ICONS[p.icon] || Sparkles;
                      return (
                        <button
                          key={p.id}
                          onClick={async () => {
                            const ok = await addBrand(p.id);
                            if (ok) toast.success(`${p.name} brand added`);
                            else toast.error("Could not add brand");
                          }}
                          className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-left hover:border-primary hover:bg-muted/40 transition-colors"
                        >
                          <span className="flex h-7 w-7 items-center justify-center rounded-md" style={{ backgroundColor: `${p.color}20` }}>
                            <Icon className="h-4 w-4" style={{ color: p.color }} />
                          </span>
                          <span className="text-sm font-medium truncate">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </UpgradeGate>
        </div>
      )}

      <BrandIdentitiesSection />

      <Separator className="my-8" />


      {/* Module toggles */}
      <div>
        <h2 className="text-lg font-serif font-semibold text-foreground mb-1">Module Visibility</h2>
        <p className="text-sm text-muted-foreground mb-5">
          Turn modules on or off for your workspace. Enabling one also adds it back to your navigation on mobile and desktop.
        </p>

        {modulesLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-card divide-y divide-border">
            {ALL_MODULE_KEYS.map((key) => {
              const meta = MODULE_META[key];
              if (!meta) return null;
              const Icon = MODULE_ICONS[key] || Sparkles;
              const isEnabled = Boolean(modules[key] && config.modules.includes(key));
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
                    checked={isEnabled}
                    onCheckedChange={(checked) => handleToggleModule(key, checked)}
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
