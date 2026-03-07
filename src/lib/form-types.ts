// ─── Form Builder Data Model ───

export type FieldType = "text" | "email" | "tel" | "textarea" | "number" | "date" | "select" | "heading" | "paragraph" | "divider";

export interface VisibilityCondition {
  fieldId: string;
  operator: "equals" | "not_equals" | "is_empty" | "is_not_empty" | "contains";
  value?: string;
}

export interface VisibilityRule {
  logic: "and" | "or";
  action: "show" | "hide";
  conditions: VisibilityCondition[];
}

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder: string;
  options?: string[]; // for select
  visibility?: VisibilityRule;
}

export interface FormRow {
  id: string;
  columns: number; // 1, 2, or 3
  fields: FormField[];
}

export interface FormSettings {
  progressBar: boolean;
  progressType: "fields" | "pages"; // completion-based or step-based
}

export interface FormSchema {
  version: 2;
  settings: FormSettings;
  rows: FormRow[];
}

// ─── Legacy support ───

export interface LegacyField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  placeholder: string;
  options?: string[];
}

/** Detect if fields is legacy (flat array) or new schema */
export function isLegacySchema(fields: any): fields is LegacyField[] {
  return Array.isArray(fields);
}

/** Convert legacy flat array to new row-based schema */
export function migrateToV2(fields: LegacyField[]): FormSchema {
  return {
    version: 2,
    settings: { progressBar: false, progressType: "fields" },
    rows: fields.map((f) => ({
      id: crypto.randomUUID(),
      columns: 1,
      fields: [{
        ...f,
        type: f.type as FieldType,
      }],
    })),
  };
}

/** Get all input fields (excluding static) from schema for data collection */
export function getInputFields(schema: FormSchema): FormField[] {
  return schema.rows.flatMap((r) => r.fields.filter((f) => !isStaticField(f.type)));
}

/** Get a flat list of ALL fields across all rows */
export function getAllFields(schema: FormSchema): FormField[] {
  return schema.rows.flatMap((r) => r.fields);
}

export function isStaticField(type: FieldType): boolean {
  return type === "heading" || type === "paragraph" || type === "divider";
}

/** Evaluate visibility rules */
export function isFieldVisible(field: FormField, values: Record<string, string>, allFields: FormField[]): boolean {
  if (!field.visibility || !field.visibility.conditions.length) return true;

  const { action, logic, conditions } = field.visibility;

  const results = conditions.map((c) => {
    const val = values[c.fieldId] || "";
    switch (c.operator) {
      case "equals": return val === (c.value || "");
      case "not_equals": return val !== (c.value || "");
      case "is_empty": return val.trim() === "";
      case "is_not_empty": return val.trim() !== "";
      case "contains": return val.toLowerCase().includes((c.value || "").toLowerCase());
      default: return true;
    }
  });

  const match = logic === "and" ? results.every(Boolean) : results.some(Boolean);
  return action === "show" ? match : !match;
}

export function createField(type: FieldType = "text"): FormField {
  const isStatic = isStaticField(type);
  return {
    id: crypto.randomUUID(),
    label: isStatic
      ? type === "heading" ? "Section Heading"
        : type === "paragraph" ? "Add descriptive text here…"
        : ""
      : "New Field",
    type,
    required: false,
    placeholder: "",
  };
}

export function createRow(columns: number = 1): FormRow {
  return {
    id: crypto.randomUUID(),
    columns,
    fields: [createField("text")],
  };
}

export const FIELD_TYPES: { value: FieldType; label: string; group: "input" | "static" }[] = [
  { value: "text", label: "Text", group: "input" },
  { value: "email", label: "Email", group: "input" },
  { value: "tel", label: "Phone", group: "input" },
  { value: "textarea", label: "Text Area", group: "input" },
  { value: "number", label: "Number", group: "input" },
  { value: "date", label: "Date", group: "input" },
  { value: "select", label: "Dropdown", group: "input" },
  { value: "heading", label: "Heading", group: "static" },
  { value: "paragraph", label: "Paragraph", group: "static" },
  { value: "divider", label: "Divider", group: "static" },
];
