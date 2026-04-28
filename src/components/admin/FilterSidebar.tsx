import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { X, Save, Bookmark, Trash2, Filter, RotateCcw, Check, ChevronsUpDown, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { DATE_PRESETS } from "@/lib/dateRangePresets";

export type FilterFieldType =
  | "text"
  | "select"
  | "multi-select"
  | "searchable-multi-select"
  | "date-range"
  | "number-range"
  | "boolean"
  | "dynamic-date"
  | "pipeline-cascade";

export interface PipelineCascadeMeta {
  /** Lead types (client types) shown in step 1 */
  leadTypes: { value: string; label: string }[];
  /** All pipeline stages, with their lead-type key — we filter by step-1 selection */
  stages: { id: string; name: string; client_type_key: string }[];
}

export interface FilterFieldConfig {
  key: string;
  label: string;
  type: FilterFieldType;
  options?: { value: string; label: string }[];
  placeholder?: string;
  /** Optional grouping key. Fields with the same `group` are rendered together. */
  group?: string;
  /** Cascade-specific meta — only used by type === "pipeline-cascade" */
  cascade?: PipelineCascadeMeta;
}

export type FilterValues = Record<string, any>;

interface SavedFilter {
  id: string;
  name: string;
  filters: FilterValues;
}

interface FilterSidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  section: "contacts" | "events" | "vendors";
  fields: FilterFieldConfig[];
  filters: FilterValues;
  onFiltersChange: (filters: FilterValues) => void;
  matchingCount?: number;
}

const SECTION_ORDER = ["pipeline", "basics", "status", "engagement", "tags", "custom"];
const SECTION_LABELS: Record<string, string> = {
  pipeline: "Pipeline activity",
  basics: "Basics",
  status: "Status",
  engagement: "Engagement",
  tags: "Tags",
  custom: "Custom fields",
};

const isFieldActive = (value: any) => {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value) && value.length === 0) return false;
  if (typeof value === "object" && !Array.isArray(value)) {
    // for { preset, from, to } / { client_type, stage_ids, date }
    return Object.values(value).some((v) =>
      Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== ""
    );
  }
  return true;
};

const SearchableMultiSelect = ({
  field,
  value,
  filters,
  onFiltersChange,
}: {
  field: FilterFieldConfig;
  value: any;
  filters: FilterValues;
  onFiltersChange: (f: FilterValues) => void;
}) => {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const selected: string[] = Array.isArray(value) ? value : [];
  const options = field.options || [];
  const filtered = options.filter((opt) => opt.label.toLowerCase().includes(search.toLowerCase()));

  const toggle = (val: string) => {
    const newVal = selected.includes(val)
      ? selected.filter((v) => v !== val)
      : [...selected, val];
    onFiltersChange({ ...filters, [field.key]: newVal });
  };

  return (
    <div className="space-y-1.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "w-full flex items-center justify-between gap-1 px-3 py-1.5 rounded-md border text-xs text-left transition-colors",
              selected.length > 0 ? "border-accent bg-accent/5" : "border-border hover:border-accent/50"
            )}
          >
            <span className="text-muted-foreground truncate">
              {selected.length === 0
                ? field.placeholder || `Select ${field.label.toLowerCase()}…`
                : `${selected.length} selected`}
            </span>
            <ChevronsUpDown className="w-3 h-3 text-muted-foreground shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-0 max-h-[50vh] z-50 bg-popover" align="start">
          <div className="p-2 border-b border-border">
            <Input
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 text-base sm:text-xs"
              autoFocus
            />
          </div>
          <div className="max-h-48 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">No matches</p>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggle(opt.value)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left",
                    selected.includes(opt.value)
                      ? "bg-accent/10 text-accent-foreground"
                      : "hover:bg-muted text-foreground"
                  )}
                >
                  <div
                    className={cn(
                      "w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0",
                      selected.includes(opt.value) ? "bg-accent border-accent" : "border-border"
                    )}
                  >
                    {selected.includes(opt.value) && <Check className="w-2.5 h-2.5 text-accent-foreground" />}
                  </div>
                  <span className="truncate">{opt.label}</span>
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selected.map((val) => {
            const opt = options.find((o) => o.value === val);
            return (
              <Badge key={val} variant="secondary" className="text-[10px] gap-1 pr-1 font-normal">
                {opt?.label || val}
                <button onClick={() => toggle(val)} className="hover:text-destructive transition-colors">
                  <X className="w-2.5 h-2.5" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * Three-step cascading filter:
 *   1. Lead Type → 2. Pipeline Stage(s) → 3. Date reached
 * Value shape:
 *   { client_type?: string, stage_ids?: string[], date?: { preset, from?, to? } }
 */
const PipelineCascade = ({
  field,
  value,
  filters,
  onFiltersChange,
}: {
  field: FilterFieldConfig;
  value: any;
  filters: FilterValues;
  onFiltersChange: (f: FilterValues) => void;
}) => {
  const meta = field.cascade!;
  const v = value || {};
  const clientType: string = v.client_type || "";
  const stageIds: string[] = Array.isArray(v.stage_ids) ? v.stage_ids : [];
  const date = v.date || {};
  const preset: string = date.preset || "";

  const stagesForType = clientType
    ? meta.stages.filter((s) => s.client_type_key === clientType)
    : [];

  const update = (next: any) => {
    const isEmpty =
      !next.client_type && (!next.stage_ids || next.stage_ids.length === 0) && !next.date?.preset;
    onFiltersChange({ ...filters, [field.key]: isEmpty ? undefined : next });
  };

  const setLeadType = (key: string) => {
    if (key === clientType) {
      update({}); // clear all
    } else {
      // Switching lead type clears stages so we don't keep stale ones
      update({ client_type: key, stage_ids: [], date });
    }
  };

  const toggleStage = (id: string) => {
    const next = stageIds.includes(id) ? stageIds.filter((x) => x !== id) : [...stageIds, id];
    update({ ...v, client_type: clientType, stage_ids: next });
  };

  const setPreset = (p: string) => {
    if (!p) {
      update({ ...v, date: undefined });
    } else {
      update({ ...v, date: { preset: p, from: date.from, to: date.to } });
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
      {/* Step 1 — Lead Type */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">
          Step 1 · Lead Type
        </p>
        <div className="flex flex-wrap gap-1.5">
          {meta.leadTypes.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setLeadType(opt.value)}
              className={cn(
                "px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors",
                clientType === opt.value
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Step 2 — Stage (only when lead type chosen) */}
      {clientType && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">
            Step 2 · Pipeline Stage{stageIds.length > 0 ? ` (${stageIds.length})` : ""}
          </p>
          {stagesForType.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No pipeline stages defined for this lead type.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {stagesForType.map((s) => {
                const on = stageIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleStage(s.id)}
                    className={cn(
                      "px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors",
                      on
                        ? "bg-accent text-accent-foreground border-accent"
                        : "bg-background text-muted-foreground border-border hover:border-accent/50"
                    )}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Step 3 — Date reached (only when lead type + stage chosen) */}
      {clientType && stageIds.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">
            Step 3 · Reached
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setPreset("")}
              className={cn(
                "px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors",
                !preset
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              )}
            >
              Any time
            </button>
            {DATE_PRESETS.map((p) => (
              <button
                key={p.val}
                type="button"
                onClick={() => setPreset(p.val)}
                className={cn(
                  "px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors",
                  preset === p.val
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                )}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset("custom")}
              className={cn(
                "px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors",
                preset === "custom"
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              )}
            >
              Custom Range
            </button>
          </div>
          {preset === "custom" && (
            <div className="flex gap-2 pt-1">
              <Input
                type="date"
                value={date.from || ""}
                onChange={(e) =>
                  update({ ...v, date: { preset: "custom", from: e.target.value, to: date.to } })
                }
                className="text-base sm:text-sm h-8 flex-1"
              />
              <Input
                type="date"
                value={date.to || ""}
                onChange={(e) =>
                  update({ ...v, date: { preset: "custom", from: date.from, to: e.target.value } })
                }
                className="text-base sm:text-sm h-8 flex-1"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const FilterSidebar = ({
  open,
  onOpenChange,
  section,
  fields,
  filters,
  onFiltersChange,
  matchingCount,
}: FilterSidebarProps) => {
  const { user } = useAuth();
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [saveName, setSaveName] = useState("");
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<Set<string>>(new Set(["pipeline"]));

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (roleData?.org_id) {
        setOrgId(roleData.org_id);
        fetchSavedFilters(roleData.org_id);
      }
    })();
  }, [user]);

  const fetchSavedFilters = async (oid: string) => {
    const { data } = await supabase
      .from("saved_filters")
      .select("id, name, filters")
      .eq("org_id", oid)
      .eq("section", section)
      .order("created_at", { ascending: false });
    setSavedFilters((data as any[])?.map((d) => ({ ...d, filters: d.filters as FilterValues })) || []);
  };

  const handleSaveFilter = async () => {
    if (!saveName.trim() || !orgId || !user) return;
    const { error } = await supabase.from("saved_filters").insert({
      org_id: orgId,
      name: saveName.trim(),
      section,
      filters,
      created_by: user.id,
    } as any);
    if (error) {
      toast.error("Failed to save filter");
    } else {
      toast.success("Filter saved");
      setSaveName("");
      setShowSaveInput(false);
      fetchSavedFilters(orgId);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    await supabase.from("saved_filters").delete().eq("id", id);
    if (orgId) fetchSavedFilters(orgId);
    toast.success("Saved filter deleted");
  };

  const handleLoadSaved = (saved: SavedFilter) => {
    onFiltersChange(saved.filters);
    toast.success(`Loaded "${saved.name}"`);
  };

  const handleClearAll = () => {
    onFiltersChange({});
  };

  const activeCount = Object.values(filters).filter(isFieldActive).length;

  // Auto-open sections that contain active filters whenever the sheet opens
  useEffect(() => {
    if (!open) return;
    const activeSections = new Set<string>(["pipeline"]);
    for (const f of fields) {
      if (isFieldActive(filters[f.key])) {
        activeSections.add(f.group || "basics");
      }
    }
    setOpenSections(activeSections);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const renderFieldInput = (field: FilterFieldConfig) => {
    const value = filters[field.key];

    switch (field.type) {
      case "text":
        return (
          <Input
            placeholder={field.placeholder || `Filter by ${field.label.toLowerCase()}…`}
            value={value || ""}
            onChange={(e) => onFiltersChange({ ...filters, [field.key]: e.target.value })}
            className="text-base sm:text-sm h-8"
          />
        );

      case "select":
        return (
          <div className="flex flex-wrap gap-1.5 max-h-28 sm:max-h-none overflow-y-auto">
            <button
              type="button"
              onClick={() => onFiltersChange({ ...filters, [field.key]: "" })}
              className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                !value || value === ""
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              }`}
            >
              All
            </button>
            {field.options?.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFiltersChange({ ...filters, [field.key]: opt.value })}
                className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  value === opt.value
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        );

      case "multi-select": {
        const selected: string[] = Array.isArray(value) ? value : [];
        return (
          <div className="flex flex-wrap gap-1.5 max-h-28 sm:max-h-24 overflow-y-auto">
            {field.options?.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  const newVal = selected.includes(opt.value)
                    ? selected.filter((v) => v !== opt.value)
                    : [...selected, opt.value];
                  onFiltersChange({ ...filters, [field.key]: newVal });
                }}
                className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  selected.includes(opt.value)
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        );
      }

      case "searchable-multi-select":
        return <SearchableMultiSelect field={field} value={value} filters={filters} onFiltersChange={onFiltersChange} />;

      case "pipeline-cascade":
        return <PipelineCascade field={field} value={value} filters={filters} onFiltersChange={onFiltersChange} />;

      case "date-range":
        return (
          <div className="flex gap-2">
            <Input
              type="date"
              value={value?.from || ""}
              onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, from: e.target.value } })}
              className="text-base sm:text-sm h-8 flex-1"
            />
            <Input
              type="date"
              value={value?.to || ""}
              onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, to: e.target.value } })}
              className="text-base sm:text-sm h-8 flex-1"
            />
          </div>
        );

      case "number-range":
        return (
          <div className="flex gap-2 items-center">
            <Input
              type="number"
              placeholder="Min"
              value={value?.min ?? ""}
              onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, min: e.target.value } })}
              className="text-base sm:text-sm h-8 flex-1"
            />
            <span className="text-muted-foreground text-xs">–</span>
            <Input
              type="number"
              placeholder="Max"
              value={value?.max ?? ""}
              onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, max: e.target.value } })}
              className="text-base sm:text-sm h-8 flex-1"
            />
          </div>
        );

      case "boolean":
        return (
          <div className="flex gap-1.5">
            {[
              { val: "", label: "Any" },
              { val: "true", label: "Yes" },
              { val: "false", label: "No" },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => onFiltersChange({ ...filters, [field.key]: opt.val })}
                className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  (value || "") === opt.val
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        );

      case "dynamic-date": {
        const preset = value?.preset || "";
        return (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, [field.key]: undefined })}
                className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  !preset
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                All
              </button>
              {DATE_PRESETS.map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, [field.key]: { preset: p.val } })}
                  className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                    preset === p.val
                      ? "bg-accent text-accent-foreground border-accent"
                      : "bg-background text-muted-foreground border-border hover:border-accent/50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, [field.key]: { preset: "custom" } })}
                className={`px-2.5 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  preset === "custom"
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                Custom Range
              </button>
            </div>
            {preset === "custom" && (
              <div className="flex gap-2">
                <Input
                  type="date"
                  value={value?.from || ""}
                  onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, preset: "custom", from: e.target.value } })}
                  className="text-base sm:text-sm h-8 flex-1"
                />
                <Input
                  type="date"
                  value={value?.to || ""}
                  onChange={(e) => onFiltersChange({ ...filters, [field.key]: { ...value, preset: "custom", to: e.target.value } })}
                  className="text-base sm:text-sm h-8 flex-1"
                />
              </div>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  // Group fields by section
  const grouped: Record<string, FilterFieldConfig[]> = {};
  for (const f of fields) {
    const g = f.group || "basics";
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(f);
  }
  const sectionKeys = SECTION_ORDER.filter((k) => grouped[k]?.length);
  // Append any unknown groups at the end
  for (const k of Object.keys(grouped)) {
    if (!sectionKeys.includes(k)) sectionKeys.push(k);
  }

  const toggleSection = (key: string) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const sectionActiveCount = (key: string) =>
    (grouped[key] || []).filter((f) => isFieldActive(filters[f.key])).length;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="top"
        className="h-[85dvh] max-h-[85dvh] p-0 flex flex-col overflow-hidden [&>button:last-of-type]:hidden rounded-b-xl"
      >
        <SheetHeader className="px-4 pt-4 pb-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle className="font-serif text-base flex items-center gap-2 min-w-0">
              <Filter className="w-4 h-4 shrink-0" />
              Filters
              {activeCount > 0 && (
                <span className="text-[10px] font-sans font-semibold bg-accent text-accent-foreground px-2 py-0.5 rounded-full">
                  {activeCount}
                </span>
              )}
              {activeCount > 0 && matchingCount !== undefined && (
                <span className="text-xs font-sans font-medium text-muted-foreground truncate">
                  · {matchingCount} matching {section === "contacts" ? "contact" : section === "events" ? "event" : "vendor"}
                  {matchingCount !== 1 ? "s" : ""}
                </span>
              )}
            </SheetTitle>
            <div className="flex items-center gap-1 shrink-0">
              {activeCount > 0 && (
                <Button variant="ghost" size="sm" onClick={handleClearAll} className="text-xs gap-1 h-7">
                  <RotateCcw className="w-3 h-3" /> Clear
                </Button>
              )}
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onOpenChange(false)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div className="p-3 sm:p-4 space-y-2">
            {sectionKeys.map((key) => {
              const isOpen = openSections.has(key);
              const sectionFields = grouped[key] || [];
              const activeInSection = sectionActiveCount(key);
              return (
                <div key={key} className="rounded-lg border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => toggleSection(key)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-muted/40 transition-colors rounded-lg"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-muted-foreground transition-transform shrink-0",
                          !isOpen && "-rotate-90"
                        )}
                      />
                      <span className="text-xs font-sans font-semibold tracking-widest uppercase">
                        {SECTION_LABELS[key] || key}
                      </span>
                      {activeInSection > 0 && (
                        <span className="text-[10px] font-sans font-semibold bg-accent text-accent-foreground px-1.5 py-0.5 rounded-full">
                          {activeInSection}
                        </span>
                      )}
                    </div>
                    {!isOpen && sectionFields.length > 0 && (
                      <span className="text-[10px] text-muted-foreground truncate hidden sm:block">
                        {sectionFields.map((f) => f.label).slice(0, 4).join(" · ")}
                        {sectionFields.length > 4 ? " · …" : ""}
                      </span>
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {sectionFields.map((field) => {
                        const value = filters[field.key];
                        const hasValue = isFieldActive(value);
                        const fullWidth = field.type === "pipeline-cascade" || field.type === "dynamic-date";
                        return (
                          <div
                            key={field.key}
                            className={cn("space-y-1.5", fullWidth && "sm:col-span-2 lg:col-span-3")}
                          >
                            {field.type !== "pipeline-cascade" && (
                              <label className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-1.5">
                                {field.label}
                                {hasValue && <span className="w-1.5 h-1.5 rounded-full bg-accent" />}
                              </label>
                            )}
                            {renderFieldInput(field)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <Separator />

          {/* Saved Filters */}
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-1.5">
                <Bookmark className="w-3 h-3" /> Saved Lists
              </h3>
              {!showSaveInput && activeCount > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setShowSaveInput(true)} className="text-xs h-7 gap-1">
                  <Save className="w-3 h-3" /> Save Current
                </Button>
              )}
            </div>

            {showSaveInput && (
              <div className="flex gap-2 mb-3">
                <Input
                  placeholder="Filter name…"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="text-base sm:text-sm h-8 flex-1"
                  onKeyDown={(e) => e.key === "Enter" && handleSaveFilter()}
                />
                <Button size="sm" onClick={handleSaveFilter} className="h-8 text-xs">
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowSaveInput(false);
                    setSaveName("");
                  }}
                  className="h-8 px-2"
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )}

            {savedFilters.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No saved lists yet. Apply filters and save them for quick access.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {savedFilters.map((sf) => (
                  <div
                    key={sf.id}
                    className="flex items-center gap-1.5 group px-3 py-1.5 rounded-full border border-border hover:border-accent/50 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => handleLoadSaved(sf)}
                  >
                    <span className="text-xs font-sans text-foreground">{sf.name}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSaved(sf.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default FilterSidebar;
