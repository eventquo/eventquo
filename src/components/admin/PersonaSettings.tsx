import { useState, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
import { useOrgPersona, ALL_EVENT_TABS, ALL_SIDEBAR_ITEMS, PersonaPreset } from "@/hooks/useOrgPersona";
import { ALL_MODULE_KEYS, MODULE_META } from "@/hooks/useOrgModules";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PersonaSwitchOverlay from "@/components/admin/PersonaSwitchOverlay";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Check, Camera, CalendarHeart, Music, Building2, Sliders, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PRESET_ICONS: Record<string, React.ElementType> = {
  "calendar-heart": CalendarHeart,
  "camera": Camera,
  "music": Music,
  "building-2": Building2,
};

const PersonaSettings = () => {
  const {
    presets,
    orgPersona,
    config,
    loading,
    selectPreset,
    saveCustomConfig,
  } = useOrgPersona();

  const [showCustom, setShowCustom] = useState(config.isCustom);
  const [customModules, setCustomModules] = useState<string[]>(config.modules);
  const [customTabs, setCustomTabs] = useState<string[]>(config.eventTabs);
  const [customSidebar, setCustomSidebar] = useState<string[]>(config.sidebar);
  const [customHiddenCards, setCustomHiddenCards] = useState<string[]>(config.hiddenCards);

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
      toast.error("Could not switch personas. Please try again.");
      return;
    }
    setShowCustom(false);
    setSwitchOverlay({ name: preset.name, icon: preset.icon, color: preset.color });
  };

  const handleOverlayComplete = useCallback(() => {
    setSwitchOverlay(null);
    window.location.replace(`/admin?persona-refresh=${Date.now()}`);
  }, []);

  const handleEnableCustom = () => {
    setShowCustom(true);
    setCustomModules(config.modules);
    setCustomTabs(config.eventTabs);
    setCustomSidebar(config.sidebar);
    setCustomHiddenCards(config.hiddenCards);
  };

  const handleSaveCustom = async () => {
    await saveCustomConfig({
      modules: customModules,
      eventTabs: customTabs,
      sidebar: customSidebar,
      hiddenCards: customHiddenCards,
    });
    setSwitchOverlay({ name: "Custom", icon: "custom", color: "hsl(var(--accent))" });
  };

  const toggleInArray = (arr: string[], key: string): string[] =>
    arr.includes(key) ? arr.filter(k => k !== key) : [...arr, key];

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
      {!showCustom && config.presetName && (
        <div className="rounded-xl border border-border/50 bg-muted/30 p-4 mt-4">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Active persona:</span> {config.presetName} — {config.modules.length} modules, {config.eventTabs.length} event tabs, {config.sidebar.length} sidebar items
          </p>
        </div>
      )}
    </div>
    </>
  );
};

export default PersonaSettings;
