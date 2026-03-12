import { useState, useCallback, useEffect } from "react";
import type { SortConfig, ColumnWidths } from "@/components/admin/TableViewSettings";

const STORAGE_KEY_PREFIX = "eq-crm-view-";

interface CrmViewSettings {
  visibleColumns: string[];
  groupBy: string | null;
  sort: SortConfig | null;
  columnWidths: ColumnWidths;
}

export function useCrmViewSettings(section: string, defaultVisibleColumns: string[]) {
  const storageKey = `${STORAGE_KEY_PREFIX}${section}`;

  const [settings, setSettings] = useState<CrmViewSettings>(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<CrmViewSettings>;
        return {
          visibleColumns: parsed.visibleColumns?.length ? parsed.visibleColumns : defaultVisibleColumns,
          groupBy: parsed.groupBy ?? null,
          sort: parsed.sort ?? null,
          columnWidths: parsed.columnWidths ?? {},
        };
      }
    } catch {}
    return {
      visibleColumns: defaultVisibleColumns,
      groupBy: null,
      sort: null,
      columnWidths: {},
    };
  });

  // Persist whenever settings change
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {}
  }, [settings, storageKey]);

  const setVisibleColumns = useCallback((cols: string[]) => {
    setSettings(prev => ({ ...prev, visibleColumns: cols }));
  }, []);

  const setGroupBy = useCallback((groupBy: string | null) => {
    setSettings(prev => ({ ...prev, groupBy }));
  }, []);

  const setSort = useCallback((sort: SortConfig | null) => {
    setSettings(prev => ({ ...prev, sort }));
  }, []);

  const setColumnWidths = useCallback((widths: ColumnWidths | ((prev: ColumnWidths) => ColumnWidths)) => {
    setSettings(prev => ({
      ...prev,
      columnWidths: typeof widths === "function" ? widths(prev.columnWidths) : widths,
    }));
  }, []);

  return {
    visibleColumns: settings.visibleColumns,
    groupBy: settings.groupBy,
    sort: settings.sort,
    columnWidths: settings.columnWidths,
    setVisibleColumns,
    setGroupBy,
    setSort,
    setColumnWidths,
  };
}
