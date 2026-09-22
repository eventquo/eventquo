import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Sparkles, History, BookOpen, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tripId: string;
  orgId: string | null;
  onCreated: () => void;
}

interface PrevTrip {
  id: string;
  name: string;
  start_date: string | null;
}
interface Template {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  is_industry: boolean;
}

const CreateItineraryDialog = ({ open, onOpenChange, tripId, orgId, onCreated }: Props) => {
  const [tab, setTab] = useState<"previous" | "template" | "genius">("genius");
  const [prevTrips, setPrevTrips] = useState<PrevTrip[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [busy, setBusy] = useState(false);

  // Genius form
  const [traditions, setTraditions] = useState("");
  const [firstLook, setFirstLook] = useState(false);
  const [ceremony, setCeremony] = useState("");
  const [reception, setReception] = useState("");
  const [endTime, setEndTime] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [selectedVendors, setSelectedVendors] = useState<Set<string>>(new Set());
  const [previewBlocks, setPreviewBlocks] = useState<any[] | null>(null);

  useEffect(() => {
    if (!open || !orgId) return;
    (async () => {
      const [{ data: t }, { data: tmpl }, { data: tv }] = await Promise.all([
        supabase
          .from("trips")
          .select("id, name, start_date")
          .eq("org_id", orgId)
          .neq("id", tripId)
          .order("start_date", { ascending: false })
          .limit(50),
        (supabase.from("itinerary_templates" as any) as any)
          .select("id, name, description, category, is_industry")
          .order("is_industry", { ascending: true })
          .order("name", { ascending: true }),
        (supabase.from("trip_vendors" as any) as any)
          .select("vendor_id, vendors(id, name)")
          .eq("trip_id", tripId),
      ]);
      setPrevTrips((t as PrevTrip[]) || []);
      setTemplates((tmpl as Template[]) || []);
      const vs = (tv || [])
        .map((r: any) => r.vendors)
        .filter(Boolean) as { id: string; name: string }[];
      setVendors(vs);
      setSelectedVendors(new Set(vs.map((v) => v.id)));
    })();
  }, [open, orgId, tripId]);

  const copyFromPrevious = async (sourceTripId: string) => {
    setBusy(true);
    try {
      const { data: blocks } = await (supabase
        .from("itinerary_blocks" as any) as any)
        .select("*")
        .eq("trip_id", sourceTripId);
      if (!blocks?.length) {
        toast.info("That event has no itinerary blocks.");
        return;
      }
      const blockIds = blocks.map((b: any) => b.id);
      const { data: events } = await (supabase
        .from("block_events" as any) as any)
        .select("*")
        .in("block_id", blockIds);
      // Insert new blocks, then events
      for (const b of blocks) {
        const { id: oldId, created_at, updated_at, trip_id, ...rest } = b as any;
        const { data: nb } = await (supabase.from("itinerary_blocks" as any) as any)
          .insert({ ...rest, trip_id: tripId })
          .select("id")
          .single();
        const newBlockId = (nb as any)?.id;
        const evs = (events || []).filter((e: any) => e.block_id === oldId);
        if (newBlockId && evs.length) {
          const payload = evs.map((e: any) => {
            const { id, created_at, updated_at, block_id, ...er } = e;
            return { ...er, block_id: newBlockId };
          });
          await (supabase.from("block_events" as any) as any).insert(payload);
        }
      }
      toast.success("Copied from previous timeline");
      onCreated();
      onOpenChange(false);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message ?? "Failed to copy");
    } finally {
      setBusy(false);
    }
  };

  const applyTemplate = async (tpl: Template) => {
    setBusy(true);
    try {
      const { data: full } = await (supabase
        .from("itinerary_templates" as any) as any)
        .select("payload, template_data")
        .eq("id", tpl.id)
        .single();
      const payload = (full as any)?.payload || (full as any)?.template_data || {};
      const blocks = Array.isArray(payload.blocks) ? payload.blocks : [];
      if (!blocks.length) {
        toast.info("Template is empty.");
        return;
      }
      for (const b of blocks) {
        const { events = [], ...rest } = b;
        const { data: nb } = await (supabase.from("itinerary_blocks" as any) as any)
          .insert({ ...rest, trip_id: tripId })
          .select("id")
          .single();
        const newBlockId = (nb as any)?.id;
        if (newBlockId && events.length) {
          await (supabase.from("block_events" as any) as any).insert(
            events.map((e: any) => ({ ...e, block_id: newBlockId })),
          );
        }
      }
      toast.success(`Applied template "${tpl.name}"`);
      onCreated();
      onOpenChange(false);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message ?? "Failed to apply template");
    } finally {
      setBusy(false);
    }
  };

  const runGenius = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-itinerary", {
        body: {
          tripId,
          traditions,
          firstLook,
          anchors: { ceremony, reception, end: endTime },
          vendorIds: Array.from(selectedVendors),
          notes: extraNotes,
        },
      });
      if (error) throw error;
      const blocks = (data as any)?.blocks ?? [];
      if (!blocks.length) {
        toast.info("AI returned no blocks. Try adding more anchors.");
        return;
      }
      setPreviewBlocks(blocks);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message ?? "AI generation failed");
    } finally {
      setBusy(false);
    }
  };

  const saveGenius = async () => {
    if (!previewBlocks) return;
    setBusy(true);
    try {
      let order = 0;
      for (const b of previewBlocks) {
        const { events = [], ...rest } = b;
        const { data: nb } = await (supabase.from("itinerary_blocks" as any) as any)
          .insert({
            trip_id: tripId,
            title: rest.title,
            start_time: rest.start_time || null,
            end_time: rest.end_time || null,
            location_name: rest.location_name || null,
            sort_order: order++,
          })
          .select("id")
          .single();
        const newBlockId = (nb as any)?.id;
        if (newBlockId && events.length) {
          let evOrder = 0;
          await (supabase.from("block_events" as any) as any).insert(
            events.map((e: any) => ({
              block_id: newBlockId,
              title: e.title,
              description: e.description || null,
              start_time: e.start_time || null,
              end_time: e.end_time || null,
              sort_order: evOrder++,
            })),
          );
        }
      }
      toast.success("Itinerary created");
      onCreated();
      onOpenChange(false);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-600" />
            Create Itinerary
          </DialogTitle>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="genius" className="gap-1.5">
              <Wand2 className="w-3.5 h-3.5" /> Genius (AI)
            </TabsTrigger>
            <TabsTrigger value="template" className="gap-1.5">
              <BookOpen className="w-3.5 h-3.5" /> Template
            </TabsTrigger>
            <TabsTrigger value="previous" className="gap-1.5">
              <History className="w-3.5 h-3.5" /> Previous
            </TabsTrigger>
          </TabsList>

          {/* GENIUS */}
          <TabsContent value="genius" className="space-y-4 pt-3">
            {!previewBlocks ? (
              <>
                <div className="rounded-lg p-3 bg-gradient-to-br from-purple-50 to-blue-50 border border-purple-100">
                  <p className="text-xs text-foreground">
                    AI will draft a draggable timeline around your anchor times. You can edit it before saving.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">Ceremony</Label>
                    <Input type="time" value={ceremony} onChange={(e) => setCeremony(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Reception</Label>
                    <Input type="time" value={reception} onChange={(e) => setReception(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">End time</Label>
                    <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={firstLook} onCheckedChange={setFirstLook} id="firstlook" />
                  <Label htmlFor="firstlook" className="text-sm">First look</Label>
                </div>
                <div>
                  <Label className="text-xs">Religious / cultural traditions</Label>
                  <Input
                    placeholder="e.g. Catholic mass, Hindu pheras, Jewish ketubah signing…"
                    value={traditions}
                    onChange={(e) => setTraditions(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Extra notes</Label>
                  <Textarea
                    rows={2}
                    placeholder="Anything else the AI should know"
                    value={extraNotes}
                    onChange={(e) => setExtraNotes(e.target.value)}
                  />
                </div>
                {vendors.length > 0 && (
                  <div>
                    <Label className="text-xs mb-2 block">Companies to include</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {vendors.map((v) => {
                        const sel = selectedVendors.has(v.id);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              const s = new Set(selectedVendors);
                              sel ? s.delete(v.id) : s.add(v.id);
                              setSelectedVendors(s);
                            }}
                            className={`text-xs px-2 py-1 rounded-full border transition ${sel ? "bg-accent/10 border-accent text-accent" : "bg-muted/30 border-border text-muted-foreground"}`}
                          >
                            {v.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <Button
                  onClick={runGenius}
                  disabled={busy || (!ceremony && !reception)}
                  className="w-full gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Generate with AI
                </Button>
              </>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">Review the draft. Save to add it to your event.</p>
                <div className="max-h-[50vh] overflow-y-auto space-y-2 border border-border rounded-md p-3 bg-muted/20">
                  {previewBlocks.map((b, i) => (
                    <div key={i} className="bg-background rounded-md border border-border/60 p-2.5">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className="text-[10px]">
                          {b.start_time}{b.end_time ? `–${b.end_time}` : ""}
                        </Badge>
                        <span className="text-sm font-medium">{b.title}</span>
                      </div>
                      <ul className="space-y-0.5 ml-2">
                        {(b.events || []).map((e: any, j: number) => (
                          <li key={j} className="text-xs text-muted-foreground">
                            <span className="font-mono text-foreground/70 mr-2">{e.start_time}</span>
                            {e.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setPreviewBlocks(null)} className="flex-1">
                    Regenerate
                  </Button>
                  <Button onClick={saveGenius} disabled={busy} className="flex-1">
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Itinerary"}
                  </Button>
                </div>
              </>
            )}
          </TabsContent>

          {/* TEMPLATE */}
          <TabsContent value="template" className="pt-3 space-y-2 max-h-[60vh] overflow-y-auto">
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No templates yet.</p>
            ) : (
              templates.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => applyTemplate(tpl)}
                  disabled={busy}
                  className="w-full text-left p-3 rounded-md border border-border hover:border-accent hover:bg-accent/5 transition disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{tpl.name}</span>
                    {tpl.is_industry && (
                      <Badge variant="outline" className="text-[10px]">Industry</Badge>
                    )}
                  </div>
                  {tpl.description && (
                    <p className="text-xs text-muted-foreground mt-0.5">{tpl.description}</p>
                  )}
                </button>
              ))
            )}
          </TabsContent>

          {/* PREVIOUS */}
          <TabsContent value="previous" className="pt-3 space-y-2 max-h-[60vh] overflow-y-auto">
            {prevTrips.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No previous events.</p>
            ) : (
              prevTrips.map((t) => (
                <button
                  key={t.id}
                  onClick={() => copyFromPrevious(t.id)}
                  disabled={busy}
                  className="w-full text-left p-3 rounded-md border border-border hover:border-accent hover:bg-accent/5 transition disabled:opacity-50 flex items-center justify-between"
                >
                  <span className="text-sm font-medium">{t.name}</span>
                  {t.start_date && (
                    <span className="text-xs text-muted-foreground">{t.start_date}</span>
                  )}
                </button>
              ))
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

export default CreateItineraryDialog;
