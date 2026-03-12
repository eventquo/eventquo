import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface CrmSectionLayout {
  key: string;
  visible: boolean;
  order: number;
}

const STORAGE_KEY_PREFIX = "eq-crm-layout-";

export function useCrmSectionLayout(page: string, defaultSections: string[]) {
  const { user } = useAuth();
  const [sections, setSections] = useState<CrmSectionLayout[]>(
    defaultSections.map((key, i) => ({ key, visible: true, order: i }))
  );
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Load from localStorage for instant access, then try DB
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY_PREFIX}${page}`);
      if (stored) {
        const parsed = JSON.parse(stored) as CrmSectionLayout[];
        // Merge with defaults to pick up new sections
        const savedKeys = new Set(parsed.map(s => s.key));
        const merged = [
          ...parsed,
          ...defaultSections.filter(k => !savedKeys.has(k)).map((k, i) => ({ key: k, visible: true, order: parsed.length + i })),
        ];
        setSections(merged);
      }
    } catch {}
    setLoaded(true);
  }, [page]);

  const save = useCallback((newSections: CrmSectionLayout[]) => {
    setSections(newSections);
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${page}`, JSON.stringify(newSections));
    } catch {}
  }, [page]);

  const visibleSections = sections
    .filter(s => s.visible)
    .sort((a, b) => a.order - b.order)
    .map(s => s.key);

  const allSectionKeys = sections.sort((a, b) => a.order - b.order).map(s => s.key);

  const setVisibleSections = useCallback((keys: string[]) => {
    const keySet = new Set(keys);
    const updated = sections.map(s => ({ ...s, visible: keySet.has(s.key) }));
    save(updated);
  }, [sections, save]);

  const setSectionOrder = useCallback((keys: string[]) => {
    const updated = sections.map(s => ({ ...s, order: keys.indexOf(s.key) }));
    save(updated);
  }, [sections, save]);

  return {
    visibleSections,
    allSectionKeys,
    sections,
    loaded,
    setVisibleSections,
    setSectionOrder,
  };
}
