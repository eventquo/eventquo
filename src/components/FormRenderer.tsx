import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  FormSchema, FormRow, FormField,
  isLegacySchema, migrateToV2, getInputFields, getAllFields,
  isStaticField, isFieldVisible,
} from "@/lib/form-types";

interface FormRendererProps {
  /** Raw fields from DB (legacy array or v2 schema) */
  rawFields: any;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  brandColor?: string;
  readOnly?: boolean;
}

/** Parse raw fields into a normalized v2 schema */
export function parseSchema(rawFields: any): FormSchema {
  if (!rawFields) return migrateToV2([]);
  if (isLegacySchema(rawFields)) return migrateToV2(rawFields);
  if (rawFields.version === 2) return rawFields as FormSchema;
  return migrateToV2([]);
}

/** Get flat list of input fields from raw fields (for data keys / submission display) */
export function getFieldsFromRaw(rawFields: any): FormField[] {
  return getInputFields(parseSchema(rawFields));
}

const FormRenderer = ({ rawFields, values, onChange, brandColor, readOnly = false }: FormRendererProps) => {
  const schema = parseSchema(rawFields);
  const allFields = getAllFields(schema);
  const inputFields = getInputFields(schema);
  const filledCount = inputFields.filter((f) => (values[f.id] || "").trim() !== "").length;
  const progress = inputFields.length > 0 ? (filledCount / inputFields.length) * 100 : 0;

  const setValue = (fieldId: string, val: string) => {
    onChange({ ...values, [fieldId]: val });
  };

  return (
    <div className="space-y-4">
      {/* Progress bar */}
      {schema.settings.progressBar && schema.settings.progressType === "fields" && !readOnly && (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>{filledCount} of {inputFields.length} fields</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progress}%`, backgroundColor: brandColor || "hsl(var(--accent))" }}
            />
          </div>
        </div>
      )}

      {schema.rows.map((row) => {
        const visibleFields = row.fields.filter((f) => isFieldVisible(f, values, allFields));
        if (visibleFields.length === 0) return null;

        return (
          <div
            key={row.id}
            style={row.columns > 1 ? { display: "grid", gridTemplateColumns: `repeat(${row.columns}, 1fr)`, gap: 12 } : undefined}
          >
            {visibleFields.map((field) => (
              <RenderField
                key={field.id}
                field={field}
                value={values[field.id] || ""}
                onChange={(v) => setValue(field.id, v)}
                readOnly={readOnly}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};

const RenderField = ({ field, value, onChange, readOnly }: { field: FormField; value: string; onChange: (v: string) => void; readOnly: boolean }) => {
  if (field.type === "heading") return <h3 className="text-lg font-serif font-semibold text-foreground pt-2">{field.label}</h3>;
  if (field.type === "paragraph") return <p className="text-sm text-muted-foreground">{field.label}</p>;
  if (field.type === "divider") return <hr className="border-border" />;

  if (readOnly) {
    return (
      <div className="border border-border rounded-sm p-3">
        <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">{field.label}</p>
        <p className="text-sm text-foreground whitespace-pre-wrap">{value || <span className="text-muted-foreground italic">—</span>}</p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={field.id}>
        {field.label}{field.required && <span className="text-destructive"> *</span>}
      </Label>
      {field.type === "textarea" ? (
        <Textarea id={field.id} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : field.type === "select" ? (
        <select id={field.id} className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground" required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {(field.options || []).filter(Boolean).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      ) : (
        <Input id={field.id} type={field.type || "text"} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
};

export default FormRenderer;
