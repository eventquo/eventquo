import { useState, useEffect, useRef } from "react";
import { useCustomFields, useCustomFieldValues, isFieldVisible } from "@/hooks/useCustomFields";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Check } from "lucide-react";
import { toast } from "sonner";

const NONE_VALUE = "__none__";

interface CustomFieldsCardProps {
  entityType: "contact" | "vendor" | "event";
  entityId: string | undefined;
  entityClassification?: string;
}

const CustomFieldsCard = ({ entityType, entityId, entityClassification }: CustomFieldsCardProps) => {
  const { fields, loading: fieldsLoading } = useCustomFields(entityType);
  const { values, loading: valuesLoading, saveValue } = useCustomFieldValues(entityId, fields);

  if (fieldsLoading || valuesLoading) return null;

  const visibleFields = fields.filter((f) => isFieldVisible(f, entityClassification));
  if (visibleFields.length === 0) return null;

  const grouped = visibleFields.reduce<{ group: string; fields: typeof visibleFields }[]>(
    (acc, field) => {
      const g = field.field_group || "Other";
      const existing = acc.find((a) => a.group === g);
      if (existing) existing.fields.push(field);
      else acc.push({ group: g, fields: [field] });
      return acc;
    },
    []
  );

  return (
    <>
      {grouped.map(({ group, fields: groupFields }) => (
        <GroupCard
          key={group}
          groupName={group}
          fields={groupFields}
          values={values}
          saveValue={saveValue}
        />
      ))}
    </>
  );
};

interface GroupCardProps {
  groupName: string;
  fields: ReturnType<typeof useCustomFields>["fields"];
  values: Record<string, string>;
  saveValue: (fieldId: string, value: string) => Promise<void>;
}

const GroupCard = ({ groupName, fields, values, saveValue }: GroupCardProps) => {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const savedTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    setDraft({ ...values });
  }, [values]);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
      Object.values(savedTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const persist = async (fieldId: string, value: string) => {
    setSavingIds((prev) => new Set(prev).add(fieldId));
    try {
      await saveValue(fieldId, value);
      setSavedIds((prev) => new Set(prev).add(fieldId));
      if (savedTimersRef.current[fieldId]) clearTimeout(savedTimersRef.current[fieldId]);
      savedTimersRef.current[fieldId] = setTimeout(() => {
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(fieldId);
          return next;
        });
      }, 1500);
    } catch {
      toast.error("Failed to save");
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(fieldId);
        return next;
      });
    }
  };

  const updateField = (fieldId: string, value: string, immediate = false) => {
    setDraft((prev) => ({ ...prev, [fieldId]: value }));
    if (timersRef.current[fieldId]) clearTimeout(timersRef.current[fieldId]);
    if (immediate) {
      persist(fieldId, value);
    } else {
      timersRef.current[fieldId] = setTimeout(() => persist(fieldId, value), 600);
    }
  };

  const renderField = (field: typeof fields[0]) => {
    const val = draft[field.id] ?? "";

    switch (field.field_type) {
      case "textarea":
        return (
          <Textarea
            value={val}
            onChange={(e) => updateField(field.id, e.target.value)}
            onBlur={(e) => updateField(field.id, e.target.value, true)}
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
            onChange={(e) => updateField(field.id, e.target.value)}
            onBlur={(e) => updateField(field.id, e.target.value, true)}
            className="text-sm"
          />
        );
      case "date":
        return (
          <Input
            type="date"
            value={val}
            onChange={(e) => updateField(field.id, e.target.value, true)}
            className="text-sm"
          />
        );
      case "datetime":
        return (
          <Input
            type="datetime-local"
            value={val}
            onChange={(e) => updateField(field.id, e.target.value, true)}
            className="text-sm"
          />
        );
      case "select":
        return (
          <Select
            value={val || NONE_VALUE}
            onValueChange={(v) => updateField(field.id, v === NONE_VALUE ? "" : v, true)}
          >
            <SelectTrigger className="text-sm">
              <SelectValue placeholder="Select..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>None</SelectItem>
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
                    updateField(field.id, JSON.stringify(next), true);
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
            onChange={(e) => updateField(field.id, e.target.value)}
            onBlur={(e) => updateField(field.id, e.target.value, true)}
            className="text-sm"
          />
        );
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <h3 className="font-medium text-sm">{groupName}</h3>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {fields.map((field) => {
          const width = (field as any).field_width || "full";
          const colSpan =
            width === "quarter"
              ? "md:col-span-1"
              : width === "half"
              ? "md:col-span-2"
              : "md:col-span-4";
          return (
            <div key={field.id} className={`col-span-1 ${colSpan} min-w-0`}>
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs text-muted-foreground truncate">
                  {field.field_name}
                  {field.is_required && <span className="text-destructive ml-0.5">*</span>}
                </p>
                {savingIds.has(field.id) && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
                {!savingIds.has(field.id) && savedIds.has(field.id) && (
                  <Check className="w-3 h-3 text-accent" />
                )}
              </div>
              {renderField(field)}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default CustomFieldsCard;
