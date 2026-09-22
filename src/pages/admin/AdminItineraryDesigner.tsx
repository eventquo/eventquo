import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Send, Check as CheckIcon } from "lucide-react";
import {
  ArrowLeft, Save, Trash2, Image as ImageIcon, Type, List, Users, MapPin, FileText,
  Hash, Sun, Building2, Square, Circle, Minus, Layers, Heading, Calendar, Move, Lock, Unlock,
  AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline as UnderlineIcon,
  CopyPlus, ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine, GripVertical,
} from "lucide-react";
import { toast } from "sonner";

// ---------- Types ----------
type FlowType =
  | "itinerary_list" | "contacts_vendors" | "contacts_party"
  | "floor_planner" | "planner_details" | "internal_notes"
  | "budget_summary" | "budget_line_items" | "budget_categories" | "budget_payments";

type StaticType =
  | "header" | "logo" | "event_title" | "event_date" | "sunset_time"
  | "page_numbers" | "rich_text" | "image"
  | "rect" | "circle" | "line";

type ElementType = FlowType | StaticType;

interface CanvasElement {
  id: string;
  type: ElementType;
  // position in points; for static elements, drawn in the template area.
  // for flow regions, x/y/w act as anchored region that becomes the column for flowing content.
  x: number; y: number; w: number; h: number;
  z: number;
  // Repeats on every page (for static decor/header/logo)
  repeat?: boolean;
  props: Record<string, any>;
}

interface DesignCanvas {
  version: 2;
  template: {
    pageSize: "letter" | "a4";
    margins: { top: number; right: number; bottom: number; left: number };
    elements: CanvasElement[];
  };
  // ordered list of flow region ids — defines reading order for variable-length content
  flowOrder: string[];
  settings: {
    timeFormat: "12h" | "24h";
    showInternalNotes?: boolean;
    showLockedItems?: boolean;
    showHeaders?: boolean;
  };
}

const PAGE_SIZES: Record<string, { w: number; h: number }> = {
  letter: { w: 612, h: 792 },
  a4: { w: 595, h: 842 },
};

const FLOW_TYPES: FlowType[] = [
  "itinerary_list", "contacts_vendors", "contacts_party",
  "floor_planner", "planner_details", "internal_notes",
  "budget_summary", "budget_line_items", "budget_categories", "budget_payments",
];
const isFlow = (t: ElementType): t is FlowType => (FLOW_TYPES as string[]).includes(t);

const TEXT_DEFAULTS = {
  fontFamily: "Inter, sans-serif",
  fontWeight: "400",
  fontStyle: "normal",
  textDecoration: "none",
  letterSpacing: 0,
  lineHeight: 1.4,
  textTransform: "none",
  color: "#1a1a1a",
};

const BOX_DEFAULTS = {
  paddingTop: 0, paddingRight: 0, paddingBottom: 0, paddingLeft: 0,
  bgColor: "transparent",
  borderColor: "transparent",
  borderWidth: 0,
  borderRadius: 0,
  shadow: "none", // "none" | "sm" | "md" | "lg"
  rotation: 0,
  opacity: 1,
};

type DesignerKind = "itinerary" | "budget";

const PALETTE: { type: ElementType; label: string; icon: any; group: "static" | "flow" | "shape"; kind?: DesignerKind | "both"; defaults?: Record<string, any>; size?: { w: number; h: number } }[] = [
  // Static text/branding
  { type: "header", label: "Header", icon: Heading, group: "static", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, title: "Itinerary", showLine: true, fontSize: 24, fontWeight: "300", letterSpacing: 1, align: "center" }, size: { w: 480, h: 50 } },
  { type: "logo", label: "Logo", icon: ImageIcon, group: "static", kind: "both", defaults: { ...BOX_DEFAULTS, align: "center" }, size: { w: 120, h: 60 } },
  { type: "event_title", label: "Event Title", icon: Type, group: "static", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 28, fontWeight: "600", align: "center" }, size: { w: 480, h: 40 } },
  { type: "event_date", label: "Event Date", icon: Calendar, group: "static", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, format: "long", fontSize: 12, align: "center" }, size: { w: 480, h: 24 } },
  { type: "sunset_time", label: "Sunset Time", icon: Sun, group: "static", kind: "itinerary", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, showIcon: true, fontSize: 11 }, size: { w: 200, h: 22 } },
  { type: "page_numbers", label: "Page Numbers", icon: Hash, group: "static", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, format: "Page {n} of {total}", fontSize: 9, color: "#888888", align: "center" }, size: { w: 200, h: 18 } },
  { type: "rich_text", label: "Text Box", icon: FileText, group: "static", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, html: "Add notes…", fontSize: 11, align: "left", paddingTop: 4, paddingRight: 4, paddingBottom: 4, paddingLeft: 4 }, size: { w: 240, h: 80 } },
  { type: "image", label: "Image", icon: ImageIcon, group: "static", kind: "both", defaults: { ...BOX_DEFAULTS, src: "", borderRadius: 0, opacity: 1, fit: "cover" }, size: { w: 160, h: 120 } },

  // Shapes
  { type: "rect", label: "Rectangle", icon: Square, group: "shape", kind: "both", defaults: { fill: "#f0eee9", stroke: "transparent", strokeWidth: 0, borderRadius: 4, opacity: 1, rotation: 0, shadow: "none" }, size: { w: 200, h: 120 } },
  { type: "circle", label: "Circle", icon: Circle, group: "shape", kind: "both", defaults: { fill: "#e2dad4", stroke: "transparent", strokeWidth: 0, opacity: 1, rotation: 0, shadow: "none" }, size: { w: 120, h: 120 } },
  { type: "line", label: "Line", icon: Minus, group: "shape", kind: "both", defaults: { stroke: "#131919", strokeWidth: 1, opacity: 1, rotation: 0 }, size: { w: 200, h: 2 } },

  // Flow regions — Itinerary
  { type: "itinerary_list", label: "Itinerary List", icon: List, group: "flow", kind: "itinerary", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 11, layoutStyle: "list", showEnd: true, showDetails: true, showAttachments: false, showInternalNotes: false, showTags: true, accentColor: "#131919", rowGap: 6, dividerStyle: "dashed", timeColumnWidth: 70, headerColor: "#666666", headerSize: 9, cardBg: "#f7f5f2", cardRadius: 10, timelineDotColor: "#131919", timelineLineColor: "#e2dad4", tableHeaderBg: "#131919", tableHeaderColor: "#ffffff", tableStripe: true, tableStripeColor: "#f7f5f2" }, size: { w: 480, h: 320 } },
  { type: "contacts_vendors", label: "Company Contacts", icon: Building2, group: "flow", kind: "itinerary", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, columns: 2, rowGap: 6, fields: { name: true, contact: true, email: true, phone: true, social: false, address: false } }, size: { w: 480, h: 160 } },
  { type: "contacts_party", label: "Wedding Party", icon: Users, group: "flow", kind: "itinerary", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, columns: 2, rowGap: 6, fields: { name: true, role: true, email: false, phone: true } }, size: { w: 480, h: 140 } },
  { type: "floor_planner", label: "Floor Planner", icon: MapPin, group: "flow", kind: "itinerary", defaults: { ...BOX_DEFAULTS, borderColor: "#e0e0e0", borderWidth: 1 }, size: { w: 480, h: 320 } },
  { type: "planner_details", label: "Planner Details", icon: Users, group: "flow", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 11, showLogo: true, showContact: true }, size: { w: 480, h: 100 } },
  { type: "internal_notes", label: "Internal Notes", icon: FileText, group: "flow", kind: "both", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, audienceOnly: "admin" }, size: { w: 480, h: 100 } },

  // Flow regions — Budget Report
  { type: "budget_summary", label: "Budget Summary", icon: Hash, group: "flow", kind: "budget", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 11, layoutStyle: "tiles", showBudget: true, showSpent: true, showRemaining: true, showPercent: true, accentColor: "#131919", tileBg: "#f7f5f2", tileRadius: 10 }, size: { w: 480, h: 110 } },
  { type: "budget_line_items", label: "Line Items", icon: List, group: "flow", kind: "budget", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, layoutStyle: "table", showCategory: true, showVendor: true, showContract: true, showPaid: true, showBalance: true, showDueDate: true, accentColor: "#131919", tableHeaderBg: "#131919", tableHeaderColor: "#ffffff", tableStripe: true, tableStripeColor: "#f7f5f2", cardBg: "#f7f5f2", cardRadius: 8, rowGap: 6, dividerStyle: "solid" }, size: { w: 480, h: 280 } },
  { type: "budget_categories", label: "Category Breakdown", icon: Square, group: "flow", kind: "budget", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, layoutStyle: "bars", accentColor: "#131919", barColor: "#131919", barTrack: "#e2dad4", showAmounts: true, showPercent: true }, size: { w: 480, h: 200 } },
  { type: "budget_payments", label: "Payment Schedule", icon: Calendar, group: "flow", kind: "budget", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, layoutStyle: "list", showOverdue: true, showUpcoming: true, accentColor: "#131919", overdueColor: "#dc2626", paidColor: "#16a34a" }, size: { w: 480, h: 180 } },
];

const uid = () => `e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyCanvas = (): DesignCanvas => ({
  version: 2,
  template: {
    pageSize: "letter",
    margins: { top: 48, right: 48, bottom: 48, left: 48 },
    elements: [],
  },
  flowOrder: [],
  settings: { timeFormat: "12h", showInternalNotes: false, showLockedItems: false, showHeaders: true },
});

// Migrate v1 (page-stack) → v2 (free-form). Best-effort.
function migrateCanvas(raw: any): DesignCanvas {
  if (!raw) return emptyCanvas();
  if (raw.version === 2 && raw.template) return raw as DesignCanvas;
  // v1 had pages[].blocks[] in stacked order. Lay them out vertically inside margins.
  const settings = raw.settings ?? {};
  const pageSize = (settings.pageSize === "a4" ? "a4" : "letter") as "letter" | "a4";
  const out = emptyCanvas();
  out.template.pageSize = pageSize;
  out.settings.timeFormat = settings.timeFormat ?? "12h";
  out.settings.showInternalNotes = settings.showInternalNotes;
  out.settings.showLockedItems = settings.showLockedItems;
  out.settings.showHeaders = settings.showHeaders;
  const { w, h } = PAGE_SIZES[pageSize];
  const M = out.template.margins;
  const colW = w - M.left - M.right;
  let y = M.top;
  const blocks = (raw.pages ?? []).flatMap((p: any) => p.blocks ?? []);
  let z = 1;
  for (const b of blocks) {
    const def = PALETTE.find(p => p.type === b.type);
    const eh = def?.size?.h ?? 80;
    if (y + eh > h - M.bottom) y = M.top;
    const el: CanvasElement = {
      id: b.id ?? uid(), type: b.type, x: M.left, y, w: colW, h: eh, z: z++,
      props: { ...(def?.defaults ?? {}), ...(b.props ?? {}) },
      repeat: b.type === "header" || b.type === "logo" || b.type === "page_numbers",
    };
    out.template.elements.push(el);
    if (isFlow(el.type as ElementType)) out.flowOrder.push(el.id);
    y += eh + 8;
  }
  return out;
}

// ---------- Component ----------
export default function AdminItineraryDesigner() {
  const { designId } = useParams<{ designId: string }>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { orgId } = useOrgId();

  const designerKind: DesignerKind = location.pathname.startsWith("/admin/budget-designs") ? "budget" : "itinerary";
  const tableName = designerKind === "budget" ? "budget_report_designs" : "itinerary_designs";
  const baseRoute = designerKind === "budget" ? "/admin/budget-designs" : "/admin/itinerary-designs";
  const settingsTab = designerKind === "budget" ? "budget-designs" : "itinerary-designs";
  const kindLabel = designerKind === "budget" ? "Budget Report" : "Itinerary";

  const [name, setName] = useState("Untitled Design");
  const [isDefault, setIsDefault] = useState(false);
  const [canvas, setCanvas] = useState<DesignCanvas>(emptyCanvas());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [publishedTargets, setPublishedTargets] = useState<Set<string>>(new Set());

  const ITINERARY_TARGETS = [
    { id: "itinerary_admin", label: "Admin Itinerary" },
    { id: "itinerary_client", label: "Client Itinerary" },
    { id: "itinerary_vendor", label: "Company Itinerary" },
  ];
  const BUDGET_TARGETS = [{ id: "budget_report", label: "Budget Report" }];
  const availableTargets = designerKind === "budget" ? BUDGET_TARGETS : ITINERARY_TARGETS;

  const isNew = designId === "new";
  const presetId = search.get("from");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        if (!isNew && designId) {
          const { data, error } = await (supabase.from(tableName as any) as any).select("*").eq("id", designId).maybeSingle();
          if (error) throw error;
          if (data) {
            setName(data.name);
            setIsDefault(!!data.is_default);
            setCanvas(migrateCanvas(data.canvas));
          }
          // Load which targets this design is currently published to
          const { data: pubs } = await (supabase.from("pdf_target_publications" as any) as any)
            .select("target").eq("design_id", designId);
          setPublishedTargets(new Set(((pubs as any[]) || []).map((p: any) => p.target)));
        } else if (presetId) {
          const { data } = await (supabase.from(tableName as any) as any).select("*").eq("id", presetId).maybeSingle();
          if (data) {
            setName(`${data.name} (copy)`);
            setCanvas(migrateCanvas(data.canvas));
          }
        }
      } catch (e: any) {
        toast.error(e.message ?? "Failed to load design");
      } finally {
        setLoading(false);
      }
    })();
  }, [designId, isNew, presetId]);

  const page = PAGE_SIZES[canvas.template.pageSize];
  const selected = canvas.template.elements.find(e => e.id === selectedId) ?? null;

  const updateCanvas = useCallback((mut: (c: DesignCanvas) => void) => {
    setCanvas(prev => {
      const next = JSON.parse(JSON.stringify(prev)) as DesignCanvas;
      mut(next);
      return next;
    });
  }, []);

  function addElement(type: ElementType) {
    const def = PALETTE.find(p => p.type === type)!;
    const M = canvas.template.margins;
    const sz = def.size ?? { w: 200, h: 80 };
    const el: CanvasElement = {
      id: uid(), type, x: M.left, y: M.top, w: sz.w, h: sz.h,
      z: (Math.max(0, ...canvas.template.elements.map(e => e.z)) || 0) + 1,
      props: { ...(def.defaults ?? {}) },
      repeat: type === "header" || type === "page_numbers",
    };
    updateCanvas(c => {
      c.template.elements.push(el);
      if (isFlow(type)) c.flowOrder.push(el.id);
    });
    setSelectedId(el.id);
  }

  function removeElement(id: string) {
    updateCanvas(c => {
      c.template.elements = c.template.elements.filter(e => e.id !== id);
      c.flowOrder = c.flowOrder.filter(x => x !== id);
    });
    if (selectedId === id) setSelectedId(null);
  }

  function patchElement(id: string, patch: Partial<CanvasElement>) {
    updateCanvas(c => {
      const el = c.template.elements.find(e => e.id === id);
      if (el) Object.assign(el, patch);
    });
  }
  function patchProps(id: string, patch: Record<string, any>) {
    updateCanvas(c => {
      const el = c.template.elements.find(e => e.id === id);
      if (el) el.props = { ...el.props, ...patch };
    });
  }

  function moveFlow(id: string, dir: -1 | 1) {
    updateCanvas(c => {
      const i = c.flowOrder.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= c.flowOrder.length) return;
      [c.flowOrder[i], c.flowOrder[j]] = [c.flowOrder[j], c.flowOrder[i]];
    });
  }

  function duplicateElement(id: string) {
    updateCanvas(c => {
      const el = c.template.elements.find(e => e.id === id);
      if (!el) return;
      const copy: CanvasElement = JSON.parse(JSON.stringify(el));
      copy.id = uid();
      copy.x = el.x + 16;
      copy.y = el.y + 16;
      copy.z = (Math.max(0, ...c.template.elements.map(e => e.z)) || 0) + 1;
      c.template.elements.push(copy);
      if (isFlow(copy.type)) c.flowOrder.push(copy.id);
    });
    setSelectedId(null);
  }

  function reorderZ(id: string, action: "front" | "back" | "forward" | "backward") {
    updateCanvas(c => {
      const sorted = [...c.template.elements].sort((a, b) => a.z - b.z);
      const idx = sorted.findIndex(e => e.id === id);
      if (idx < 0) return;
      const [moved] = sorted.splice(idx, 1);
      let newIdx = idx;
      if (action === "front") newIdx = sorted.length;
      else if (action === "back") newIdx = 0;
      else if (action === "forward") newIdx = Math.min(sorted.length, idx + 1);
      else newIdx = Math.max(0, idx - 1);
      sorted.splice(newIdx, 0, moved);
      // Renormalize z to unique sequential ints (1..n)
      sorted.forEach((e, i) => {
        const target = c.template.elements.find(x => x.id === e.id);
        if (target) target.z = i + 1;
      });
    });
  }

  function setLayerIndex(id: string, newIdx: number) {
    updateCanvas(c => {
      const sorted = [...c.template.elements].sort((a, b) => a.z - b.z);
      const idx = sorted.findIndex(e => e.id === id);
      if (idx < 0) return;
      const [moved] = sorted.splice(idx, 1);
      sorted.splice(Math.max(0, Math.min(sorted.length, newIdx)), 0, moved);
      sorted.forEach((e, i) => {
        const target = c.template.elements.find(x => x.id === e.id);
        if (target) target.z = i + 1;
      });
    });
  }

  async function syncPublications(currentDesignId: string) {
    if (!orgId) return;
    const designKind = designerKind;
    // Remove this design from any targets that are no longer selected
    const allTargetIds = availableTargets.map(t => t.id);
    const toRemove = allTargetIds.filter(t => !publishedTargets.has(t));
    if (toRemove.length) {
      await (supabase.from("pdf_target_publications" as any) as any)
        .delete().eq("design_id", currentDesignId).in("target", toRemove);
    }
    // Upsert this design for each selected target (replacing whatever was published)
    for (const target of Array.from(publishedTargets)) {
      await (supabase.from("pdf_target_publications" as any) as any)
        .delete().eq("org_id", orgId).eq("target", target);
      await (supabase.from("pdf_target_publications" as any) as any)
        .insert({ org_id: orgId, target, design_kind: designKind, design_id: currentDesignId });
    }
  }

  async function save() {
    if (!orgId) { toast.error("No organization"); return; }
    setSaving(true);
    try {
      const payload = { name, canvas: canvas as any, is_default: isDefault, org_id: orgId };
      let savedId = designId;
      if (isNew) {
        const { data: { user } } = await supabase.auth.getUser();
        const { data, error } = await (supabase.from(tableName as any) as any)
          .insert([{ ...payload, created_by: user?.id }])
          .select("id").single();
        if (error) throw error;
        savedId = data.id;
        if (isDefault) {
          await (supabase.from(tableName as any) as any).update({ is_default: false })
            .eq("org_id", orgId).neq("id", data.id);
        }
        await syncPublications(savedId!);
        toast.success(publishedTargets.size ? `Saved & published to ${publishedTargets.size} target${publishedTargets.size === 1 ? "" : "s"}` : "Design created");
        navigate(`${baseRoute}/${data.id}`, { replace: true });
      } else {
        const { error } = await (supabase.from(tableName as any) as any).update(payload).eq("id", designId!);
        if (error) throw error;
        if (isDefault) {
          await (supabase.from(tableName as any) as any).update({ is_default: false })
            .eq("org_id", orgId).neq("id", designId!);
        }
        await syncPublications(designId!);
        toast.success(publishedTargets.size ? `Saved & published to ${publishedTargets.size} target${publishedTargets.size === 1 ? "" : "s"}` : "Design saved");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="h-screen flex items-center justify-center text-sm text-muted-foreground">Loading designer…</div>;
  }

  const sortedEls = [...canvas.template.elements].sort((a, b) => a.z - b.z);

  return (
    <div className="h-screen flex flex-col bg-muted/30">
      {/* Top Bar */}
      <header className="h-14 px-4 flex items-center gap-3 bg-background border-b">
        <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/settings?tab=${settingsTab}`)}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <Separator orientation="vertical" className="h-6" />
        <Input value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs h-9" />
        <PublishMenu
          targets={availableTargets}
          value={publishedTargets}
          onChange={setPublishedTargets}
        />
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <span>Zoom</span>
            <div className="w-24"><Slider value={[zoom * 100]} min={50} max={150} step={5} onValueChange={(v) => setZoom(v[0] / 100)} /></div>
            <span className="tabular-nums w-10 text-right">{Math.round(zoom * 100)}%</span>
          </div>
          <Badge variant="outline" className="text-xs gap-1"><Layers className="w-3 h-3" /> {canvas.template.elements.length} items</Badge>
          <Button size="sm" onClick={save} disabled={saving}>
            <Save className="w-4 h-4 mr-1" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: Palette + Settings */}
        <aside className="w-64 bg-background border-r flex flex-col">
          <ScrollArea className="flex-1">
            <Section title="Static elements">
              <PaletteGrid items={PALETTE.filter(p => p.group === "static" && (p.kind === "both" || p.kind === designerKind))} onAdd={addElement} />
            </Section>
            <Section title="Shapes">
              <PaletteGrid items={PALETTE.filter(p => p.group === "shape")} onAdd={addElement} />
            </Section>
            <Section title={designerKind === "budget" ? "Budget regions" : "Content regions"} hint="Variable-length blocks. Flow across pages in this order.">
              <PaletteGrid items={PALETTE.filter(p => p.group === "flow" && (p.kind === "both" || p.kind === designerKind))} onAdd={addElement} />
              {canvas.flowOrder.length > 0 && (
                <ol className="mt-2 space-y-1">
                  {canvas.flowOrder.map((id, i) => {
                    const el = canvas.template.elements.find(e => e.id === id);
                    if (!el) return null;
                    const def = PALETTE.find(p => p.type === el.type);
                    return (
                      <li key={id} className="flex items-center gap-1 text-xs px-2 py-1 rounded border bg-muted/30">
                        <span className="w-4 text-muted-foreground tabular-nums">{i + 1}.</span>
                        <span className="flex-1 truncate">{def?.label ?? el.type}</span>
                        <button className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={i === 0} onClick={() => moveFlow(id, -1)}>↑</button>
                        <button className="text-muted-foreground hover:text-foreground disabled:opacity-30" disabled={i === canvas.flowOrder.length - 1} onClick={() => moveFlow(id, 1)}>↓</button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Section>
          </ScrollArea>
          <div className="p-3 border-t space-y-3 text-xs">
            <div className="font-semibold text-muted-foreground uppercase tracking-wide">Page</div>
            <div>
              <Label className="text-xs">Size</Label>
              <Select value={canvas.template.pageSize} onValueChange={(v: any) => updateCanvas(c => { c.template.pageSize = v; })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="letter">Letter (8.5×11)</SelectItem>
                  <SelectItem value="a4">A4</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Margins (pt)</Label>
              <div className="grid grid-cols-2 gap-1 mt-1">
                {(["top", "right", "bottom", "left"] as const).map(k => (
                  <div key={k} className="flex items-center gap-1">
                    <span className="w-10 text-muted-foreground capitalize">{k}</span>
                    <Input
                      type="number"
                      className="h-7 text-xs"
                      value={canvas.template.margins[k]}
                      onChange={(e) => updateCanvas(c => { c.template.margins[k] = Math.max(0, parseInt(e.target.value || "0", 10)); })}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Time Format</Label>
              <Select value={canvas.settings.timeFormat} onValueChange={(v: any) => updateCanvas(c => { c.settings.timeFormat = v; })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="12h">12-hour</SelectItem>
                  <SelectItem value="24h">24-hour</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </aside>

        {/* Center: Canvas */}
        <main className="flex-1 overflow-auto bg-muted/40">
          <div className="min-h-full flex items-start justify-center p-10">
            <CanvasArea
              page={page}
              zoom={zoom}
              margins={canvas.template.margins}
              elements={sortedEls}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onPatch={patchElement}
            />
          </div>
        </main>

        {/* Right: Inspector (top) + Layers (bottom) */}
        <aside className="w-80 bg-background border-l flex flex-col">
          <div className="flex-1 min-h-0 flex flex-col border-b">
            <div className="p-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b flex items-center justify-between">
              <span>Inspector</span>
              {selected && <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground/70">{PALETTE.find(p => p.type === selected.type)?.label}</span>}
            </div>
            <ScrollArea className="flex-1">
              <div className="p-3">
                {selected ? (
                  <Inspector
                    element={selected}
                    onPatch={(p) => patchElement(selected.id, p)}
                    onProps={(p) => patchProps(selected.id, p)}
                    onDelete={() => removeElement(selected.id)}
                    onDuplicate={() => duplicateElement(selected.id)}
                    onReorderZ={(a) => reorderZ(selected.id, a)}
                  />
                ) : (
                  <div className="text-xs text-muted-foreground space-y-2">
                    <p>Select an element to open the full editor.</p>
                    <p className="text-[11px] text-muted-foreground/70">Tip: drag elements around the canvas, resize from any handle, and use the Layout tab to fine-tune position, padding, and z-order.</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
          <div className="h-[45%] min-h-[200px] flex flex-col">
            <div className="p-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b flex items-center justify-between">
              <span>Layers</span>
              <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground/70">Drag to reorder</span>
            </div>
            <ScrollArea className="flex-1">
              <div className="p-2">
                <LayersPanel
                  elements={canvas.template.elements}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onReorder={reorderZ}
                  onSetIndex={setLayerIndex}
                  onToggleRepeat={(id, v) => patchElement(id, { repeat: v })}
                  onDelete={removeElement}
                />
              </div>
            </ScrollArea>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ---------- Sub-components ----------
function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="px-3 pt-3">
      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{title}</div>
      {hint && <div className="text-[10px] text-muted-foreground/70 mt-0.5">{hint}</div>}
      <div className="mt-2">{children}</div>
    </div>
  );
}

function PaletteGrid({ items, onAdd }: { items: typeof PALETTE; onAdd: (t: ElementType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {items.map(p => {
        const Icon = p.icon;
        return (
          <button
            key={p.type}
            type="button"
            onClick={() => onAdd(p.type)}
            className="flex flex-col items-center justify-center gap-1 h-14 rounded-md border border-border bg-background hover:bg-accent hover:border-primary/50 transition-colors text-[11px]"
          >
            <Icon className="w-4 h-4 text-muted-foreground" />
            <span className="leading-none text-center px-1">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function CanvasArea({ page, zoom, margins, elements, selectedId, onSelect, onPatch }: {
  page: { w: number; h: number };
  zoom: number;
  margins: { top: number; right: number; bottom: number; left: number };
  elements: CanvasElement[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onPatch: (id: string, patch: Partial<CanvasElement>) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      className="bg-white shadow-xl relative"
      style={{ width: page.w * zoom, height: page.h * zoom }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}
    >
      <div
        ref={containerRef}
        className="absolute inset-0 origin-top-left"
        style={{ transform: `scale(${zoom})`, width: page.w, height: page.h }}
      >
        {/* Margin guides */}
        <div
          className="absolute border border-dashed border-primary/30 pointer-events-none"
          style={{ left: margins.left, top: margins.top, right: margins.right, bottom: margins.bottom }}
        />
        {elements.map(el => (
          <ElementBox
            key={el.id}
            el={el}
            zoom={zoom}
            selected={selectedId === el.id}
            page={page}
            onSelect={() => onSelect(el.id)}
            onPatch={(p) => onPatch(el.id, p)}
          />
        ))}
      </div>
    </div>
  );
}

function ElementBox({ el, zoom, selected, page, onSelect, onPatch }: {
  el: CanvasElement; zoom: number; selected: boolean; page: { w: number; h: number };
  onSelect: () => void; onPatch: (p: Partial<CanvasElement>) => void;
}) {
  const dragRef = useRef<{ mode: "move" | "resize"; handle?: string; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number } | null>(null);

  const onMouseDown = (e: React.MouseEvent, mode: "move" | "resize", handle?: string) => {
    e.stopPropagation();
    onSelect();
    dragRef.current = { mode, handle, sx: e.clientX, sy: e.clientY, ox: el.x, oy: el.y, ow: el.w, oh: el.h };
    const onMove = (ev: MouseEvent) => {
      const d = dragRef.current; if (!d) return;
      const dx = (ev.clientX - d.sx) / zoom;
      const dy = (ev.clientY - d.sy) / zoom;
      if (d.mode === "move") {
        const nx = Math.max(0, Math.min(page.w - el.w, d.ox + dx));
        const ny = Math.max(0, Math.min(page.h - el.h, d.oy + dy));
        onPatch({ x: Math.round(nx), y: Math.round(ny) });
      } else {
        let { x, y, w, h } = { x: d.ox, y: d.oy, w: d.ow, h: d.oh };
        const h_ = d.handle!;
        if (h_.includes("e")) w = Math.max(20, d.ow + dx);
        if (h_.includes("s")) h = Math.max(10, d.oh + dy);
        if (h_.includes("w")) { w = Math.max(20, d.ow - dx); x = d.ox + (d.ow - w); }
        if (h_.includes("n")) { h = Math.max(10, d.oh - dy); y = d.oy + (d.oh - h); }
        onPatch({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
      }
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const rotation = (el.props as any).rotation ?? 0;
  return (
    <div
      onMouseDown={(e) => onMouseDown(e, "move")}
      className={`absolute group cursor-move ${selected ? "outline outline-2 outline-primary" : "outline outline-1 outline-transparent hover:outline-border"}`}
      style={{
        left: el.x, top: el.y, width: el.w, height: el.h, zIndex: el.z,
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        transformOrigin: "center center",
      }}
    >
      <ElementVisual el={el} />
      {selected && (
        <>
          {(["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const).map(h => (
            <div
              key={h}
              onMouseDown={(e) => onMouseDown(e, "resize", h)}
              className="absolute w-2 h-2 bg-primary border border-white"
              style={{
                cursor: `${h}-resize`,
                left: h.includes("w") ? -4 : h.includes("e") ? "calc(100% - 4px)" : "calc(50% - 4px)",
                top: h.includes("n") ? -4 : h.includes("s") ? "calc(100% - 4px)" : "calc(50% - 4px)",
              }}
            />
          ))}
          {el.repeat && (
            <div className="absolute -top-5 left-0 text-[9px] uppercase tracking-wider text-primary font-semibold">Repeats every page</div>
          )}
        </>
      )}
    </div>
  );
}

function ElementVisual({ el }: { el: CanvasElement }) {
  const p = el.props;
  const flowBadge = isFlow(el.type) ? (
    <div className="absolute top-1 right-1 text-[8px] px-1 py-0.5 rounded bg-primary/10 text-primary uppercase tracking-wider z-10">Flows</div>
  ) : null;
  const align = (p.align ?? "left") as "left" | "center" | "right";

  // Box (background, border, shadow, padding) wrapper for elements that support it
  const shadowMap: Record<string, string> = {
    none: "none",
    sm: "0 1px 2px rgba(0,0,0,0.06)",
    md: "0 4px 8px rgba(0,0,0,0.08)",
    lg: "0 10px 24px rgba(0,0,0,0.12)",
  };
  const boxStyle: React.CSSProperties = {
    width: "100%", height: "100%",
    background: p.bgColor && p.bgColor !== "transparent" ? p.bgColor : undefined,
    border: (p.borderWidth ?? 0) > 0 ? `${p.borderWidth}px solid ${p.borderColor || "transparent"}` : undefined,
    borderRadius: p.borderRadius || undefined,
    boxShadow: shadowMap[p.shadow ?? "none"],
    opacity: p.opacity ?? 1,
    paddingTop: p.paddingTop || 0,
    paddingRight: p.paddingRight || 0,
    paddingBottom: p.paddingBottom || 0,
    paddingLeft: p.paddingLeft || 0,
    overflow: "hidden",
    boxSizing: "border-box",
  };

  const textStyle: React.CSSProperties = {
    fontSize: p.fontSize,
    color: p.color,
    textAlign: align as any,
    fontFamily: p.fontFamily,
    fontWeight: p.fontWeight,
    fontStyle: p.fontStyle,
    textDecoration: p.textDecoration,
    letterSpacing: p.letterSpacing ? `${p.letterSpacing}px` : undefined,
    lineHeight: p.lineHeight,
    textTransform: p.textTransform,
    width: "100%",
  };

  const wrapBox = (inner: React.ReactNode) => <div style={boxStyle}>{inner}</div>;
  const justify = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";

  switch (el.type) {
    case "rect":
      return <div style={{ width: "100%", height: "100%", background: p.fill, border: `${p.strokeWidth}px solid ${p.stroke}`, borderRadius: p.borderRadius, opacity: p.opacity, boxShadow: shadowMap[p.shadow ?? "none"] }} />;
    case "circle":
      return <div style={{ width: "100%", height: "100%", background: p.fill, border: `${p.strokeWidth}px solid ${p.stroke}`, borderRadius: "50%", opacity: p.opacity, boxShadow: shadowMap[p.shadow ?? "none"] }} />;
    case "line":
      return <div style={{ width: "100%", height: p.strokeWidth || 1, background: p.stroke, opacity: p.opacity, marginTop: el.h / 2 - (p.strokeWidth || 1) / 2 }} />;
    case "image":
      return p.src
        ? <img src={p.src} alt="" style={{ width: "100%", height: "100%", objectFit: p.fit, borderRadius: p.borderRadius, opacity: p.opacity, boxShadow: shadowMap[p.shadow ?? "none"] }} />
        : <div className="w-full h-full bg-muted flex items-center justify-center text-[10px] text-muted-foreground border border-dashed">Image (set URL)</div>;
    case "header":
      return wrapBox(
        <div className="w-full h-full flex flex-col justify-center" style={{ textAlign: align as any }}>
          <div style={textStyle}>{p.title || "Itinerary"}</div>
          {p.showLine && <div style={{ height: 1, background: p.color || "#ccc", marginTop: 4, opacity: 0.5 }} />}
        </div>
      );
    case "logo":
      return wrapBox(<div className="w-full h-full bg-muted/50 flex items-center justify-center text-[10px] text-muted-foreground border border-dashed">[Logo]</div>);
    case "event_title":
      return wrapBox(<div style={{ ...textStyle, height: "100%", display: "flex", alignItems: "center", justifyContent: justify }}>Event Title</div>);
    case "event_date":
      return wrapBox(<div style={{ ...textStyle, height: "100%", display: "flex", alignItems: "center", justifyContent: justify }}>Saturday, June 14, 2026</div>);
    case "sunset_time":
      return wrapBox(<div style={{ ...textStyle, height: "100%", display: "flex", alignItems: "center", justifyContent: justify, gap: 4 }}>{p.showIcon && <Sun className="w-3 h-3" />} Sunset · 8:32 PM</div>);
    case "page_numbers":
      return wrapBox(<div style={{ ...textStyle, height: "100%", display: "flex", alignItems: "center", justifyContent: justify }}>{(p.format || "Page {n} of {total}").replace("{n}", "1").replace("{total}", "3")}</div>);
    case "rich_text":
      return wrapBox(<div style={{ ...textStyle, whiteSpace: "pre-wrap" }}>{(p.html || "").replace(/<[^>]+>/g, "")}</div>);
    case "itinerary_list":
      return wrapBox(<ItineraryListPreview p={p} textStyle={textStyle} flowBadge={flowBadge} />);
    case "contacts_vendors":
      return wrapBox(<FlowPlaceholder badge={flowBadge} title="Company Contacts" lines={["Florist · Bloom Co", "Caterer · Savor", "Photographer · Lens & Light"]} style={textStyle} />);
    case "contacts_party":
      return wrapBox(<FlowPlaceholder badge={flowBadge} title="Wedding Party" lines={["Maid of Honor · Sarah", "Best Man · James"]} style={textStyle} />);
    case "floor_planner":
      return wrapBox(
        <div className="relative w-full h-full bg-muted/30 border border-dashed flex items-center justify-center text-[10px] text-muted-foreground">
          {flowBadge}<span>Floor Plan</span>
        </div>
      );
    case "planner_details":
      return wrapBox(<FlowPlaceholder badge={flowBadge} title="Your Planner" lines={["Name · Email · Phone"]} style={textStyle} />);
    case "internal_notes":
      return wrapBox(<FlowPlaceholder badge={flowBadge} title="Internal Notes" lines={["(Admin-only notes)"]} style={textStyle} />);
    case "budget_summary":
      return wrapBox(<BudgetSummaryPreview p={p} textStyle={textStyle} flowBadge={flowBadge} />);
    case "budget_line_items":
      return wrapBox(<BudgetLineItemsPreview p={p} textStyle={textStyle} flowBadge={flowBadge} />);
    case "budget_categories":
      return wrapBox(<BudgetCategoriesPreview p={p} textStyle={textStyle} flowBadge={flowBadge} />);
    case "budget_payments":
      return wrapBox(<BudgetPaymentsPreview p={p} textStyle={textStyle} flowBadge={flowBadge} />);
  }
}

const SAMPLE_EVENTS = [
  { time: "3:00 PM", end: "3:30 PM", label: "Ceremony", details: "Garden lawn · processional begins promptly", tags: ["formal"] },
  { time: "4:00 PM", end: "5:00 PM", label: "Cocktail Hour", details: "Patio · signature drinks & passed apps", tags: ["social"] },
  { time: "6:00 PM", end: "9:30 PM", label: "Reception & Dinner", details: "Ballroom · plated 3-course service", tags: ["dining"] },
  { time: "10:00 PM", end: "", label: "Sparkler Send-off", details: "Front drive · vehicle staged", tags: ["finale"] },
];

function ItineraryListPreview({ p, textStyle, flowBadge }: { p: any; textStyle: React.CSSProperties; flowBadge: React.ReactNode }) {
  const style = p.layoutStyle || "list";
  const headerStyle: React.CSSProperties = { fontSize: p.headerSize || 9, color: p.headerColor || "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6, fontWeight: 600 };

  if (style === "timeline") {
    return (
      <div className="relative w-full h-full" style={textStyle}>
        {flowBadge}
        <div style={headerStyle}>Schedule</div>
        <div style={{ position: "relative", paddingLeft: 18 }}>
          <div style={{ position: "absolute", left: 5, top: 4, bottom: 4, width: 2, background: p.timelineLineColor || "#e2dad4", borderRadius: 2 }} />
          {SAMPLE_EVENTS.map((e, i) => (
            <div key={i} style={{ position: "relative", paddingBottom: (p.rowGap ?? 6) + 4 }}>
              <div style={{ position: "absolute", left: -16, top: 3, width: 10, height: 10, borderRadius: "50%", background: p.timelineDotColor || p.accentColor || "#131919", boxShadow: "0 0 0 2px #fff" }} />
              <div style={{ fontWeight: 600, color: p.accentColor }}>{e.time}{p.showEnd && e.end ? ` – ${e.end}` : ""}</div>
              <div style={{ fontWeight: 500 }}>{e.label}</div>
              {p.showDetails && <div style={{ opacity: 0.7, fontSize: "0.92em" }}>{e.details}</div>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (style === "table") {
    return (
      <div className="relative w-full h-full" style={textStyle}>
        {flowBadge}
        <div style={headerStyle}>Schedule</div>
        <div style={{ borderRadius: 6, overflow: "hidden", border: `1px solid ${p.tableHeaderBg || "#131919"}` }}>
          <div style={{ display: "grid", gridTemplateColumns: `${p.timeColumnWidth || 80}px 1fr${p.showDetails ? " 1.4fr" : ""}`, background: p.tableHeaderBg || "#131919", color: p.tableHeaderColor || "#fff", fontWeight: 600, padding: "5px 8px", fontSize: "0.9em" }}>
            <div>Time</div><div>Event</div>{p.showDetails && <div>Details</div>}
          </div>
          {SAMPLE_EVENTS.map((e, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: `${p.timeColumnWidth || 80}px 1fr${p.showDetails ? " 1.4fr" : ""}`, padding: "5px 8px", background: p.tableStripe && i % 2 === 1 ? (p.tableStripeColor || "#f7f5f2") : "transparent", borderTop: i === 0 ? "none" : "1px solid rgba(0,0,0,0.06)" }}>
              <div style={{ fontWeight: 600, color: p.accentColor }}>{e.time}{p.showEnd && e.end ? `–${e.end}` : ""}</div>
              <div>{e.label}</div>
              {p.showDetails && <div style={{ opacity: 0.75 }}>{e.details}</div>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (style === "cards") {
    return (
      <div className="relative w-full h-full" style={textStyle}>
        {flowBadge}
        <div style={headerStyle}>Schedule</div>
        <div style={{ display: "flex", flexDirection: "column", gap: (p.rowGap ?? 6) + 2 }}>
          {SAMPLE_EVENTS.map((e, i) => (
            <div key={i} style={{ background: p.cardBg || "#f7f5f2", borderRadius: p.cardRadius ?? 10, padding: "8px 10px", borderLeft: `3px solid ${p.accentColor || "#131919"}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <div style={{ fontWeight: 600 }}>{e.label}</div>
                <div style={{ fontWeight: 600, color: p.accentColor, fontSize: "0.95em", whiteSpace: "nowrap" }}>{e.time}{p.showEnd && e.end ? ` – ${e.end}` : ""}</div>
              </div>
              {p.showDetails && <div style={{ opacity: 0.7, marginTop: 2, fontSize: "0.92em" }}>{e.details}</div>}
              {p.showTags && e.tags?.length > 0 && (
                <div style={{ marginTop: 4, display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {e.tags.map(t => <span key={t} style={{ fontSize: "0.75em", padding: "1px 6px", borderRadius: 999, background: "rgba(0,0,0,0.06)" }}>{t}</span>)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // default: classic list
  return (
    <div className="relative w-full h-full" style={textStyle}>
      {flowBadge}
      <div style={headerStyle}>Schedule</div>
      {SAMPLE_EVENTS.map((e, i) => (
        <div key={i} style={{ display: "flex", gap: 8, borderBottom: `1px ${p.dividerStyle || "dashed"} rgba(0,0,0,0.1)`, paddingTop: (p.rowGap || 6) / 2, paddingBottom: (p.rowGap || 6) / 2 }}>
          <div style={{ width: p.timeColumnWidth || 70, fontWeight: 600, color: p.accentColor }}>{e.time}{p.showEnd && e.end ? ` – ${e.end}` : ""}</div>
          <div style={{ flex: 1 }}>
            <div>{e.label}</div>
            {p.showDetails && <div style={{ opacity: 0.7, fontSize: "0.92em" }}>{e.details}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function FlowPlaceholder({ badge, title, lines, style }: { badge: React.ReactNode; title: string; lines: string[]; style?: React.CSSProperties }) {
  return (
    <div className="relative w-full h-full" style={style}>
      {badge}
      <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: 1, color: "#666", fontWeight: 600, marginBottom: 4 }}>{title}</div>
      {lines.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
}

// ---------- Budget previews ----------
const SAMPLE_BUDGET_ITEMS = [
  { category: "Venue", vendor: "The Grand Hall", contract: 8500, paid: 4250, due: "Jun 1" },
  { category: "Catering", vendor: "Savor Kitchen", contract: 6200, paid: 6200, due: "Paid" },
  { category: "Florals", vendor: "Bloom Co", contract: 1850, paid: 925, due: "May 20" },
  { category: "Photography", vendor: "Lens & Light", contract: 3200, paid: 1600, due: "Jun 10" },
  { category: "Music", vendor: "VibeQuo DJs", contract: 1500, paid: 0, due: "Jun 5" },
];
const fmtUSD = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 0 })}`;

function BudgetSummaryPreview({ p, textStyle, flowBadge }: { p: any; textStyle: React.CSSProperties; flowBadge: React.ReactNode }) {
  const total = 25000, spent = 12975, remaining = total - spent, pct = Math.round((spent / total) * 100);
  const items: { label: string; value: string; show: boolean }[] = [
    { label: "Total Budget", value: fmtUSD(total), show: !!p.showBudget },
    { label: "Spent", value: fmtUSD(spent), show: !!p.showSpent },
    { label: "Remaining", value: fmtUSD(remaining), show: !!p.showRemaining },
    { label: "% Used", value: `${pct}%`, show: !!p.showPercent },
  ].filter(i => i.show);
  const style = p.layoutStyle || "tiles";
  if (style === "banner") {
    return (
      <div style={{ ...textStyle, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-around", background: p.tileBg || "#f7f5f2", borderRadius: p.tileRadius ?? 10, padding: 10 }}>
        {flowBadge}
        {items.map((it, i) => (
          <div key={i} style={{ textAlign: "center" }}>
            <div style={{ fontSize: "0.75em", textTransform: "uppercase", letterSpacing: 1, opacity: 0.6 }}>{it.label}</div>
            <div style={{ fontSize: "1.4em", fontWeight: 700, color: p.accentColor }}>{it.value}</div>
          </div>
        ))}
      </div>
    );
  }
  if (style === "compact") {
    return (
      <div style={{ ...textStyle, position: "relative" }}>
        {flowBadge}
        {items.map((it, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: i < items.length - 1 ? "1px dashed rgba(0,0,0,0.1)" : "none" }}>
            <span>{it.label}</span><span style={{ fontWeight: 600, color: p.accentColor }}>{it.value}</span>
          </div>
        ))}
      </div>
    );
  }
  // tiles (default) or bordered
  const bordered = style === "bordered";
  return (
    <div style={{ ...textStyle, position: "relative", display: "grid", gridTemplateColumns: `repeat(${items.length || 1}, 1fr)`, gap: 8 }}>
      {flowBadge}
      {items.map((it, i) => (
        <div key={i} style={{ background: bordered ? "transparent" : (p.tileBg || "#f7f5f2"), border: bordered ? "1px solid rgba(0,0,0,0.12)" : "none", borderRadius: p.tileRadius ?? 10, padding: 10 }}>
          <div style={{ fontSize: "0.7em", textTransform: "uppercase", letterSpacing: 1, opacity: 0.6 }}>{it.label}</div>
          <div style={{ fontSize: "1.4em", fontWeight: 700, color: p.accentColor }}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

function BudgetLineItemsPreview({ p, textStyle, flowBadge }: { p: any; textStyle: React.CSSProperties; flowBadge: React.ReactNode }) {
  const style = p.layoutStyle || "table";
  const cols: { key: string; label: string; show: boolean; right?: boolean }[] = [
    { key: "category", label: "Category", show: !!p.showCategory },
    { key: "vendor", label: "Company", show: !!p.showVendor },
    { key: "contract", label: "Contract", show: !!p.showContract, right: true },
    { key: "paid", label: "Paid", show: !!p.showPaid, right: true },
    { key: "balance", label: "Balance", show: !!p.showBalance, right: true },
    { key: "due", label: "Due", show: !!p.showDueDate },
  ].filter(c => c.show);
  const cellVal = (it: any, key: string) => key === "balance" ? fmtUSD(it.contract - it.paid) : (key === "contract" || key === "paid") ? fmtUSD(it[key]) : it[key];

  if (style === "table") {
    return (
      <div style={{ ...textStyle, position: "relative" }}>
        {flowBadge}
        <div style={{ borderRadius: 6, overflow: "hidden", border: `1px solid ${p.tableHeaderBg || "#131919"}` }}>
          <div style={{ display: "grid", gridTemplateColumns: cols.map(() => "1fr").join(" "), background: p.tableHeaderBg || "#131919", color: p.tableHeaderColor || "#fff", fontWeight: 600, padding: "5px 8px", fontSize: "0.9em" }}>
            {cols.map(c => <div key={c.key} style={{ textAlign: c.right ? "right" : "left" }}>{c.label}</div>)}
          </div>
          {SAMPLE_BUDGET_ITEMS.map((it, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: cols.map(() => "1fr").join(" "), padding: "5px 8px", background: p.tableStripe && i % 2 === 1 ? (p.tableStripeColor || "#f7f5f2") : "transparent", borderTop: i === 0 ? "none" : "1px solid rgba(0,0,0,0.06)" }}>
              {cols.map(c => <div key={c.key} style={{ textAlign: c.right ? "right" : "left" }}>{cellVal(it, c.key)}</div>)}
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (style === "cards") {
    return (
      <div style={{ ...textStyle, position: "relative", display: "flex", flexDirection: "column", gap: (p.rowGap ?? 6) + 2 }}>
        {flowBadge}
        {SAMPLE_BUDGET_ITEMS.map((it, i) => {
          const balance = it.contract - it.paid;
          return (
            <div key={i} style={{ background: p.cardBg || "#f7f5f2", borderRadius: p.cardRadius ?? 8, padding: "8px 10px", borderLeft: `3px solid ${p.accentColor || "#131919"}` }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div>
                  {p.showVendor && <div style={{ fontWeight: 600 }}>{it.vendor}</div>}
                  {p.showCategory && <div style={{ opacity: 0.6, fontSize: "0.85em" }}>{it.category}</div>}
                </div>
                <div style={{ textAlign: "right" }}>
                  {p.showContract && <div>{fmtUSD(it.contract)}</div>}
                  {p.showBalance && <div style={{ color: balance > 0 ? p.accentColor : "#16a34a", fontWeight: 600 }}>{balance > 0 ? `${fmtUSD(balance)} due` : "Paid"}</div>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  if (style === "compact") {
    return (
      <div style={{ ...textStyle, position: "relative" }}>
        {flowBadge}
        {SAMPLE_BUDGET_ITEMS.map((it, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px dotted rgba(0,0,0,0.1)" }}>
            <span>{it.vendor} <span style={{ opacity: 0.5 }}>· {it.category}</span></span>
            <span style={{ fontWeight: 600 }}>{fmtUSD(it.contract)}</span>
          </div>
        ))}
      </div>
    );
  }
  // striped list
  return (
    <div style={{ ...textStyle, position: "relative" }}>
      {flowBadge}
      {SAMPLE_BUDGET_ITEMS.map((it, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "1.4fr 1.6fr 1fr 1fr", gap: 8, padding: "6px 8px", background: i % 2 === 1 ? (p.tableStripeColor || "#f7f5f2") : "transparent", borderBottom: `1px ${p.dividerStyle || "solid"} rgba(0,0,0,0.08)` }}>
          <div style={{ fontWeight: 500 }}>{it.category}</div>
          <div style={{ opacity: 0.85 }}>{it.vendor}</div>
          <div style={{ textAlign: "right" }}>{fmtUSD(it.contract)}</div>
          <div style={{ textAlign: "right", color: p.accentColor, fontWeight: 600 }}>{fmtUSD(it.contract - it.paid)}</div>
        </div>
      ))}
    </div>
  );
}

function BudgetCategoriesPreview({ p, textStyle, flowBadge }: { p: any; textStyle: React.CSSProperties; flowBadge: React.ReactNode }) {
  const cats = SAMPLE_BUDGET_ITEMS.map(i => ({ name: i.category, value: i.contract }));
  const total = cats.reduce((s, c) => s + c.value, 0);
  const style = p.layoutStyle || "bars";

  if (style === "donut") {
    let acc = 0;
    const colors = ["#131919", "#a08574", "#c9b59a", "#e2dad4", "#7a6f63"];
    const segs = cats.map((c, i) => { const start = (acc / total) * 360; acc += c.value; const end = (acc / total) * 360; return `${colors[i % colors.length]} ${start}deg ${end}deg`; }).join(", ");
    return (
      <div style={{ ...textStyle, position: "relative", display: "flex", alignItems: "center", gap: 16, height: "100%" }}>
        {flowBadge}
        <div style={{ width: 110, height: 110, borderRadius: "50%", background: `conic-gradient(${segs})`, position: "relative", flexShrink: 0 }}>
          <div style={{ position: "absolute", inset: 22, borderRadius: "50%", background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
            <div style={{ fontSize: "0.7em", opacity: 0.6 }}>Total</div><div style={{ fontWeight: 700 }}>{fmtUSD(total)}</div>
          </div>
        </div>
        <div style={{ flex: 1 }}>
          {cats.map((c, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "2px 0" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: colors[i % colors.length] }} />{c.name}</span>
              <span style={{ fontWeight: 600 }}>{p.showAmounts ? fmtUSD(c.value) : ""}{p.showPercent ? ` ${Math.round((c.value / total) * 100)}%` : ""}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (style === "grouped") {
    return (
      <div style={{ ...textStyle, position: "relative", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        {flowBadge}
        {cats.map((c, i) => (
          <div key={i} style={{ background: p.barTrack || "#f7f5f2", padding: "6px 8px", borderRadius: 6 }}>
            <div style={{ fontWeight: 600 }}>{c.name}</div>
            <div style={{ color: p.accentColor }}>{fmtUSD(c.value)}{p.showPercent && ` · ${Math.round((c.value / total) * 100)}%`}</div>
          </div>
        ))}
      </div>
    );
  }
  // bars (default) or list-with-bars
  return (
    <div style={{ ...textStyle, position: "relative" }}>
      {flowBadge}
      {cats.map((c, i) => {
        const pct = (c.value / total) * 100;
        return (
          <div key={i} style={{ marginBottom: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
              <span>{c.name}</span>
              <span style={{ fontWeight: 600 }}>{p.showAmounts && fmtUSD(c.value)}{p.showPercent && ` · ${Math.round(pct)}%`}</span>
            </div>
            <div style={{ background: p.barTrack || "#e2dad4", borderRadius: 4, height: 6, overflow: "hidden" }}>
              <div style={{ background: p.barColor || "#131919", height: "100%", width: `${pct}%`, borderRadius: 4 }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BudgetPaymentsPreview({ p, textStyle, flowBadge }: { p: any; textStyle: React.CSSProperties; flowBadge: React.ReactNode }) {
  const items = SAMPLE_BUDGET_ITEMS.map(i => ({ vendor: i.vendor, due: i.due, amount: i.contract - i.paid, paid: i.contract === i.paid }));
  const style = p.layoutStyle || "list";

  if (style === "timeline") {
    return (
      <div style={{ ...textStyle, position: "relative", paddingLeft: 18 }}>
        {flowBadge}
        <div style={{ position: "absolute", left: 5, top: 4, bottom: 4, width: 2, background: "#e2dad4", borderRadius: 2 }} />
        {items.map((it, i) => (
          <div key={i} style={{ position: "relative", paddingBottom: 8 }}>
            <div style={{ position: "absolute", left: -16, top: 3, width: 10, height: 10, borderRadius: "50%", background: it.paid ? p.paidColor : p.accentColor, boxShadow: "0 0 0 2px #fff" }} />
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>{it.vendor} <span style={{ opacity: 0.6 }}>· {it.due}</span></span>
              <span style={{ fontWeight: 600, color: it.paid ? p.paidColor : p.accentColor }}>{it.paid ? "Paid" : fmtUSD(it.amount)}</span>
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (style === "table") {
    return (
      <div style={{ ...textStyle, position: "relative" }}>
        {flowBadge}
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 0.8fr", background: p.accentColor, color: "#fff", padding: "5px 8px", fontWeight: 600 }}>
          <div>Company</div><div>Due</div><div style={{ textAlign: "right" }}>Amount</div><div style={{ textAlign: "right" }}>Status</div>
        </div>
        {items.map((it, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 0.8fr", padding: "5px 8px", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
            <div>{it.vendor}</div><div>{it.due}</div><div style={{ textAlign: "right" }}>{fmtUSD(it.amount)}</div>
            <div style={{ textAlign: "right", color: it.paid ? p.paidColor : p.accentColor, fontWeight: 600 }}>{it.paid ? "Paid" : "Due"}</div>
          </div>
        ))}
      </div>
    );
  }
  if (style === "cards") {
    return (
      <div style={{ ...textStyle, position: "relative", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        {flowBadge}
        {items.map((it, i) => (
          <div key={i} style={{ borderLeft: `3px solid ${it.paid ? p.paidColor : p.accentColor}`, background: "#f7f5f2", padding: "6px 8px", borderRadius: 6 }}>
            <div style={{ fontWeight: 600 }}>{it.vendor}</div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ opacity: 0.6 }}>{it.due}</span><span style={{ fontWeight: 600 }}>{it.paid ? "Paid" : fmtUSD(it.amount)}</span></div>
          </div>
        ))}
      </div>
    );
  }
  // list (default)
  return (
    <div style={{ ...textStyle, position: "relative" }}>
      {flowBadge}
      {items.map((it, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: "1px dashed rgba(0,0,0,0.1)" }}>
          <span>{it.vendor} <span style={{ opacity: 0.6 }}>· {it.due}</span></span>
          <span style={{ fontWeight: 600, color: it.paid ? p.paidColor : p.accentColor }}>{it.paid ? "Paid" : fmtUSD(it.amount)}</span>
        </div>
      ))}
    </div>
  );
}
const FONT_FAMILIES = [
  { label: "Inter (Sans)", value: "Inter, sans-serif" },
  { label: "Helvetica", value: "Helvetica, Arial, sans-serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Georgia (Serif)", value: "Georgia, serif" },
  { label: "Playfair (Display)", value: "'Playfair Display', Georgia, serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier (Mono)", value: "'Courier New', monospace" },
  { label: "Raleway", value: "'Raleway', sans-serif" },
  { label: "Poppins", value: "'Poppins', sans-serif" },
];

const FONT_WEIGHTS = ["100", "300", "400", "500", "600", "700", "800", "900"];

function Inspector({ element, onPatch, onProps, onDelete, onDuplicate, onReorderZ }: {
  element: CanvasElement;
  onPatch: (p: Partial<CanvasElement>) => void;
  onProps: (p: Record<string, any>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onReorderZ: (a: "front" | "back" | "forward" | "backward") => void;
}) {
  const def = PALETTE.find(p => p.type === element.type);
  const p = element.props;
  const isText = ["header", "event_title", "event_date", "sunset_time", "page_numbers", "rich_text", "itinerary_list", "contacts_vendors", "contacts_party", "planner_details", "internal_notes", "budget_summary", "budget_line_items", "budget_categories", "budget_payments"].includes(element.type);
  const isShape = ["rect", "circle", "line"].includes(element.type);
  const hasBox = !["line"].includes(element.type) && !isShape;

  return (
    <div className="space-y-3 text-xs">
      {/* Header actions */}
      <div className="flex items-center justify-between pb-2 border-b">
        <div className="min-w-0">
          <div className="font-semibold truncate">{def?.label ?? element.type}</div>
          {isFlow(element.type) && <div className="text-[10px] text-primary">Flows across pages</div>}
        </div>
        <div className="flex items-center gap-0.5">
          <Button size="icon" variant="ghost" className="h-7 w-7" title="Duplicate" onClick={onDuplicate}><CopyPlus className="w-3.5 h-3.5" /></Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" title="Delete" onClick={onDelete}><Trash2 className="w-3.5 h-3.5" /></Button>
        </div>
      </div>

      <Tabs defaultValue="content" className="w-full">
        <TabsList className="grid grid-cols-4 h-8 w-full">
          <TabsTrigger value="content" className="text-[11px] px-1">Content</TabsTrigger>
          <TabsTrigger value="style" className="text-[11px] px-1">Style</TabsTrigger>
          <TabsTrigger value="layout" className="text-[11px] px-1">Layout</TabsTrigger>
          <TabsTrigger value="effects" className="text-[11px] px-1">Effects</TabsTrigger>
        </TabsList>

        {/* ---------- CONTENT ---------- */}
        <TabsContent value="content" className="space-y-3 mt-3">
          {element.type === "header" && (
            <>
              <Field label="Title">
                <Input className="h-8 text-xs" value={p.title ?? ""} onChange={(e) => onProps({ title: e.target.value })} />
              </Field>
              <Toggle label="Show underline" checked={!!p.showLine} onChange={(v) => onProps({ showLine: v })} />
            </>
          )}
          {element.type === "event_date" && (
            <Field label="Format">
              <Select value={p.format ?? "long"} onValueChange={(v) => onProps({ format: v })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="long">Saturday, June 14, 2026</SelectItem>
                  <SelectItem value="medium">Jun 14, 2026</SelectItem>
                  <SelectItem value="short">06/14/2026</SelectItem>
                  <SelectItem value="iso">2026-06-14</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          {element.type === "sunset_time" && (
            <Toggle label="Show sun icon" checked={!!p.showIcon} onChange={(v) => onProps({ showIcon: v })} />
          )}
          {element.type === "page_numbers" && (
            <Field label="Format" hint="Use {n} for page, {total} for total">
              <Input className="h-8 text-xs" value={p.format ?? ""} onChange={(e) => onProps({ format: e.target.value })} placeholder="Page {n} of {total}" />
            </Field>
          )}
          {element.type === "rich_text" && (
            <Field label="Text">
              <Textarea className="text-xs min-h-[120px]" value={p.html ?? ""} onChange={(e) => onProps({ html: e.target.value })} />
            </Field>
          )}
          {element.type === "image" && (
            <>
              <Field label="Image URL">
                <Input className="h-8 text-xs" value={p.src ?? ""} onChange={(e) => onProps({ src: e.target.value })} placeholder="https://…" />
              </Field>
              <Field label="Fit">
                <Select value={p.fit ?? "cover"} onValueChange={(v) => onProps({ fit: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cover">Cover</SelectItem>
                    <SelectItem value="contain">Contain</SelectItem>
                    <SelectItem value="fill">Fill</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          {element.type === "itinerary_list" && (
            <div className="space-y-2">
              <Field label="Layout style">
                <Select value={p.layoutStyle ?? "list"} onValueChange={(v) => onProps({ layoutStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="list">Classic List</SelectItem>
                    <SelectItem value="timeline">Timeline</SelectItem>
                    <SelectItem value="table">Modern Table</SelectItem>
                    <SelectItem value="cards">Cards</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}
          {element.type === "itinerary_list" && (
            <div className="space-y-2">
              <SectionTitle>Show columns</SectionTitle>
              {[
                ["showEnd", "End times"],
                ["showDetails", "Details / description"],
                ["showAttachments", "Attachments"],
                ["showInternalNotes", "Internal notes"],
                ["showTags", "Tags"],
              ].map(([k, label]) => (
                <Toggle key={k} label={label as string} checked={!!p[k as string]} onChange={(v) => onProps({ [k as string]: v })} />
              ))}
            </div>
          )}
          {(element.type === "contacts_vendors" || element.type === "contacts_party") && (
            <div className="space-y-2">
              <SectionTitle>Visible fields</SectionTitle>
              {Object.keys(p.fields ?? {}).map(k => (
                <Toggle key={k} label={k} checked={!!p.fields[k]} onChange={(v) => onProps({ fields: { ...p.fields, [k]: v } })} />
              ))}
              <Field label="Columns">
                <Select value={String(p.columns ?? 2)} onValueChange={(v) => onProps({ columns: parseInt(v, 10) })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1</SelectItem><SelectItem value="2">2</SelectItem><SelectItem value="3">3</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}
          {element.type === "planner_details" && (
            <>
              <Toggle label="Show logo" checked={!!p.showLogo} onChange={(v) => onProps({ showLogo: v })} />
              <Toggle label="Show contact info" checked={!!p.showContact} onChange={(v) => onProps({ showContact: v })} />
            </>
          )}
          {(element.type === "logo" || element.type === "event_title") && (
            <div className="text-[11px] text-muted-foreground">Pulled live from the event. Style it under the Style tab.</div>
          )}
          {isShape && (
            <div className="text-[11px] text-muted-foreground">Shapes have no content. Customize fill, stroke, and effects in the Style and Effects tabs.</div>
          )}
          {element.type === "budget_summary" && (
            <div className="space-y-2">
              <Field label="Layout style">
                <Select value={p.layoutStyle ?? "tiles"} onValueChange={(v) => onProps({ layoutStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tiles">Tiles</SelectItem>
                    <SelectItem value="banner">Banner</SelectItem>
                    <SelectItem value="bordered">Bordered</SelectItem>
                    <SelectItem value="compact">Compact list</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <SectionTitle>Show metrics</SectionTitle>
              {[["showBudget","Total budget"],["showSpent","Spent"],["showRemaining","Remaining"],["showPercent","% used"]].map(([k,l])=>(
                <Toggle key={k} label={l} checked={!!p[k]} onChange={(v)=>onProps({[k]:v})} />
              ))}
              <Color label="Accent" value={p.accentColor ?? "#131919"} onChange={(v)=>onProps({accentColor:v})} />
              <Color label="Tile background" value={p.tileBg ?? "#f7f5f2"} onChange={(v)=>onProps({tileBg:v})} />
              <Num label="Tile radius" value={p.tileRadius} onChange={(v)=>onProps({tileRadius:v})} />
            </div>
          )}
          {element.type === "budget_line_items" && (
            <div className="space-y-2">
              <Field label="Layout style">
                <Select value={p.layoutStyle ?? "table"} onValueChange={(v) => onProps({ layoutStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="table">Modern Table</SelectItem>
                    <SelectItem value="striped">Striped List</SelectItem>
                    <SelectItem value="cards">Cards</SelectItem>
                    <SelectItem value="compact">Compact</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <SectionTitle>Show columns</SectionTitle>
              {[["showCategory","Category"],["showVendor","Company"],["showContract","Contract"],["showPaid","Paid"],["showBalance","Balance"],["showDueDate","Due date"]].map(([k,l])=>(
                <Toggle key={k} label={l} checked={!!p[k]} onChange={(v)=>onProps({[k]:v})} />
              ))}
            </div>
          )}
          {element.type === "budget_categories" && (
            <div className="space-y-2">
              <Field label="Layout style">
                <Select value={p.layoutStyle ?? "bars"} onValueChange={(v) => onProps({ layoutStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bars">Bars</SelectItem>
                    <SelectItem value="donut">Donut chart</SelectItem>
                    <SelectItem value="grouped">Grouped tiles</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Toggle label="Show amounts" checked={!!p.showAmounts} onChange={(v)=>onProps({showAmounts:v})} />
              <Toggle label="Show percent" checked={!!p.showPercent} onChange={(v)=>onProps({showPercent:v})} />
              <Color label="Bar color" value={p.barColor ?? "#131919"} onChange={(v)=>onProps({barColor:v})} />
              <Color label="Bar track" value={p.barTrack ?? "#e2dad4"} onChange={(v)=>onProps({barTrack:v})} />
            </div>
          )}
          {element.type === "budget_payments" && (
            <div className="space-y-2">
              <Field label="Layout style">
                <Select value={p.layoutStyle ?? "list"} onValueChange={(v) => onProps({ layoutStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="list">List</SelectItem>
                    <SelectItem value="timeline">Timeline</SelectItem>
                    <SelectItem value="table">Table</SelectItem>
                    <SelectItem value="cards">Cards</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Color label="Accent (due)" value={p.accentColor ?? "#131919"} onChange={(v)=>onProps({accentColor:v})} />
              <Color label="Paid color" value={p.paidColor ?? "#16a34a"} onChange={(v)=>onProps({paidColor:v})} />
              <Color label="Overdue color" value={p.overdueColor ?? "#dc2626"} onChange={(v)=>onProps({overdueColor:v})} />
            </div>
          )}
        </TabsContent>

        {/* ---------- STYLE ---------- */}
        <TabsContent value="style" className="space-y-3 mt-3">
          {isShape && (
            <>
              <Color label={element.type === "line" ? "Color" : "Fill"} value={element.type === "line" ? p.stroke : p.fill} onChange={(v) => onProps(element.type === "line" ? { stroke: v } : { fill: v })} />
              {element.type !== "line" && <Color label="Border" value={p.stroke} onChange={(v) => onProps({ stroke: v })} />}
              <Num label={element.type === "line" ? "Thickness" : "Border width"} value={p.strokeWidth} onChange={(v) => onProps({ strokeWidth: v })} />
              {element.type === "rect" && <Num label="Corner radius" value={p.borderRadius} onChange={(v) => onProps({ borderRadius: v })} />}
            </>
          )}

          {isText && (
            <>
              <Field label="Font family">
                <Select value={p.fontFamily ?? FONT_FAMILIES[0].value} onValueChange={(v) => onProps({ fontFamily: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FONT_FAMILIES.map(f => <SelectItem key={f.value} value={f.value} style={{ fontFamily: f.value }}>{f.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Num label="Size" value={p.fontSize} onChange={(v) => onProps({ fontSize: v })} />
                <Field label="Weight">
                  <Select value={String(p.fontWeight ?? "400")} onValueChange={(v) => onProps({ fontWeight: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>{FONT_WEIGHTS.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              <Color label="Text color" value={p.color ?? "#1a1a1a"} onChange={(v) => onProps({ color: v })} />

              {/* Style toggles */}
              <div className="flex items-center gap-1">
                <ToggleBtn active={p.fontWeight === "700" || p.fontWeight === "600" || p.fontWeight === "800"} onClick={() => onProps({ fontWeight: (p.fontWeight === "700" ? "400" : "700") })}><Bold className="w-3.5 h-3.5" /></ToggleBtn>
                <ToggleBtn active={p.fontStyle === "italic"} onClick={() => onProps({ fontStyle: p.fontStyle === "italic" ? "normal" : "italic" })}><Italic className="w-3.5 h-3.5" /></ToggleBtn>
                <ToggleBtn active={p.textDecoration === "underline"} onClick={() => onProps({ textDecoration: p.textDecoration === "underline" ? "none" : "underline" })}><UnderlineIcon className="w-3.5 h-3.5" /></ToggleBtn>
                <div className="w-px h-5 bg-border mx-1" />
                <ToggleBtn active={(p.align ?? "left") === "left"} onClick={() => onProps({ align: "left" })}><AlignLeft className="w-3.5 h-3.5" /></ToggleBtn>
                <ToggleBtn active={p.align === "center"} onClick={() => onProps({ align: "center" })}><AlignCenter className="w-3.5 h-3.5" /></ToggleBtn>
                <ToggleBtn active={p.align === "right"} onClick={() => onProps({ align: "right" })}><AlignRight className="w-3.5 h-3.5" /></ToggleBtn>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Num label="Letter spacing" value={p.letterSpacing} onChange={(v) => onProps({ letterSpacing: v })} />
                <Num label="Line height" value={p.lineHeight} onChange={(v) => onProps({ lineHeight: v })} />
              </div>
              <Field label="Text transform">
                <Select value={p.textTransform ?? "none"} onValueChange={(v) => onProps({ textTransform: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Normal</SelectItem>
                    <SelectItem value="uppercase">UPPERCASE</SelectItem>
                    <SelectItem value="lowercase">lowercase</SelectItem>
                    <SelectItem value="capitalize">Capitalize</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}

          {/* Itinerary list extras */}
          {element.type === "itinerary_list" && (
            <div className="space-y-2 pt-2 border-t">
              <SectionTitle>List styling</SectionTitle>
              <Color label="Accent (time)" value={p.accentColor ?? "#131919"} onChange={(v) => onProps({ accentColor: v })} />
              <Num label="Time column (px)" value={p.timeColumnWidth} onChange={(v) => onProps({ timeColumnWidth: v })} />
              <Num label="Row gap" value={p.rowGap} onChange={(v) => onProps({ rowGap: v })} />
              <Field label="Divider style">
                <Select value={p.dividerStyle ?? "dashed"} onValueChange={(v) => onProps({ dividerStyle: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="solid">Solid</SelectItem>
                    <SelectItem value="dashed">Dashed</SelectItem>
                    <SelectItem value="dotted">Dotted</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Color label="Section header color" value={p.headerColor ?? "#666"} onChange={(v) => onProps({ headerColor: v })} />
              <Num label="Section header size" value={p.headerSize} onChange={(v) => onProps({ headerSize: v })} />

              {(p.layoutStyle ?? "list") === "list" && (
                <>
                  <Field label="Divider style">
                    <Select value={p.dividerStyle ?? "dashed"} onValueChange={(v) => onProps({ dividerStyle: v })}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="solid">Solid</SelectItem>
                        <SelectItem value="dashed">Dashed</SelectItem>
                        <SelectItem value="dotted">Dotted</SelectItem>
                        <SelectItem value="none">None</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                </>
              )}

              {p.layoutStyle === "timeline" && (
                <>
                  <SectionTitle>Timeline</SectionTitle>
                  <Color label="Dot color" value={p.timelineDotColor ?? "#131919"} onChange={(v) => onProps({ timelineDotColor: v })} />
                  <Color label="Line color" value={p.timelineLineColor ?? "#e2dad4"} onChange={(v) => onProps({ timelineLineColor: v })} />
                </>
              )}

              {p.layoutStyle === "table" && (
                <>
                  <SectionTitle>Table</SectionTitle>
                  <Color label="Header background" value={p.tableHeaderBg ?? "#131919"} onChange={(v) => onProps({ tableHeaderBg: v })} />
                  <Color label="Header text" value={p.tableHeaderColor ?? "#ffffff"} onChange={(v) => onProps({ tableHeaderColor: v })} />
                  <Toggle label="Striped rows" checked={!!p.tableStripe} onChange={(v) => onProps({ tableStripe: v })} />
                  {p.tableStripe && <Color label="Stripe color" value={p.tableStripeColor ?? "#f7f5f2"} onChange={(v) => onProps({ tableStripeColor: v })} />}
                </>
              )}

              {p.layoutStyle === "cards" && (
                <>
                  <SectionTitle>Cards</SectionTitle>
                  <Color label="Card background" value={p.cardBg ?? "#f7f5f2"} onChange={(v) => onProps({ cardBg: v })} />
                  <Num label="Card radius" value={p.cardRadius} onChange={(v) => onProps({ cardRadius: v })} />
                </>
              )}
            </div>
          )}

          {/* Box (background, border) for non-shape elements */}
          {hasBox && (
            <div className="space-y-2 pt-2 border-t">
              <SectionTitle>Background & Border</SectionTitle>
              <Color label="Background" value={p.bgColor ?? "transparent"} onChange={(v) => onProps({ bgColor: v })} />
              <Color label="Border" value={p.borderColor ?? "transparent"} onChange={(v) => onProps({ borderColor: v })} />
              <div className="grid grid-cols-2 gap-2">
                <Num label="Border width" value={p.borderWidth} onChange={(v) => onProps({ borderWidth: v })} />
                <Num label="Corner radius" value={p.borderRadius} onChange={(v) => onProps({ borderRadius: v })} />
              </div>
            </div>
          )}
        </TabsContent>

        {/* ---------- LAYOUT ---------- */}
        <TabsContent value="layout" className="space-y-3 mt-3">
          <SectionTitle>Position & Size (pt)</SectionTitle>
          <div className="grid grid-cols-2 gap-1.5">
            {(["x", "y", "w", "h"] as const).map(k => (
              <div key={k} className="flex items-center gap-1">
                <span className="w-4 text-muted-foreground uppercase">{k}</span>
                <Input type="number" className="h-7 text-xs" value={element[k]} onChange={(e) => onPatch({ [k]: Math.max(0, parseInt(e.target.value || "0", 10)) } as any)} />
              </div>
            ))}
          </div>

          {hasBox && (
            <>
              <SectionTitle>Padding (pt)</SectionTitle>
              <div className="grid grid-cols-2 gap-1.5">
                {(["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"] as const).map(k => (
                  <div key={k} className="flex items-center gap-1">
                    <span className="w-12 text-muted-foreground capitalize text-[10px]">{k.replace("padding", "")}</span>
                    <Input type="number" className="h-7 text-xs" value={p[k] ?? 0} onChange={(e) => onProps({ [k]: Math.max(0, parseInt(e.target.value || "0", 10)) })} />
                  </div>
                ))}
              </div>
            </>
          )}

          <SectionTitle>Layer order</SectionTitle>
          <div className="grid grid-cols-2 gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onReorderZ("front")}><ArrowUpToLine className="w-3 h-3 mr-1" />To front</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onReorderZ("back")}><ArrowDownToLine className="w-3 h-3 mr-1" />To back</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onReorderZ("forward")}><ArrowUp className="w-3 h-3 mr-1" />Forward</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onReorderZ("backward")}><ArrowDown className="w-3 h-3 mr-1" />Backward</Button>
          </div>
          <div className="text-[10px] text-muted-foreground">Current z-index: {element.z}</div>

          <div className="pt-2 border-t">
            <Toggle
              label={<span className="flex items-center gap-1">{element.repeat ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}Repeat on every page</span>}
              checked={!!element.repeat}
              onChange={(v) => onPatch({ repeat: v })}
            />
          </div>
        </TabsContent>

        {/* ---------- EFFECTS ---------- */}
        <TabsContent value="effects" className="space-y-3 mt-3">
          <Range label="Opacity" value={p.opacity ?? 1} min={0} max={1} step={0.05} onChange={(v) => onProps({ opacity: v })} />
          <Range label="Rotation (deg)" value={p.rotation ?? 0} min={-180} max={180} step={1} onChange={(v) => onProps({ rotation: v })} />
          <Field label="Shadow">
            <Select value={p.shadow ?? "none"} onValueChange={(v) => onProps({ shadow: v })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="sm">Small</SelectItem>
                <SelectItem value="md">Medium</SelectItem>
                <SelectItem value="lg">Large</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{children}</div>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
      {hint && <div className="text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: React.ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Switch checked={checked} onCheckedChange={onChange} />
      <Label className="text-xs capitalize">{label}</Label>
    </div>
  );
}

function ToggleBtn({ active, onClick, children }: { active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`h-7 w-7 inline-flex items-center justify-center rounded border ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted border-border"}`}>
      {children}
    </button>
  );
}

function Num({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Label className="text-xs">{label}</Label>
      <Input type="number" className="h-7 text-xs w-20" value={value ?? 0} onChange={(e) => onChange(parseFloat(e.target.value || "0"))} />
    </div>
  );
}
function Range({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between"><Label className="text-xs">{label}</Label><span className="text-[10px] tabular-nums text-muted-foreground">{value.toFixed(2)}</span></div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0])} />
    </div>
  );
}
function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-1">
        <input type="color" value={value === "transparent" ? "#ffffff" : value} onChange={(e) => onChange(e.target.value)} className="h-7 w-8 rounded border bg-background" />
        <Input className="h-7 text-xs w-24" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

// ---------- Layers Panel ----------
function LayersPanel({
  elements, selectedId, onSelect, onReorder, onSetIndex, onToggleRepeat, onDelete,
}: {
  elements: CanvasElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (id: string, action: "front" | "back" | "forward" | "backward") => void;
  onSetIndex: (id: string, newIdx: number) => void;
  onToggleRepeat: (id: string, v: boolean) => void;
  onDelete: (id: string) => void;
}) {
  // Top of the visible list = front of canvas (highest z)
  const ordered = [...elements].sort((a, b) => b.z - a.z);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [overId, setOverId] = React.useState<string | null>(null);

  if (ordered.length === 0) {
    return <div className="text-[11px] text-muted-foreground px-1 py-2">No layers yet. Add elements from the left panel.</div>;
  }

  function handleDrop(targetId: string) {
    if (!dragId || dragId === targetId) { setDragId(null); setOverId(null); return; }
    // visible index → z index. Visible top (i=0) = highest z = last in ascending z array.
    const targetVisIdx = ordered.findIndex(e => e.id === targetId);
    const newZIdx = ordered.length - 1 - targetVisIdx; // convert to ascending-z index
    onSetIndex(dragId, newZIdx);
    setDragId(null);
    setOverId(null);
  }

  return (
    <ul className="space-y-1">
      {ordered.map((el, i) => {
        const def = PALETTE.find(p => p.type === el.type);
        const Icon = def?.icon ?? Square;
        const selected = selectedId === el.id;
        const isDragging = dragId === el.id;
        const isOver = overId === el.id && dragId && dragId !== el.id;
        return (
          <li
            key={el.id}
            draggable
            onDragStart={(e) => { setDragId(el.id); e.dataTransfer.effectAllowed = "move"; }}
            onDragEnd={() => { setDragId(null); setOverId(null); }}
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (overId !== el.id) setOverId(el.id); }}
            onDragLeave={() => { if (overId === el.id) setOverId(null); }}
            onDrop={(e) => { e.preventDefault(); handleDrop(el.id); }}
            onClick={() => onSelect(el.id)}
            className={`group flex items-center gap-1 text-xs px-1.5 py-1 rounded border cursor-grab active:cursor-grabbing transition-colors ${
              selected ? "border-primary bg-primary/5" : "border-border bg-background hover:bg-muted/50"
            } ${isDragging ? "opacity-40" : ""} ${isOver ? "border-t-2 border-t-primary" : ""}`}
          >
            <GripVertical className="w-3 h-3 text-muted-foreground/60 shrink-0" />
            <Icon className="w-3 h-3 text-muted-foreground shrink-0" />
            <span className="flex-1 truncate">{def?.label ?? el.type}</span>
            {el.repeat && <Lock className="w-3 h-3 text-primary/70 shrink-0" />}
            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                title="Bring forward"
                disabled={i === 0}
                onClick={(e) => { e.stopPropagation(); onReorder(el.id, "forward"); }}
                className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
              ><ArrowUp className="w-3 h-3" /></button>
              <button
                type="button"
                title="Send backward"
                disabled={i === ordered.length - 1}
                onClick={(e) => { e.stopPropagation(); onReorder(el.id, "backward"); }}
                className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
              ><ArrowDown className="w-3 h-3" /></button>
              <button
                type="button"
                title={el.repeat ? "Stop repeating" : "Repeat on every page"}
                onClick={(e) => { e.stopPropagation(); onToggleRepeat(el.id, !el.repeat); }}
                className="p-0.5 text-muted-foreground hover:text-foreground"
              >{el.repeat ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}</button>
              <button
                type="button"
                title="Delete"
                onClick={(e) => { e.stopPropagation(); onDelete(el.id); }}
                className="p-0.5 text-muted-foreground hover:text-destructive"
              ><Trash2 className="w-3 h-3" /></button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PublishMenu({
  targets,
  value,
  onChange,
}: {
  targets: { id: string; label: string }[];
  value: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  const count = value.size;
  function toggle(id: string, checked: boolean) {
    const next = new Set(value);
    if (checked) next.add(id); else next.delete(id);
    onChange(next);
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-1.5">
          <Send className="w-3.5 h-3.5" />
          <span className="text-xs">Publish</span>
          {count > 0 && (
            <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{count}</Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          Publish this design to
        </div>
        <div className="space-y-1">
          {targets.map((t) => {
            const checked = value.has(t.id);
            return (
              <label
                key={t.id}
                className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted cursor-pointer text-sm"
              >
                <Checkbox checked={checked} onCheckedChange={(c) => toggle(t.id, !!c)} />
                <span className="flex-1">{t.label}</span>
                {checked && <CheckIcon className="w-3.5 h-3.5 text-primary" />}
              </label>
            );
          })}
        </div>
        <div className="px-2 pt-2 mt-1 border-t text-[11px] text-muted-foreground leading-snug">
          Selected targets will use this design when their PDF is generated. Saved on next Save.
        </div>
      </PopoverContent>
    </Popover>
  );
}
