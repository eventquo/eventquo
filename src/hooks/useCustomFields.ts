import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

export interface VisibilityRule {
  mode: "always" | "type_match";
  types?: string[];
}

export interface CustomField {
  id: string;
  org_id: string;
  entity_type: string;
  field_name: string;
  field_type: string;
  field_options: string[];
  is_required: boolean;
  sort_order: number;
  visibility_rule: VisibilityRule;
  field_group: string | null;
  field_width: "full" | "half" | "quarter";
}

export const isFieldVisible = (field: CustomField, entityClassification?: string): boolean => {
  const rule = field.visibility_rule;
  if (!rule || rule.mode === "always") return true;
  if (rule.mode === "type_match" && rule.types && entityClassification) {
    return rule.types.includes(entityClassification);
  }
  return rule.mode === "type_match" && (!rule.types || rule.types.length === 0);
}

export interface CustomFieldValue {
  id: string;
  custom_field_id: string;
  entity_id: string;
  value: string | null;
}

export const useCustomFields = (entityType: "contact" | "vendor" | "event") => {
  const { orgId } = useOrgId();
  const [fields, setFields] = useState<CustomField[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFields = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("custom_fields") as any)
      .select("*")
      .eq("org_id", orgId)
      .eq("entity_type", entityType)
      .order("sort_order");
    setFields(
      (data || []).map((f: any) => ({
        ...f,
        field_options: Array.isArray(f.field_options) ? f.field_options : [],
        visibility_rule: f.visibility_rule && typeof f.visibility_rule === "object" ? f.visibility_rule : { mode: "always" },
        field_width: f.field_width || "full",
      }))
    );
    setLoading(false);
  }, [orgId, entityType]);

  useEffect(() => {
    fetchFields();
  }, [fetchFields]);

  return { fields, loading, refetch: fetchFields };
};

export const useCustomFieldValues = (entityId: string | undefined, fields: CustomField[]) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const fetchValues = useCallback(async () => {
    if (!entityId || fields.length === 0) {
      setLoading(false);
      return;
    }
    const fieldIds = fields.map((f) => f.id);
    const { data } = await (supabase.from("custom_field_values") as any)
      .select("custom_field_id, value")
      .eq("entity_id", entityId)
      .in("custom_field_id", fieldIds);

    const map: Record<string, string> = {};
    for (const row of data || []) {
      map[row.custom_field_id] = row.value ?? "";
    }
    setValues(map);
    setLoading(false);
  }, [entityId, fields]);

  useEffect(() => {
    fetchValues();
  }, [fetchValues]);

  const saveValue = async (fieldId: string, value: string) => {
    if (!entityId) return;
    await (supabase.from("custom_field_values") as any).upsert(
      { custom_field_id: fieldId, entity_id: entityId, value },
      { onConflict: "custom_field_id,entity_id" }
    );
    setValues((prev) => ({ ...prev, [fieldId]: value }));
  };

  return { values, loading, saveValue, refetch: fetchValues };
};
