import { useEffect, useMemo, useState } from "react";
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
import { ArrowLeft, Save, Plus, Trash2, GripVertical, ChevronUp, ChevronDown, Image as ImageIcon, Type, List, Users, MapPin, FileText, Hash, Layout, Sun, Building2 } from "lucide-react";
import { toast } from "sonner";

type BlockType =
  | "header" | "logo" | "event_title" | "event_date" | "itinerary_list"
  | "contacts_vendors" | "contacts_party" | "floor_planner" | "internal_notes"
  | "page_numbers" | "image" | "rich_text" | "planner_details" | "sunset_time" | "spacer";

interface DesignBlock {
  id: string;
  type: BlockType;
  props: Record<string, any>;
}

interface DesignPage { id: string; blocks: DesignBlock[]; }
interface DesignCanvas {
  pages: DesignPage[];
  settings: {
    pageSize: "letter" | "a4";
    timeFormat: "12h" | "24h";
    showInternalNotes?: boolean;
    showLockedItems?: boolean;
    showHeaders?: boolean;
  };
}

const PALETTE: { type: BlockType; label: string; icon: any; defaults?: Record<string, any> }[] = [
  { type: "header", label: "Header", icon: Layout, defaults: { title: "Itinerary", showLine: true } },
  { type: "logo", label: "Logo", icon: ImageIcon, defaults: { width: 120, align: "center" } },
  { type: "event_title", label: "Event Title", icon: Type, defaults: { fontSize: 28 } },
  { type: "event_date", label: "Event Date", icon: Type, defaults: { format: "long" } },
  { type: "sunset_time", label: "Sunset Time", icon: Sun, defaults: { showIcon: true } },
  { type: "itinerary_list", label: "Itinerary List", icon: List, defaults: { showEnd: true, showDetails: true, showAttachments: false, showInternalNotes: false, showTags: true } },
  { type: "contacts_vendors", label: "Vendor Contacts", icon: Building2, defaults: { fields: { name: true, contact: true, email: true, phone: true, social: false, address: false } } },
  { type: "contacts_party", label: "Wedding Party", icon: Users, defaults: { fields: { name: true, role: true, email: false, phone: true } } },
  { type: "floor_planner", label: "Floor Planner", icon: MapPin, defaults: {} },
  { type: "image", label: "Image", icon: ImageIcon, defaults: { src: "", borderRadius: 8, borderWidth: 0 } },
  { type: "rich_text", label: "Rich Text", icon: FileText, defaults: { html: "<p>Add notes…</p>" } },
  { type: "planner_details", label: "Planner Details", icon: Users, defaults: { showLogo: true, showContact: true } },
  { type: "internal_notes", label: "Internal Notes", icon: FileText, defaults: { audienceOnly: "admin" } },
  { type: "page_numbers", label: "Page Numbers", icon: Hash, defaults: { format: "Page {n} of {total}" } },
  { type: "spacer", label: "Spacer", icon: Layout, defaults: { height: 24 } },
];

const uid = () => `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyCanvas = (): DesignCanvas => ({
  pages: [{ id: "p1", blocks: [] }],
  settings: { pageSize: "letter", timeFormat: "12h", showInternalNotes: false, showLockedItems: false, showHeaders: true },
});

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
            setCanvas(((data.canvas as any) ?? emptyCanvas()) as DesignCanvas);
          }
        } else if (presetId) {
          const { data } = await supabase.from("itinerary_designs").select("*").eq("id", presetId).maybeSingle();
          if (data) {
            setName(`${data.name} (copy)`);
            setCanvas(((data.canvas as any) ?? emptyCanvas()) as DesignCanvas);
          }
        }
      } catch (e: any) {
        toast.error(e.message ?? "Failed to load design");
      } finally {
        setLoading(false);
      }
    })();
  }, [designId, isNew, presetId]);

  const allBlocks = useMemo(() => canvas.pages.flatMap(p => p.blocks.map(b => ({ ...b, pageId: p.id }))), [canvas]);
  const selected = allBlocks.find(b => b.id === selectedId);

  function updateCanvas(mut: (c: DesignCanvas) => DesignCanvas) {
    setCanvas(prev => mut(JSON.parse(JSON.stringify(prev))));
  }

  function addBlock(type: BlockType) {
    const def = PALETTE.find(p => p.type === type);
    const block: DesignBlock = { id: uid(), type, props: { ...(def?.defaults ?? {}) } };
    updateCanvas(c => {
      c.pages[c.pages.length - 1].blocks.push(block);
      return c;
    });
    setSelectedId(block.id);
  }

  function removeBlock(id: string) {
    updateCanvas(c => {
      c.pages.forEach(p => { p.blocks = p.blocks.filter(b => b.id !== id); });
      return c;
    });
    if (selectedId === id) setSelectedId(null);
  }

  function moveBlock(id: string, dir: -1 | 1) {
    updateCanvas(c => {
      for (const p of c.pages) {
        const idx = p.blocks.findIndex(b => b.id === id);
        if (idx >= 0) {
          const j = idx + dir;
          if (j >= 0 && j < p.blocks.length) {
            [p.blocks[idx], p.blocks[j]] = [p.blocks[j], p.blocks[idx]];
          }
          break;
        }
      }
      return c;
    });
  }

  function updateBlock(id: string, patch: Record<string, any>) {
    updateCanvas(c => {
      for (const p of c.pages) {
        const b = p.blocks.find(x => x.id === id);
        if (b) b.props = { ...b.props, ...patch };
      }
      return c;
    });
  }

  function addPage() {
    updateCanvas(c => { c.pages.push({ id: `p-${Date.now()}`, blocks: [] }); return c; });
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
          <Badge variant="outline" className="text-xs">{canvas.pages.length} page{canvas.pages.length !== 1 ? "s" : ""}</Badge>
          <Button size="sm" onClick={save} disabled={saving}>
            <Save className="w-4 h-4 mr-1" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: Palette */}
        <aside className="w-64 bg-background border-r flex flex-col">
          <div className="p-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Blocks</div>
          <ScrollArea className="flex-1">
            <div className="p-2 grid grid-cols-2 gap-1.5">
              {PALETTE.map(p => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => addBlock(p.type)}
                    className="flex flex-col items-center justify-center gap-1 h-16 rounded-md border border-border bg-background hover:bg-accent hover:border-primary/50 transition-colors text-[11px]"
                  >
                    <Icon className="w-4 h-4 text-muted-foreground" />
                    <span className="leading-none text-center px-1">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
          <div className="p-3 border-t space-y-2">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Settings</div>
            <div className="space-y-2">
              <div>
                <Label className="text-xs">Page Size</Label>
                <Select value={canvas.settings.pageSize} onValueChange={(v: any) => updateCanvas(c => { c.settings.pageSize = v; return c; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="letter">Letter (8.5×11)</SelectItem>
                    <SelectItem value="a4">A4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Time Format</Label>
                <Select value={canvas.settings.timeFormat} onValueChange={(v: any) => updateCanvas(c => { c.settings.timeFormat = v; return c; })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="12h">12-hour</SelectItem>
                    <SelectItem value="24h">24-hour</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </aside>

        {/* Center: Canvas */}
        <main className="flex-1 overflow-auto p-8">
          <div className="max-w-3xl mx-auto space-y-6">
            {canvas.pages.map((page, pageIdx) => (
              <div key={page.id} className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Page {pageIdx + 1}</div>
                <div
                  className="bg-white shadow-md rounded-sm border border-border mx-auto"
                  style={{
                    width: canvas.settings.pageSize === "a4" ? 595 : 612,
                    minHeight: canvas.settings.pageSize === "a4" ? 842 : 792,
                    padding: 48,
                  }}
                >
                  {page.blocks.length === 0 && (
                    <div className="h-full min-h-[600px] flex items-center justify-center border-2 border-dashed border-border rounded-md text-sm text-muted-foreground">
                      Click a block on the left to add it here
                    </div>
                  )}
                  <div className="space-y-2">
                    {page.blocks.map((b, idx) => (
                      <BlockPreview
                        key={b.id}
                        block={b}
                        selected={selectedId === b.id}
                        first={idx === 0}
                        last={idx === page.blocks.length - 1}
                        onSelect={() => setSelectedId(b.id)}
                        onDelete={() => removeBlock(b.id)}
                        onMove={(d) => moveBlock(b.id, d)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ))}
            <div className="flex justify-center">
              <Button variant="outline" size="sm" onClick={addPage}>
                <Plus className="w-4 h-4 mr-1" /> Add Page
              </Button>
            </div>
          </div>
        </main>

        {/* Right: Inspector */}
        <aside className="w-72 bg-background border-l flex flex-col">
          <div className="p-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Inspector</div>
          <ScrollArea className="flex-1">
            <div className="p-3">
              {selected ? (
                <Inspector block={selected} onChange={(patch) => updateBlock(selected.id, patch)} />
              ) : (
                <div className="text-xs text-muted-foreground">Select a block to edit its properties.</div>
              )}
            </div>
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}

function BlockPreview({ block, selected, first, last, onSelect, onDelete, onMove }: {
  block: DesignBlock; selected: boolean; first: boolean; last: boolean;
  onSelect: () => void; onDelete: () => void; onMove: (d: -1 | 1) => void;
}) {
  return (
    <div
      onClick={onSelect}
      className={`group relative rounded-md border px-3 py-2 cursor-pointer transition-colors ${selected ? "border-primary ring-2 ring-primary/20 bg-primary/5" : "border-transparent hover:border-border hover:bg-accent/40"}`}
    >
      <div className="absolute -top-3 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5 bg-background border border-border rounded-md shadow-sm px-1 py-0.5 z-10">
        <button type="button" onClick={(e) => { e.stopPropagation(); onMove(-1); }} disabled={first} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
          <ChevronUp className="w-3 h-3" />
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onMove(1); }} disabled={last} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
          <ChevronDown className="w-3 h-3" />
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(); }} className="p-1 text-muted-foreground hover:text-destructive">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
      <BlockBody block={block} />
    </div>
  );
}

function BlockBody({ block }: { block: DesignBlock }) {
  switch (block.type) {
    case "header":
      return (
        <div className="text-center py-2">
          <div className="text-2xl font-light tracking-wide">{block.props.title || "Itinerary"}</div>
          {block.props.showLine && <div className="h-px bg-border mt-2" />}
        </div>
      );
    case "logo":
      return <div className="text-center text-xs text-muted-foreground py-3">[ Logo · {block.props.width || 120}px · {block.props.align} ]</div>;
    case "event_title":
      return <div className="text-center font-semibold" style={{ fontSize: block.props.fontSize ?? 28 }}>Event Title</div>;
    case "event_date":
      return <div className="text-center text-sm text-muted-foreground">Saturday, June 14, 2026</div>;
    case "sunset_time":
      return <div className="text-center text-sm flex items-center justify-center gap-1.5"><Sun className="w-4 h-4" /> Sunset · 8:32 PM</div>;
    case "itinerary_list":
      return (
        <div className="space-y-1.5 text-sm">
          <div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">Schedule</div>
          {[
            { t: "3:00 PM", l: "Ceremony" },
            { t: "4:00 PM", l: "Cocktail Hour" },
            { t: "6:00 PM", l: "Reception" },
          ].map((r, i) => (
            <div key={i} className="flex gap-3 border-b border-dashed border-border/50 pb-1">
              <div className="w-20 font-medium tabular-nums">{r.t}</div>
              <div>{r.l}</div>
            </div>
          ))}
        </div>
      );
    case "contacts_vendors":
      return <div className="text-sm"><div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-1">Vendor Contacts</div><div className="text-muted-foreground">Florist · Caterer · Photographer</div></div>;
    case "contacts_party":
      return <div className="text-sm"><div className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-1">Wedding Party</div><div className="text-muted-foreground">Maid of Honor · Best Man · Officiant</div></div>;
    case "floor_planner":
      return <div className="h-32 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground">[ Floor plan preview ]</div>;
    case "image":
      return <div className="h-24 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground" style={{ borderRadius: block.props.borderRadius ?? 8 }}>[ Image ]</div>;
    case "rich_text":
      return <div className="text-sm prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: block.props.html || "<em>Rich text…</em>" }} />;
    case "planner_details":
      return <div className="text-xs text-center text-muted-foreground border-t pt-2">Planned by Your Studio · hello@studio.com · (555) 123-4567</div>;
    case "internal_notes":
      return <div className="text-xs italic text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">Internal notes (admin only)</div>;
    case "page_numbers":
      return <div className="text-xs text-center text-muted-foreground">{(block.props.format || "Page {n} of {total}").replace("{n}", "1").replace("{total}", "1")}</div>;
    case "spacer":
      return <div style={{ height: block.props.height ?? 24 }} className="bg-muted/30 rounded text-[10px] text-muted-foreground flex items-center justify-center">{block.props.height ?? 24}px</div>;
    default:
      return <div className="text-xs text-muted-foreground">{block.type}</div>;
  }
}

function Inspector({ block, onChange }: { block: DesignBlock; onChange: (patch: Record<string, any>) => void }) {
  const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="space-y-1"><Label className="text-xs">{label}</Label>{children}</div>
  );

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{PALETTE.find(p => p.type === block.type)?.label}</div>

      {block.type === "header" && (
        <>
          <Field label="Title"><Input value={block.props.title ?? ""} onChange={(e) => onChange({ title: e.target.value })} className="h-8" /></Field>
          <div className="flex items-center gap-2"><Switch checked={!!block.props.showLine} onCheckedChange={(v) => onChange({ showLine: v })} /><Label className="text-xs">Show divider line</Label></div>
        </>
      )}

      {block.type === "logo" && (
        <>
          <Field label="Width (px)"><Input type="number" value={block.props.width ?? 120} onChange={(e) => onChange({ width: +e.target.value })} className="h-8" /></Field>
          <Field label="Align">
            <Select value={block.props.align ?? "center"} onValueChange={(v) => onChange({ align: v })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="left">Left</SelectItem><SelectItem value="center">Center</SelectItem><SelectItem value="right">Right</SelectItem></SelectContent>
            </Select>
          </Field>
        </>
      )}

      {block.type === "event_title" && (
        <Field label="Font Size"><Input type="number" value={block.props.fontSize ?? 28} onChange={(e) => onChange({ fontSize: +e.target.value })} className="h-8" /></Field>
      )}

      {block.type === "event_date" && (
        <Field label="Format">
          <Select value={block.props.format ?? "long"} onValueChange={(v) => onChange({ format: v })}>
            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="long">Saturday, June 14, 2026</SelectItem>
              <SelectItem value="short">06/14/2026</SelectItem>
              <SelectItem value="medium">Jun 14, 2026</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}

      {block.type === "itinerary_list" && (
        <>
          {[
            ["showEnd", "Show end times"],
            ["showDetails", "Show details"],
            ["showAttachments", "Show attachments"],
            ["showInternalNotes", "Show internal notes"],
            ["showTags", "Show tags"],
          ].map(([k, l]) => (
            <div key={k} className="flex items-center gap-2">
              <Switch checked={!!block.props[k]} onCheckedChange={(v) => onChange({ [k]: v })} />
              <Label className="text-xs">{l}</Label>
            </div>
          ))}
        </>
      )}

      {(block.type === "contacts_vendors" || block.type === "contacts_party") && (
        <>
          {Object.entries(block.props.fields ?? {}).map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <Switch checked={!!v} onCheckedChange={(nv) => onChange({ fields: { ...block.props.fields, [k]: nv } })} />
              <Label className="text-xs capitalize">{k}</Label>
            </div>
          ))}
        </>
      )}

      {block.type === "image" && (
        <>
          <Field label="Image URL"><Input value={block.props.src ?? ""} onChange={(e) => onChange({ src: e.target.value })} className="h-8" /></Field>
          <Field label="Border Radius"><Input type="number" value={block.props.borderRadius ?? 8} onChange={(e) => onChange({ borderRadius: +e.target.value })} className="h-8" /></Field>
          <Field label="Border Width"><Input type="number" value={block.props.borderWidth ?? 0} onChange={(e) => onChange({ borderWidth: +e.target.value })} className="h-8" /></Field>
        </>
      )}

      {block.type === "rich_text" && (
        <Field label="HTML">
          <textarea
            value={block.props.html ?? ""}
            onChange={(e) => onChange({ html: e.target.value })}
            className="w-full h-32 text-xs border border-border rounded p-2 font-mono"
          />
        </Field>
      )}

      {block.type === "page_numbers" && (
        <Field label="Format"><Input value={block.props.format ?? "Page {n} of {total}"} onChange={(e) => onChange({ format: e.target.value })} className="h-8" /></Field>
      )}

      {block.type === "spacer" && (
        <Field label="Height (px)"><Input type="number" value={block.props.height ?? 24} onChange={(e) => onChange({ height: +e.target.value })} className="h-8" /></Field>
      )}

      {block.type === "internal_notes" && (
        <Field label="Visible to">
          <Select value={block.props.audienceOnly ?? "admin"} onValueChange={(v) => onChange({ audienceOnly: v })}>
            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">Admin only</SelectItem>
              <SelectItem value="vendor">Admin + Vendor</SelectItem>
              <SelectItem value="all">All audiences</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}
    </div>
  );
}
