import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY_PREFIX = "eq-crm-list-state-";
const SCROLL_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Cache the current auth user id synchronously so the storage key is stable
// across renders. Falls back to "anon" before auth resolves.
let cachedUserId: string | null = null;
try {
  // Best-effort sync read from supabase auth localStorage token
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) || "";
    if (k.startsWith("sb-") && k.endsWith("-auth-token")) {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed = JSON.parse(raw);
        cachedUserId = parsed?.user?.id || parsed?.currentSession?.user?.id || null;
        if (cachedUserId) break;
      }
    }
  }
} catch {}

supabase.auth.onAuthStateChange((_event, session) => {
  cachedUserId = session?.user?.id ?? null;
});

const getUserScope = () => cachedUserId || "anon";

/** Purge all CRM list state for the current/previous user. Call on sign-out. */
export const clearCrmListState = () => {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (k.startsWith(STORAGE_KEY_PREFIX)) toRemove.push(k);
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  } catch {}
};

interface PersistedState<F = Record<string, any>> {
  search: string;
  filters: F;
  sectionTab: string;
  collapsedGroups: string[];
  aiFilterIds: string[] | null;
  aiSummary: string;
  scrollY: number;
  lastDetailVisitAt: number;
}

const emptyState = <F,>(defaultSection: string, defaultFilters: F): PersistedState<F> => ({
  search: "",
  filters: defaultFilters,
  sectionTab: defaultSection,
  collapsedGroups: [],
  aiFilterIds: null,
  aiSummary: "",
  scrollY: 0,
  lastDetailVisitAt: 0,
});

export function useCrmListState<F extends Record<string, any> = Record<string, any>>(
  section: string,
  defaults: { sectionTab: string; filters: F }
) {
  const storageKey = `${STORAGE_KEY_PREFIX}${getUserScope()}-${section}`;

  const initial = (() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<PersistedState<F>>;
        return {
          ...emptyState(defaults.sectionTab, defaults.filters),
          ...parsed,
          filters: { ...defaults.filters, ...(parsed.filters || {}) },
        } as PersistedState<F>;
      }
    } catch {}
    return emptyState(defaults.sectionTab, defaults.filters);
  })();

  const [search, setSearch] = useState<string>(initial.search);
  const [filters, setFilters] = useState<F>(initial.filters);
  const [sectionTab, setSectionTab] = useState<string>(initial.sectionTab);
  const [collapsedGroups, setCollapsedGroupsState] = useState<Set<string>>(
    new Set(initial.collapsedGroups)
  );
  const [aiFilterIds, setAiFilterIds] = useState<string[] | null>(initial.aiFilterIds);
  const [aiSummary, setAiSummary] = useState<string>(initial.aiSummary);

  const scrollRestoredRef = useRef(false);
  const initialScrollYRef = useRef(initial.scrollY);
  const initialLastVisitRef = useRef(initial.lastDetailVisitAt);

  // Wrap collapsed groups setter so it accepts the same Set-based API
  const setCollapsedGroups = useCallback(
    (next: Set<string> | ((prev: Set<string>) => Set<string>)) => {
      setCollapsedGroupsState(prev =>
        typeof next === "function" ? (next as any)(prev) : next
      );
    },
    []
  );

  // Persist on every change (skip scroll/lastDetailVisitAt — those are written explicitly)
  useEffect(() => {
    try {
      const existing = (() => {
        try {
          return JSON.parse(localStorage.getItem(storageKey) || "{}");
        } catch {
          return {};
        }
      })();
      const next: PersistedState<F> = {
        ...emptyState(defaults.sectionTab, defaults.filters),
        ...existing,
        search,
        filters,
        sectionTab,
        collapsedGroups: Array.from(collapsedGroups),
        aiFilterIds,
        aiSummary,
      };
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }, [storageKey, search, filters, sectionTab, collapsedGroups, aiFilterIds, aiSummary, defaults.sectionTab, defaults.filters]);

  /** Call this on the link/click that navigates to a detail page. */
  const markEnteringDetail = useCallback(() => {
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey) || "{}");
      const next = {
        ...existing,
        scrollY: window.scrollY,
        lastDetailVisitAt: Date.now(),
      };
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }, [storageKey]);

  /** Restore scroll position only if the user just came back from a detail page. */
  const restoreScrollIfReturning = useCallback(() => {
    if (scrollRestoredRef.current) return;
    scrollRestoredRef.current = true;
    const y = initialScrollYRef.current;
    const ts = initialLastVisitRef.current;
    if (!y || !ts || Date.now() - ts > SCROLL_TTL_MS) return;
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      // Clear only the scroll bits so a fresh visit doesn't jump
      try {
        const existing = JSON.parse(localStorage.getItem(storageKey) || "{}");
        localStorage.setItem(
          storageKey,
          JSON.stringify({ ...existing, scrollY: 0, lastDetailVisitAt: 0 })
        );
      } catch {}
    });
  }, [storageKey]);

  return {
    search,
    setSearch,
    filters,
    setFilters,
    sectionTab,
    setSectionTab,
    collapsedGroups,
    setCollapsedGroups,
    aiFilterIds,
    setAiFilterIds,
    aiSummary,
    setAiSummary,
    markEnteringDetail,
    restoreScrollIfReturning,
  };
}
