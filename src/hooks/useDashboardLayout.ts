import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface DashboardCardLayout {
  key: string;
  colSpan: number; // 1-4 (desktop)
  mobileColSpan?: number; // 1-2 (mobile, defaults to 2 = full width)
  order: number;
  visible: boolean;
  // For custom widgets
  widget?: {
    type: "saved_filter" | "manual";
    label: string;
    filterId?: string;       // for saved_filter type
    filterSection?: string;  // contacts, events, vendors
    table?: string;          // for manual type
    statusFilter?: string;   // for manual type
    icon?: string;
    colorTheme?: string;     // theme key for card styling
  };
}

const DEFAULT_LAYOUT: DashboardCardLayout[] = [
  { key: "stat_cards", colSpan: 4, order: 0, visible: true },
  { key: "usage_limits", colSpan: 4, order: 1, visible: true },
  { key: "monthly_earnings", colSpan: 4, order: 2, visible: true },
  { key: "tasks", colSpan: 4, order: 3, visible: true },
  { key: "contact_pipeline", colSpan: 1, order: 4, visible: true },
  { key: "upcoming_events", colSpan: 3, order: 5, visible: true },
  { key: "recent_contacts", colSpan: 4, order: 6, visible: true },
  { key: "email_activity", colSpan: 4, order: 7, visible: true },
  { key: "conversations", colSpan: 4, order: 8, visible: true },
  { key: "quick_links", colSpan: 4, order: 9, visible: true },
];

export function useDashboardLayout() {
  const { user } = useAuth();
  const [layout, setLayout] = useState<DashboardCardLayout[]>(DEFAULT_LAYOUT);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await (supabase.from("dashboard_layouts" as any) as any)
        .select("layout")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data?.layout && Array.isArray(data.layout)) {
        const saved = data.layout as DashboardCardLayout[];
        const savedKeys = new Set(saved.map((c: DashboardCardLayout) => c.key));
        const merged = [
          ...saved,
          ...DEFAULT_LAYOUT.filter(d => !savedKeys.has(d.key)).map((d, i) => ({ ...d, order: saved.length + i })),
        ];
        setLayout(merged);
      }
      setLoaded(true);
    })();
  }, [user]);

  const saveLayout = useCallback(async (newLayout: DashboardCardLayout[]) => {
    if (!user) return;
    setLayout(newLayout);
    setSaving(true);
    await (supabase.from("dashboard_layouts" as any) as any).upsert(
      { user_id: user.id, layout: newLayout, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
    setSaving(false);
  }, [user]);

  const moveCard = useCallback((fromIndex: number, toIndex: number) => {
    const sorted = [...layout].sort((a, b) => a.order - b.order);
    const [moved] = sorted.splice(fromIndex, 1);
    sorted.splice(toIndex, 0, moved);
    const reordered = sorted.map((c, i) => ({ ...c, order: i }));
    saveLayout(reordered);
  }, [layout, saveLayout]);

  const setColSpan = useCallback((key: string, colSpan: number) => {
    const updated = layout.map(c => c.key === key ? { ...c, colSpan } : c);
    saveLayout(updated);
  }, [layout, saveLayout]);

  const setMobileColSpan = useCallback((key: string, mobileColSpan: number) => {
    const updated = layout.map(c => c.key === key ? { ...c, mobileColSpan } : c);
    saveLayout(updated);
  }, [layout, saveLayout]);

  const toggleVisibility = useCallback((key: string) => {
    const updated = layout.map(c => c.key === key ? { ...c, visible: !c.visible } : c);
    saveLayout(updated);
  }, [layout, saveLayout]);

  const addCustomWidget = useCallback((widget: DashboardCardLayout["widget"]) => {
    const maxOrder = Math.max(...layout.map(c => c.order), -1);
    const newCard: DashboardCardLayout = {
      key: `custom_${Date.now()}`,
      colSpan: 1,
      order: maxOrder + 1,
      visible: true,
      widget,
    };
    saveLayout([...layout, newCard]);
  }, [layout, saveLayout]);

  const updateCustomWidget = useCallback((key: string, widget: DashboardCardLayout["widget"]) => {
    const updated = layout.map(c => c.key === key ? { ...c, widget } : c);
    saveLayout(updated);
  }, [layout, saveLayout]);

  const removeCard = useCallback((key: string) => {
    const updated = layout.filter(c => c.key !== key);
    saveLayout(updated);
  }, [layout, saveLayout]);

  const resetLayout = useCallback(() => {
    saveLayout(DEFAULT_LAYOUT);
  }, [saveLayout]);

  const sortedLayout = [...layout].sort((a, b) => a.order - b.order);

  return {
    layout: sortedLayout,
    loaded,
    saving,
    moveCard,
    setColSpan,
    setMobileColSpan,
    toggleVisibility,
    addCustomWidget,
    updateCustomWidget,
    removeCard,
    resetLayout,
    saveLayout,
  };
}
