// ─── Form Builder Data Model ───

export type FieldType = "text" | "email" | "tel" | "textarea" | "number" | "date" | "select" | "repeater" | "heading" | "paragraph" | "divider";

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

export interface ContactMapping {
  type: "standard" | "custom";
  key: string; // column name for standard, custom_field_id for custom
}

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  placeholder: string;
  options?: string[]; // for select
  max_items?: number; // for repeater (default 5)
  visibility?: VisibilityRule;
  contact_mapping?: ContactMapping;
  required_respondents?: RequiredRespondents; // per-field: "one" (default) or "all"
}

export const STANDARD_CONTACT_FIELDS: { key: string; label: string; type: FieldType; placeholder: string }[] = [
  { key: "first_name", label: "First Name", type: "text", placeholder: "First name" },
  { key: "last_name", label: "Last Name", type: "text", placeholder: "Last name" },
  { key: "email", label: "Email", type: "email", placeholder: "Email address" },
  { key: "phone", label: "Phone", type: "tel", placeholder: "Phone number" },
  { key: "company_name", label: "Company Name", type: "text", placeholder: "Company name" },
  { key: "source", label: "Source", type: "text", placeholder: "How did you hear about us?" },
  { key: "location", label: "Location", type: "text", placeholder: "City, state" },
  { key: "notes", label: "Notes / Message", type: "textarea", placeholder: "Tell us more…" },
  { key: "website", label: "Website", type: "text", placeholder: "https://…" },
  { key: "instagram", label: "Instagram", type: "text", placeholder: "@handle" },
  { key: "facebook", label: "Facebook", type: "text", placeholder: "Facebook URL" },
  { key: "linkedin", label: "LinkedIn", type: "text", placeholder: "LinkedIn URL" },
  { key: "tiktok", label: "TikTok", type: "text", placeholder: "@handle" },
  { key: "x_handle", label: "X (Twitter)", type: "text", placeholder: "@handle" },
];

export interface FormRow {
  id: string;
  columns: number; // 1, 2, or 3
  fields: FormField[];
}

export interface FormStep {
  id: string;
  title: string;
  rows: FormRow[];
}

export type RequiredRespondents = "one" | "all";

export interface FormSettings {
  progressBar: boolean;
  progressType: "fields" | "pages"; // completion-based or step-based
  requiredRespondents: RequiredRespondents;
}

export interface FormSchema {
  version: 2;
  settings: FormSettings;
  rows: FormRow[];
  steps?: FormStep[];
}

/** Check if schema uses steps */
export function hasSteps(schema: FormSchema): boolean {
  return !!schema.steps && schema.steps.length > 0;
}

/** Get steps - returns single-step wrapper around rows if no steps defined */
export function getSteps(schema: FormSchema): FormStep[] {
  if (schema.steps && schema.steps.length > 0) return schema.steps;
  return [{ id: "default", title: "", rows: schema.rows }];
}

/** Get all rows from all steps */
export function getAllRows(schema: FormSchema): FormRow[] {
  if (schema.steps && schema.steps.length > 0) {
    return schema.steps.flatMap((s) => s.rows);
  }
  return schema.rows;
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
    settings: { progressBar: false, progressType: "fields", requiredRespondents: "one" },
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
  return getAllRows(schema).flatMap((r) => r.fields.filter((f) => !isStaticField(f.type)));
}

/** Get a flat list of ALL fields across all rows */
export function getAllFields(schema: FormSchema): FormField[] {
  return getAllRows(schema).flatMap((r) => r.fields);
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
    fields: [],
  };
}

export function createStep(title: string = "New Step"): FormStep {
  return {
    id: crypto.randomUUID(),
    title,
    rows: [createRow(1)],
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
  { value: "repeater", label: "Repeater", group: "input" },
  { value: "heading", label: "Heading", group: "static" },
  { value: "paragraph", label: "Paragraph", group: "static" },
  { value: "divider", label: "Divider", group: "static" },
];
