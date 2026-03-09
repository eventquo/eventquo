import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Plus, X, Filter, GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepFilter {
  type: "has_tag" | "missing_tag" | "type_equals" | "type_not_equals" | "has_open_event" | "form_submitted" | "form_not_submitted";
  value: string; // tag_id, type key, or form_id
}

export interface StepConditions {
  filters: StepFilter[];
  logic: "and" | "or";
  on_fail: "skip" | "stop";
}

interface StepFilterEditorProps {
  conditions: StepConditions | null;
  onChange: (conditions: StepConditions) => void;
  tags: { id: string; name: string; color: string }[];
  contactTypes: { value: string; label: string }[];
  forms: { id: string; name: string }[];
}

const FILTER_TYPE_LABELS: Record<string, string> = {
  has_tag: "Has tag",
  missing_tag: "Does not have tag",
  type_equals: "Contact type is",
  type_not_equals: "Contact type is not",
  has_open_event: "Has open event",
  form_submitted: "Form submitted",
  form_not_submitted: "Form not submitted",
};

const FILTER_TYPES = [
  { value: "has_tag", label: "Has tag", group: "Tags" },
  { value: "missing_tag", label: "Does not have tag", group: "Tags" },
  { value: "type_equals", label: "Contact type is", group: "Type" },
  { value: "type_not_equals", label: "Contact type is not", group: "Type" },
  { value: "has_open_event", label: "Has open event", group: "Events" },
  { value: "form_submitted", label: "Form submitted", group: "Forms" },
  { value: "form_not_submitted", label: "Form not submitted", group: "Forms" },
];

const getDefaults = (): StepConditions => ({
  filters: [],
  logic: "and",
  on_fail: "skip",
});

export default function StepFilterEditor({ conditions, onChange, tags, contactTypes, forms }: StepFilterEditorProps) {
  const cond = conditions || getDefaults();
  const filters = cond.filters || [];

  const update = (partial: Partial<StepConditions>) => {
    onChange({ ...cond, ...partial });
  };

  const addFilter = () => {
    update({ filters: [...filters, { type: "has_tag", value: "" }] });
  };

  const removeFilter = (index: number) => {
    const updated = filters.filter((_, i) => i !== index);
    if (updated.length === 0) {
      onChange(getDefaults());
    } else {
      update({ filters: updated });
    }
  };

  const updateFilter = (index: number, partial: Partial<StepFilter>) => {
    const updated = filters.map((f, i) => (i === index ? { ...f, ...partial } : f));
    update({ filters: updated });
  };

  const needsValue = (type: string) => type !== "has_open_event";

  const getValueOptions = (type: string) => {
    if (type === "has_tag" || type === "missing_tag") {
      return tags.map(t => ({ value: t.id, label: t.name, color: t.color }));
    }
    if (type === "type_equals" || type === "type_not_equals") {
      return contactTypes.map(t => ({ value: t.value, label: t.label }));
    }
    if (type === "form_submitted" || type === "form_not_submitted") {
      return forms.map(f => ({ value: f.id, label: f.name }));
    }
    return [];
  };

  const getFilterSummary = (filter: StepFilter) => {
    const label = FILTER_TYPE_LABELS[filter.type] || filter.type;
    if (filter.type === "has_open_event") return label;
    const options = getValueOptions(filter.type);
    const valueName = options.find(o => o.value === filter.value)?.label || "…";
    return `${label}: ${valueName}`;
  };

  if (filters.length === 0) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Step Conditions</span>
        </div>
        <button
          type="button"
          onClick={addFilter}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border-2 border-dashed border-border hover:border-primary/40 hover:bg-primary/5 transition-colors text-xs text-muted-foreground hover:text-foreground"
        >
          <GitBranch className="w-3 h-3" />
          Add if/then condition
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <GitBranch className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Step Conditions</span>
        </div>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={addFilter}>
          <Plus className="w-3 h-3" /> Add
        </Button>
      </div>

      <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2.5">
        {/* Logic selector */}
        {filters.length > 1 && (
          <div className="flex items-center gap-2 pb-2 border-b border-primary/10">
            <span className="text-xs text-muted-foreground">Match</span>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-background border border-border">
              <button
                type="button"
                onClick={() => update({ logic: "and" })}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium transition-all",
                  cond.logic === "and" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                ALL (AND)
              </button>
              <button
                type="button"
                onClick={() => update({ logic: "or" })}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-medium transition-all",
                  cond.logic === "or" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                ANY (OR)
              </button>
            </div>
            <span className="text-xs text-muted-foreground">conditions must match</span>
          </div>
        )}

        {/* Filters */}
        {filters.map((filter, index) => (
          <div key={index} className="flex items-center gap-2">
            {index > 0 && (
              <Badge variant="outline" className="text-[10px] shrink-0 bg-background">
                {cond.logic === "and" ? "AND" : "OR"}
              </Badge>
            )}
            <Select value={filter.type} onValueChange={(v) => updateFilter(index, { type: v as StepFilter["type"], value: "" })}>
              <SelectTrigger className="h-8 text-xs flex-1 min-w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTER_TYPES.map(ft => (
                  <SelectItem key={ft.value} value={ft.value}>{ft.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {needsValue(filter.type) && (
              <Select value={filter.value || ""} onValueChange={(v) => updateFilter(index, { value: v })}>
                <SelectTrigger className={cn("h-8 text-xs flex-1 min-w-[120px]", !filter.value && "border-destructive/50")}>
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {getValueOptions(filter.type).map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <div className="flex items-center gap-2">
                        {"color" in opt && <div className="w-2 h-2 rounded-full" style={{ background: (opt as any).color }} />}
                        {opt.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive shrink-0"
              onClick={() => removeFilter(index)}
            >
              <X className="w-3 h-3" />
            </Button>
          </div>
        ))}

        {/* On-fail behavior */}
        <div className="flex items-center gap-2 pt-2 border-t border-primary/10">
          <span className="text-xs text-muted-foreground whitespace-nowrap">If not met:</span>
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-background border border-border">
            <button
              type="button"
              onClick={() => update({ on_fail: "skip" })}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-all",
                cond.on_fail === "skip" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Skip Step
            </button>
            <button
              type="button"
              onClick={() => update({ on_fail: "stop" })}
              className={cn(
                "px-2.5 py-1 rounded text-xs font-medium transition-all",
                cond.on_fail === "stop" ? "bg-destructive text-destructive-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Stop Flow
            </button>
          </div>
        </div>

        <p className="text-[10px] text-muted-foreground leading-relaxed">
          {cond.on_fail === "skip"
            ? "This step will be skipped but the flow continues to the next step."
            : "The contact will be exited from the flow entirely."}
        </p>
      </div>
    </div>
  );
}
