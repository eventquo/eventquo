import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import type { FilterFieldConfig } from "@/components/admin/FilterSidebar";

interface CustomField {
  id: string;
  field_name: string;
  field_type: string;
  field_options: string[];
}

/**
 * Hook for custom field filtering in list pages.
 * Returns extra filter field configs and a function to test entities against active filters.
 */
export const useCustomFieldFilters = (entityType: "contact" | "vendor" | "event") => {
  const { orgId } = useOrgId();
  const [fields, setFields] = useState<CustomField[]>([]);
  // entity_id -> field_id -> value
  const [valuesMap, setValuesMap] = useState<Record<string, Record<string, string>>>({});

  const fetchFields = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("custom_fields") as any)
      .select("id, field_name, field_type, field_options")
      .eq("org_id", orgId)
      .eq("entity_type", entityType)
      .order("sort_order");
    setFields(
      (data || []).map((f: any) => ({
        ...f,
        field_options: Array.isArray(f.field_options) ? f.field_options : [],
      }))
    );
  }, [orgId, entityType]);

  const fetchValues = useCallback(async () => {
    if (!orgId || fields.length === 0) return;
    const fieldIds = fields.map((f) => f.id);
    const { data } = await (supabase.from("custom_field_values") as any)
      .select("custom_field_id, entity_id, value")
      .in("custom_field_id", fieldIds);

    const map: Record<string, Record<string, string>> = {};
    for (const row of data || []) {
      if (!map[row.entity_id]) map[row.entity_id] = {};
      map[row.entity_id][row.custom_field_id] = row.value ?? "";
    }
    setValuesMap(map);
  }, [orgId, fields]);

  useEffect(() => { fetchFields(); }, [fetchFields]);
  useEffect(() => { fetchValues(); }, [fetchValues]);

  /** Extra filter field configs to append to the filter sidebar */
  const filterFields: FilterFieldConfig[] = useMemo(() => {
    return fields.map((f) => {
      const key = `cf_${f.id}`;
      if (f.field_type === "select" || f.field_type === "multiselect") {
        return {
          key,
          label: f.field_name,
          type: (f.field_type === "multiselect" ? "searchable-multi-select" : "select") as any,
          options: f.field_options.map((o) => ({ value: o, label: o })),
        };
      }
      if (f.field_type === "number" || f.field_type === "currency") {
        return { key, label: f.field_name, type: "text" as any, placeholder: `Filter by ${f.field_name}…` };
      }
      if (f.field_type === "date" || f.field_type === "datetime") {
        return { key, label: f.field_name, type: "date-range" as any };
      }
      return { key, label: f.field_name, type: "text" as any, placeholder: `Filter by ${f.field_name}…` };
    });
  }, [fields]);

  /** Returns true if the entity passes all custom field filters */
  const matchesCustomFilters = useCallback(
    (entityId: string, filters: Record<string, any>): boolean => {
      for (const field of fields) {
        const filterKey = `cf_${field.id}`;
        const filterVal = filters[filterKey];
        if (!filterVal || (Array.isArray(filterVal) && filterVal.length === 0)) continue;

        const entityVal = valuesMap[entityId]?.[field.id] ?? "";

        if (field.field_type === "select") {
          if (entityVal !== filterVal) return false;
        } else if (field.field_type === "multiselect") {
          // filterVal is array of selected options; entity must have at least one
          const parsed: string[] = (() => { try { return JSON.parse(entityVal || "[]"); } catch { return []; } })();
          if (!(filterVal as string[]).some((v: string) => parsed.includes(v))) return false;
        } else if (field.field_type === "date" || field.field_type === "datetime") {
          if (filterVal?.from && entityVal < filterVal.from) return false;
          if (filterVal?.to && entityVal > filterVal.to + "T23:59:59") return false;
        } else {
          // text, textarea, number, currency — substring match
          if (typeof filterVal === "string" && filterVal && !entityVal.toLowerCase().includes(filterVal.toLowerCase())) return false;
        }
      }
      return true;
    },
    [fields, valuesMap]
  );

  return { filterFields, matchesCustomFilters, refetch: fetchValues };
};
