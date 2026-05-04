import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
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
import {
  ArrowLeft, Save, Trash2, Image as ImageIcon, Type, List, Users, MapPin, FileText,
  Hash, Sun, Building2, Square, Circle, Minus, Layers, Heading, Calendar, Move, Lock, Unlock,
  AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline as UnderlineIcon,
  CopyPlus, ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine,
} from "lucide-react";
import { toast } from "sonner";

// ---------- Types ----------
type FlowType =
  | "itinerary_list" | "contacts_vendors" | "contacts_party"
  | "floor_planner" | "planner_details" | "internal_notes";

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

const PALETTE: { type: ElementType; label: string; icon: any; group: "static" | "flow" | "shape"; defaults?: Record<string, any>; size?: { w: number; h: number } }[] = [
  // Static text/branding
  { type: "header", label: "Header", icon: Heading, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, title: "Itinerary", showLine: true, fontSize: 24, fontWeight: "300", letterSpacing: 1, align: "center" }, size: { w: 480, h: 50 } },
  { type: "logo", label: "Logo", icon: ImageIcon, group: "static", defaults: { ...BOX_DEFAULTS, align: "center" }, size: { w: 120, h: 60 } },
  { type: "event_title", label: "Event Title", icon: Type, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 28, fontWeight: "600", align: "center" }, size: { w: 480, h: 40 } },
  { type: "event_date", label: "Event Date", icon: Calendar, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, format: "long", fontSize: 12, align: "center" }, size: { w: 480, h: 24 } },
  { type: "sunset_time", label: "Sunset Time", icon: Sun, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, showIcon: true, fontSize: 11 }, size: { w: 200, h: 22 } },
  { type: "page_numbers", label: "Page Numbers", icon: Hash, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, format: "Page {n} of {total}", fontSize: 9, color: "#888888", align: "center" }, size: { w: 200, h: 18 } },
  { type: "rich_text", label: "Text Box", icon: FileText, group: "static", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, html: "Add notes…", fontSize: 11, align: "left", paddingTop: 4, paddingRight: 4, paddingBottom: 4, paddingLeft: 4 }, size: { w: 240, h: 80 } },
  { type: "image", label: "Image", icon: ImageIcon, group: "static", defaults: { ...BOX_DEFAULTS, src: "", borderRadius: 0, opacity: 1, fit: "cover" }, size: { w: 160, h: 120 } },

  // Shapes
  { type: "rect", label: "Rectangle", icon: Square, group: "shape", defaults: { fill: "#f0eee9", stroke: "transparent", strokeWidth: 0, borderRadius: 4, opacity: 1, rotation: 0, shadow: "none" }, size: { w: 200, h: 120 } },
  { type: "circle", label: "Circle", icon: Circle, group: "shape", defaults: { fill: "#e2dad4", stroke: "transparent", strokeWidth: 0, opacity: 1, rotation: 0, shadow: "none" }, size: { w: 120, h: 120 } },
  { type: "line", label: "Line", icon: Minus, group: "shape", defaults: { stroke: "#131919", strokeWidth: 1, opacity: 1, rotation: 0 }, size: { w: 200, h: 2 } },

  // Flow regions (variable length, flow across pages)
  { type: "itinerary_list", label: "Itinerary List", icon: List, group: "flow", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 11, showEnd: true, showDetails: true, showAttachments: false, showInternalNotes: false, showTags: true, accentColor: "#131919", rowGap: 6, dividerStyle: "dashed", timeColumnWidth: 70, headerColor: "#666666", headerSize: 9 }, size: { w: 480, h: 320 } },
  { type: "contacts_vendors", label: "Vendor Contacts", icon: Building2, group: "flow", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, columns: 2, rowGap: 6, fields: { name: true, contact: true, email: true, phone: true, social: false, address: false } }, size: { w: 480, h: 160 } },
  { type: "contacts_party", label: "Wedding Party", icon: Users, group: "flow", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, columns: 2, rowGap: 6, fields: { name: true, role: true, email: false, phone: true } }, size: { w: 480, h: 140 } },
  { type: "floor_planner", label: "Floor Planner", icon: MapPin, group: "flow", defaults: { ...BOX_DEFAULTS, borderColor: "#e0e0e0", borderWidth: 1 }, size: { w: 480, h: 320 } },
  { type: "planner_details", label: "Planner Details", icon: Users, group: "flow", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 11, showLogo: true, showContact: true }, size: { w: 480, h: 100 } },
  { type: "internal_notes", label: "Internal Notes", icon: FileText, group: "flow", defaults: { ...TEXT_DEFAULTS, ...BOX_DEFAULTS, fontSize: 10, audienceOnly: "admin" }, size: { w: 480, h: 100 } },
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
  const { orgId } = useOrgId();

  const [name, setName] = useState("Untitled Design");
  const [isDefault, setIsDefault] = useState(false);
  const [canvas, setCanvas] = useState<DesignCanvas>(emptyCanvas());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1);

  const isNew = designId === "new";
  const presetId = search.get("from");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        if (!isNew && designId) {
          const { data, error } = await supabase.from("itinerary_designs").select("*").eq("id", designId).maybeSingle();
          if (error) throw error;
          if (data) {
            setName(data.name);
            setIsDefault(!!data.is_default);
            setCanvas(migrateCanvas(data.canvas));
          }
        } else if (presetId) {
          const { data } = await supabase.from("itinerary_designs").select("*").eq("id", presetId).maybeSingle();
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
      const els = c.template.elements;
      const el = els.find(e => e.id === id);
      if (!el) return;
      const zs = els.map(e => e.z);
      const max = Math.max(...zs), min = Math.min(...zs);
      if (action === "front") el.z = max + 1;
      else if (action === "back") el.z = min - 1;
      else if (action === "forward") el.z = el.z + 1;
      else el.z = Math.max(0, el.z - 1);
    });
  }

  async function save() {
    if (!orgId) { toast.error("No organization"); return; }
    setSaving(true);
    try {
      const payload = { name, canvas: canvas as any, is_default: isDefault, org_id: orgId };
      if (isNew) {
        const { data: { user } } = await supabase.auth.getUser();
        const { data, error } = await supabase.from("itinerary_designs")
          .insert([{ ...payload, created_by: user?.id }])
          .select("id").single();
        if (error) throw error;
        if (isDefault) {
          await supabase.from("itinerary_designs").update({ is_default: false })
            .eq("org_id", orgId).neq("id", data.id);
        }
        toast.success("Design created");
        navigate(`/admin/itinerary-designs/${data.id}`, { replace: true });
      } else {
        const { error } = await supabase.from("itinerary_designs").update(payload).eq("id", designId!);
        if (error) throw error;
        if (isDefault) {
          await supabase.from("itinerary_designs").update({ is_default: false })
            .eq("org_id", orgId).neq("id", designId!);
        }
        toast.success("Design saved");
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
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/settings?tab=itinerary-designs")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <Separator orientation="vertical" className="h-6" />
        <Input value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs h-9" />
        <div className="flex items-center gap-2 text-sm">
          <Switch checked={isDefault} onCheckedChange={setIsDefault} id="default" />
          <Label htmlFor="default" className="text-xs">Default for org</Label>
        </div>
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
              <PaletteGrid items={PALETTE.filter(p => p.group === "static")} onAdd={addElement} />
            </Section>
            <Section title="Shapes">
              <PaletteGrid items={PALETTE.filter(p => p.group === "shape")} onAdd={addElement} />
            </Section>
            <Section title="Content regions" hint="Variable-length blocks. Flow across pages in this order.">
              <PaletteGrid items={PALETTE.filter(p => p.group === "flow")} onAdd={addElement} />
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

        {/* Right: Inspector */}
        <aside className="w-80 bg-background border-l flex flex-col">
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
      return wrapBox(
        <div className="relative w-full h-full" style={textStyle}>
          {flowBadge}
          <div style={{ fontSize: p.headerSize || 9, color: p.headerColor || "#666", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4, fontWeight: 600 }}>Schedule</div>
          {[["3:00 PM", "Ceremony"], ["4:00 PM", "Cocktail Hour"], ["6:00 PM", "Reception"], ["10:00 PM", "Send-off"]].map(([t, l], i) => (
            <div key={i} style={{ display: "flex", gap: 8, borderBottom: `1px ${p.dividerStyle || "dashed"} rgba(0,0,0,0.1)`, paddingTop: (p.rowGap || 6) / 2, paddingBottom: (p.rowGap || 6) / 2 }}>
              <div style={{ width: p.timeColumnWidth || 70, fontWeight: 600, color: p.accentColor }}>{t}</div>
              <div>{l}</div>
            </div>
          ))}
        </div>
      );
    case "contacts_vendors":
      return wrapBox(<FlowPlaceholder badge={flowBadge} title="Vendor Contacts" lines={["Florist · Bloom Co", "Caterer · Savor", "Photographer · Lens & Light"]} style={textStyle} />);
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
  }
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

// ---------- Inspector ----------
function Inspector({ element, onPatch, onProps, onDelete }: {
  element: CanvasElement;
  onPatch: (p: Partial<CanvasElement>) => void;
  onProps: (p: Record<string, any>) => void;
  onDelete: () => void;
}) {
  const def = PALETTE.find(p => p.type === element.type);
  const p = element.props;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-semibold">{def?.label ?? element.type}</div>
          {isFlow(element.type) && <div className="text-[10px] text-primary">Flows across pages</div>}
        </div>
        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={onDelete}>
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Position */}
      <div>
        <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1"><Move className="w-3 h-3" /> Position & Size</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(["x", "y", "w", "h"] as const).map(k => (
            <div key={k} className="flex items-center gap-1">
              <span className="w-4 text-muted-foreground uppercase">{k}</span>
              <Input type="number" className="h-7 text-xs" value={element[k]} onChange={(e) => onPatch({ [k]: Math.max(0, parseInt(e.target.value || "0", 10)) } as any)} />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Switch checked={!!element.repeat} onCheckedChange={(v) => onPatch({ repeat: v })} id="repeat" />
          <Label htmlFor="repeat" className="text-xs flex items-center gap-1">{element.repeat ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}Repeat on every page</Label>
        </div>
      </div>

      {/* Type-specific */}
      <div className="space-y-2 border-t pt-3">
        {(element.type === "rect" || element.type === "circle") && (
          <>
            <Color label="Fill" value={p.fill} onChange={(v) => onProps({ fill: v })} />
            <Color label="Stroke" value={p.stroke} onChange={(v) => onProps({ stroke: v })} />
            <Num label="Stroke width" value={p.strokeWidth} onChange={(v) => onProps({ strokeWidth: v })} />
            {element.type === "rect" && <Num label="Corner radius" value={p.borderRadius} onChange={(v) => onProps({ borderRadius: v })} />}
            <Range label="Opacity" value={p.opacity ?? 1} min={0} max={1} step={0.05} onChange={(v) => onProps({ opacity: v })} />
          </>
        )}
        {element.type === "line" && (
          <>
            <Color label="Color" value={p.stroke} onChange={(v) => onProps({ stroke: v })} />
            <Num label="Thickness" value={p.strokeWidth} onChange={(v) => onProps({ strokeWidth: v })} />
            <Range label="Opacity" value={p.opacity ?? 1} min={0} max={1} step={0.05} onChange={(v) => onProps({ opacity: v })} />
          </>
        )}
        {element.type === "image" && (
          <>
            <div>
              <Label className="text-xs">Image URL</Label>
              <Input className="h-8 text-xs" value={p.src ?? ""} onChange={(e) => onProps({ src: e.target.value })} placeholder="https://…" />
            </div>
            <Select value={p.fit ?? "cover"} onValueChange={(v) => onProps({ fit: v })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cover">Cover</SelectItem>
                <SelectItem value="contain">Contain</SelectItem>
                <SelectItem value="fill">Fill</SelectItem>
              </SelectContent>
            </Select>
            <Num label="Corner radius" value={p.borderRadius} onChange={(v) => onProps({ borderRadius: v })} />
            <Range label="Opacity" value={p.opacity ?? 1} min={0} max={1} step={0.05} onChange={(v) => onProps({ opacity: v })} />
          </>
        )}
        {(element.type === "header" || element.type === "event_title" || element.type === "event_date" || element.type === "sunset_time" || element.type === "page_numbers" || element.type === "rich_text") && (
          <>
            {element.type === "header" && (
              <>
                <div>
                  <Label className="text-xs">Title</Label>
                  <Input className="h-8 text-xs" value={p.title ?? ""} onChange={(e) => onProps({ title: e.target.value })} />
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={!!p.showLine} onCheckedChange={(v) => onProps({ showLine: v })} id="hl" />
                  <Label htmlFor="hl" className="text-xs">Underline</Label>
                </div>
              </>
            )}
            {element.type === "page_numbers" && (
              <div>
                <Label className="text-xs">Format</Label>
                <Input className="h-8 text-xs" value={p.format ?? ""} onChange={(e) => onProps({ format: e.target.value })} placeholder="Page {n} of {total}" />
              </div>
            )}
            {element.type === "rich_text" && (
              <div>
                <Label className="text-xs">Text</Label>
                <Textarea className="text-xs min-h-[80px]" value={p.html ?? ""} onChange={(e) => onProps({ html: e.target.value })} />
              </div>
            )}
            <Num label="Font size" value={p.fontSize} onChange={(v) => onProps({ fontSize: v })} />
            <div>
              <Label className="text-xs">Align</Label>
              <Select value={p.align ?? "left"} onValueChange={(v) => onProps({ align: v })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">Left</SelectItem>
                  <SelectItem value="center">Center</SelectItem>
                  <SelectItem value="right">Right</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {element.type === "rich_text" && <Color label="Color" value={p.color ?? "#1a1a1a"} onChange={(v) => onProps({ color: v })} />}
          </>
        )}
        {element.type === "itinerary_list" && (
          <>
            {[
              ["showEnd", "Show end times"],
              ["showDetails", "Show details"],
              ["showAttachments", "Show attachments"],
              ["showInternalNotes", "Show internal notes"],
              ["showTags", "Show tags"],
            ].map(([k, label]) => (
              <div key={k} className="flex items-center gap-2">
                <Switch checked={!!p[k]} onCheckedChange={(v) => onProps({ [k]: v })} id={k} />
                <Label htmlFor={k} className="text-xs">{label}</Label>
              </div>
            ))}
          </>
        )}
        {(element.type === "contacts_vendors" || element.type === "contacts_party") && (
          <div className="space-y-1">
            {Object.keys(p.fields ?? {}).map(k => (
              <div key={k} className="flex items-center gap-2">
                <Switch checked={!!p.fields[k]} onCheckedChange={(v) => onProps({ fields: { ...p.fields, [k]: v } })} id={`f-${k}`} />
                <Label htmlFor={`f-${k}`} className="text-xs capitalize">{k}</Label>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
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
