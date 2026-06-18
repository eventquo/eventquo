import { useMemo, useState } from "react";
import { useOrgPersona, PersonaPreset } from "@/hooks/useOrgPersona";
import { useAuth } from "@/hooks/useAuth";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Camera, CalendarHeart, Music, Building2, Sparkles, Film, BookHeart, Plus, Lock, X } from "lucide-react";
import { Link } from "react-router-dom";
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

const TIER_LEVEL: Record<string, number> = {
  package_one: 1,
  package_two: 2,
  package_three: 3,
};

interface Props {
  collapsed?: boolean;
}

export default function BrandStrip({ collapsed = false }: Props) {
  const { brands, presets, addBrand, removeBrand, orgPersona } = useOrgPersona();
  const { subscription, role } = useAuth();
  const { has: hasOverride } = useOrgOverrides();
  const [open, setOpen] = useState(false);

  const isImpersonating = typeof window !== "undefined" && !!sessionStorage.getItem("impersonating_as");
  const currentLevel = subscription.onTrial
    ? TIER_LEVEL.package_three
    : subscription.tier ? (TIER_LEVEL[subscription.tier] ?? 0) : 0;
  const allowed =
    (role === "super_admin" && !isImpersonating) ||
    hasOverride("all_modules") ||
    currentLevel >= TIER_LEVEL.package_three;

  const isCustom = orgPersona?.is_custom;
  const activeIds = new Set(brands.map((b) => b.id));
  const availablePresets = useMemo(
    () => presets.filter((p) => p.is_system && !p.is_hidden && !activeIds.has(p.id)),
    [presets, activeIds]
  );

  const canAdd = !isCustom && brands.length > 0 && brands.length < 3 && availablePresets.length > 0;

  const handleAdd = async (p: PersonaPreset) => {
    if (!allowed) return;
    const ok = await addBrand(p.id);
    if (ok) {
      toast.success(`${p.name} brand added`);
      setOpen(false);
    } else {
      toast.error("Could not add brand");
    }
  };

  const handleRemove = async (p: PersonaPreset) => {
    const ok = await removeBrand(p.id);
    if (ok) toast.success(`${p.name} brand removed`);
    else toast.error("Could not remove brand");
  };

  if (brands.length === 0 && !isCustom) return null;

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1 py-2">
        {brands.map((b) => (
          <span
            key={b.id}
            title={`${b.name} mode`}
            className="block h-2 w-2 rounded-full"
            style={{ backgroundColor: b.color }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
      {brands.map((b, idx) => {
        const Icon = PRESET_ICONS[b.icon] || Sparkles;
        const isPrimary = idx === 0;
        const chip = (
          <span
            className="inline-flex items-center gap-1 rounded-full pl-1.5 pr-2 py-0.5 text-[10px] font-medium border"
            style={{
              backgroundColor: `${b.color}22`,
              borderColor: `${b.color}55`,
              color: "hsl(var(--primary-foreground))",
            }}
          >
            <span
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full"
              style={{ backgroundColor: b.color }}
            >
              <Icon className="h-2 w-2 text-white" />
            </span>
            <span className="truncate max-w-[80px]">{b.name}</span>
          </span>
        );
        if (isPrimary) return <span key={b.id}>{chip}</span>;
        return (
          <DropdownMenu key={b.id}>
            <DropdownMenuTrigger asChild>
              <button>{chip}</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-40">
              <DropdownMenuItem onClick={() => handleRemove(b)} className="text-destructive">
                <X className="w-3.5 h-3.5 mr-2" /> Remove brand
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}

      {canAdd && allowed && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium border border-primary-foreground/20 text-primary-foreground/70 hover:bg-primary-foreground/10 hover:text-primary-foreground"
              title="Add another brand"
            >
              <Plus className="h-3 w-3" /> Brand
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-56 p-1">
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
              Add another QuoMode ({brands.length - 1}/2 used)
            </p>
            {availablePresets.map((p) => {
              const Icon = PRESET_ICONS[p.icon] || Sparkles;
              return (
                <button
                  key={p.id}
                  onClick={() => handleAdd(p)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded"
                    style={{ backgroundColor: `${p.color}20` }}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: p.color }} />
                  </span>
                  <span className="flex-1 truncate">{p.name}</span>
                </button>
              );
            })}
          </PopoverContent>
        </Popover>
      )}

      {canAdd && !allowed && (
        <Link
          to="/admin/billing"
          className={cn(
            "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
            "border border-primary-foreground/20 text-primary-foreground/50 hover:text-primary-foreground/80"
          )}
          title="Upgrade to Business to add more brands"
        >
          <Lock className="h-3 w-3" /> Add brand
        </Link>
      )}
    </div>
  );
}
