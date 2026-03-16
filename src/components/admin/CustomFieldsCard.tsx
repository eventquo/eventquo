import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useCustomFields, useCustomFieldValues, isFieldVisible } from "@/hooks/useCustomFields";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, Save, X, Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface CustomFieldsCardProps {
  entityType: "contact" | "vendor" | "event";
  entityId: string | undefined;
  /** The current classification value (e.g. client_type key, vendor category id, event type id) */
  entityClassification?: string;
}

const CustomFieldsCard = ({ entityType, entityId, entityClassification }: CustomFieldsCardProps) => {
  const { orgId } = useOrgId();
  const { fields, loading: fieldsLoading } = useCustomFields(entityType);
  const { values, loading: valuesLoading, saveValue } = useCustomFieldValues(entityId, fields);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [orgName, setOrgName] = useState("");

  useEffect(() => {
    if (!orgId) return;
    (supabase.from("organizations") as any)
      .select("name")
      .eq("id", orgId)
      .maybeSingle()
      .then(({ data }: any) => {
        if (data?.name) setOrgName(data.name);
      });
  }, [orgId]);

  useEffect(() => {
    setDraft({ ...values });
  }, [values]);

  if (fieldsLoading || valuesLoading) return null;

  const visibleFields = fields.filter((f) => isFieldVisible(f, entityClassification));
  if (visibleFields.length === 0) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const field of visibleFields) {
        const val = draft[field.id] ?? "";
        if (val !== (values[field.id] ?? "")) {
          await saveValue(field.id, val);
        }
      }
      toast.success("Custom fields saved");
      setEditing(false);
    } catch {
      toast.error("Failed to save");
    }
    setSaving(false);
  };

  const handleCancel = () => {
    setDraft({ ...values });
    setEditing(false);
  };

  const renderField = (field: typeof fields[0]) => {
    const val = editing ? (draft[field.id] ?? "") : (values[field.id] ?? "");

    if (!editing) {
      if (!val) return <span className="text-muted-foreground text-xs italic">—</span>;

      if (field.field_type === "multiselect") {
        const selected = (() => { try { return JSON.parse(val); } catch { return []; } })() as string[];
        if (selected.length === 0) return <span className="text-muted-foreground text-xs italic">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {selected.map((s) => (
              <Badge key={s} variant="secondary" className="text-[10px]">{s}</Badge>
            ))}
          </div>
        );
      }

      if (field.field_type === "currency") {
        const num = parseFloat(val);
        return <span className="text-sm">{isNaN(num) ? val : `$${num.toLocaleString("en-US", { minimumFractionDigits: 2 })}`}</span>;
      }

      if (field.field_type === "date" || field.field_type === "datetime") {
        try {
          const d = new Date(val);
          return <span className="text-sm">{field.field_type === "datetime" ? d.toLocaleString() : d.toLocaleDateString()}</span>;
        } catch {
          return <span className="text-sm">{val}</span>;
        }
      }

      return <span className="text-sm whitespace-pre-wrap">{val}</span>;
    }

    switch (field.field_type) {
      case "textarea":
        return (
          <Textarea
            value={val}
            onChange={(e) => setDraft((prev) => ({ ...prev, [field.id]: e.target.value }))}
            rows={2}
            className="text-sm"
          />
        );
      case "number":
      case "currency":
        return (
          <Input
            type="number"
            step={field.field_type === "currency" ? "0.01" : "1"}
            value={val}
            onChange={(e) => setDraft((prev) => ({ ...prev, [field.id]: e.target.value }))}
            className="text-sm"
          />
        );
      case "date":
        return (
          <Input
            type="date"
            value={val}
            onChange={(e) => setDraft((prev) => ({ ...prev, [field.id]: e.target.value }))}
            className="text-sm"
          />
        );
      case "datetime":
        return (
          <Input
            type="datetime-local"
            value={val}
            onChange={(e) => setDraft((prev) => ({ ...prev, [field.id]: e.target.value }))}
            className="text-sm"
          />
        );
      case "select":
        return (
          <Select value={val} onValueChange={(v) => setDraft((prev) => ({ ...prev, [field.id]: v }))}>
            <SelectTrigger className="text-sm">
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">None</SelectItem>
              {field.field_options.map((opt) => (
                <SelectItem key={opt} value={opt}>{opt}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      case "multiselect": {
        const selected: string[] = (() => { try { return JSON.parse(val || "[]"); } catch { return []; } })();
        return (
          <div className="flex flex-wrap gap-1.5">
            {field.field_options.map((opt) => {
              const isSelected = selected.includes(opt);
              return (
                <Badge
                  key={opt}
                  variant={isSelected ? "default" : "outline"}
                  className="cursor-pointer text-xs"
                  onClick={() => {
                    const next = isSelected ? selected.filter((s) => s !== opt) : [...selected, opt];
                    setDraft((prev) => ({ ...prev, [field.id]: JSON.stringify(next) }));
                  }}
                >
                  {opt}
                </Badge>
              );
            })}
          </div>
        );
      }
      default:
        return (
          <Input
            value={val}
            onChange={(e) => setDraft((prev) => ({ ...prev, [field.id]: e.target.value }))}
            className="text-sm"
          />
        );
    }
  };

  // Group fields by field_group
  const grouped = visibleFields.reduce<{ group: string | null; fields: typeof visibleFields }[]>(
    (acc, field) => {
      const g = field.field_group || null;
      const existing = acc.find((a) => a.group === g);
      if (existing) {
        existing.fields.push(field);
      } else {
        acc.push({ group: g, fields: [field] });
      }
      return acc;
    },
    []
  );

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <Building2 className="w-3.5 h-3.5 text-primary" />
          </div>
          <h3 className="font-medium text-sm">{orgName ? `${orgName} Info` : "Custom Info"}</h3>
        </div>
        {editing ? (
          <div className="flex gap-1.5">
            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={handleCancel}>
              <X className="w-3 h-3" />
              Cancel
            </Button>
            <Button size="sm" className="h-7 gap-1 text-xs" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              Save
            </Button>
          </div>
        ) : (
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setEditing(true)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {grouped.map(({ group, fields: groupFields }) => (
          <div key={group || "__ungrouped"} className="space-y-3">
            {group && (
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border pb-1">
                {group}
              </p>
            )}
            {groupFields.map((field) => (
              <div key={field.id}>
                <p className="text-xs text-muted-foreground mb-1">
                  {field.field_name}
                  {field.is_required && <span className="text-destructive ml-0.5">*</span>}
                </p>
                {renderField(field)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default CustomFieldsCard;
