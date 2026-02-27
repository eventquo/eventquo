import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, Clock, MapPin, Trash2, Pencil, GripVertical, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  vendor_type: string;
}

interface ItineraryBlock {
  id: string;
  trip_id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  item_date: string | null;
  location_vendor_id: string | null;
  location_name: string | null;
  sort_order: number;
}

interface BlockEvent {
  id: string;
  block_id: string;
  vendor_id: string | null;
  title: string;
  description: string | null;
  start_time: string | null;
  sort_order: number;
  cost: number | null;
  notes: string | null;
  confirmation_number: string | null;
}

interface Props {
  tripId: string;
  tripStartDate: string | null;
  tripEndDate: string | null;
}

const ItineraryBlocksSection = ({ tripId, tripStartDate, tripEndDate }: Props) => {
  const { user } = useAuth();
  const [blocks, setBlocks] = useState<ItineraryBlock[]>([]);
  const [events, setEvents] = useState<Record<string, BlockEvent[]>>({});
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);

  // Block form
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ItineraryBlock | null>(null);
  const [blockForm, setBlockForm] = useState({ title: "", start_time: "", end_time: "", item_date: "", location_vendor_id: "", location_name: "" });

  // Event form
  const [showEventForm, setShowEventForm] = useState<string | null>(null); // block_id
  const [editingEvent, setEditingEvent] = useState<BlockEvent | null>(null);
  const [eventForm, setEventForm] = useState({ title: "", start_time: "", vendor_id: "", description: "", cost: "", notes: "", confirmation_number: "" });

  const [saving, setSaving] = useState(false);
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(new Set());

  const isSingleDay = tripStartDate && (!tripEndDate || tripStartDate === tripEndDate);
  const isMultiDay = tripStartDate && tripEndDate && tripStartDate !== tripEndDate;

  const locationVendors = vendors.filter(v => v.vendor_type === "location");
  const serviceVendors = vendors.filter(v => v.vendor_type === "service");

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: b }, { data: v }] = await Promise.all([
      supabase.from("itinerary_blocks" as any).select("*").eq("trip_id", tripId).order("start_time"),
      supabase.from("vendors").select("id, name, category, vendor_type").order("name"),
    ]);
    const blockData = (b as unknown as ItineraryBlock[]) || [];
    setBlocks(blockData);
    setVendors((v as unknown as Vendor[]) || []);

    // Fetch events for all blocks
    if (blockData.length > 0) {
      const blockIds = blockData.map(bl => bl.id);
      const { data: ev } = await (supabase.from("block_events" as any).select("*").in("block_id", blockIds).order("start_time") as any);
      const evMap: Record<string, BlockEvent[]> = {};
      ((ev as BlockEvent[]) || []).forEach(e => {
        if (!evMap[e.block_id]) evMap[e.block_id] = [];
        evMap[e.block_id].push(e);
      });
      setEvents(evMap);
    } else {
      setEvents({});
    }
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  // Block CRUD
  const resetBlockForm = () => setBlockForm({ title: "", start_time: "", end_time: "", item_date: "", location_vendor_id: "", location_name: "" });

  const openAddBlock = () => {
    resetBlockForm();
    setEditingBlock(null);
    setShowBlockForm(true);
  };

  const openEditBlock = (block: ItineraryBlock) => {
    setEditingBlock(block);
    setBlockForm({
      title: block.title,
      start_time: block.start_time?.slice(0, 5) || "",
      end_time: block.end_time?.slice(0, 5) || "",
      item_date: block.item_date || "",
      location_vendor_id: block.location_vendor_id || "",
      location_name: block.location_name || "",
    });
    setShowBlockForm(true);
  };

  const saveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: blockForm.title.trim(),
      start_time: blockForm.start_time || null,
      end_time: blockForm.end_time || null,
      item_date: blockForm.item_date || (isSingleDay ? tripStartDate : null),
      location_vendor_id: blockForm.location_vendor_id || null,
      location_name: blockForm.location_name.trim() || (blockForm.location_vendor_id ? vendors.find(v => v.id === blockForm.location_vendor_id)?.name || null : null),
    };

    if (editingBlock) {
      await (supabase.from("itinerary_blocks" as any) as any).update(payload).eq("id", editingBlock.id);
      toast.success("Block updated");
    } else {
      await (supabase.from("itinerary_blocks" as any) as any).insert({ ...payload, trip_id: tripId, sort_order: blocks.length });
      toast.success("Block added");
    }
    setSaving(false);
    setShowBlockForm(false);
    resetBlockForm();
    setEditingBlock(null);
    fetchAll();
  };

  const deleteBlock = async (id: string) => {
    if (!window.confirm("Delete this time block and all its events?")) return;
    await (supabase.from("itinerary_blocks" as any) as any).delete().eq("id", id);
    toast.success("Block deleted");
    fetchAll();
  };

  // Event CRUD
  const resetEventForm = () => setEventForm({ title: "", start_time: "", vendor_id: "", description: "", cost: "", notes: "", confirmation_number: "" });

  const openAddEvent = (blockId: string) => {
    resetEventForm();
    setEditingEvent(null);
    setShowEventForm(blockId);
  };

  const openEditEvent = (ev: BlockEvent) => {
    setEditingEvent(ev);
    setEventForm({
      title: ev.title,
      start_time: ev.start_time?.slice(0, 5) || "",
      vendor_id: ev.vendor_id || "",
      description: ev.description || "",
      cost: ev.cost?.toString() || "",
      notes: ev.notes || "",
      confirmation_number: ev.confirmation_number || "",
    });
    setShowEventForm(ev.block_id);
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEventForm) return;
    setSaving(true);
    const payload = {
      title: eventForm.title.trim(),
      start_time: eventForm.start_time || null,
      vendor_id: eventForm.vendor_id || null,
      description: eventForm.description.trim() || null,
      cost: eventForm.cost ? parseFloat(eventForm.cost) : null,
      notes: eventForm.notes.trim() || null,
      confirmation_number: eventForm.confirmation_number.trim() || null,
    };

    if (editingEvent) {
      await (supabase.from("block_events" as any) as any).update(payload).eq("id", editingEvent.id);
      toast.success("Event updated");
    } else {
      const blockEvents = events[showEventForm] || [];
      await (supabase.from("block_events" as any) as any).insert({ ...payload, block_id: showEventForm, sort_order: blockEvents.length });
      toast.success("Event added");
    }
    setSaving(false);
    setShowEventForm(null);
    resetEventForm();
    setEditingEvent(null);
    fetchAll();
  };

  const deleteEvent = async (id: string) => {
    await (supabase.from("block_events" as any) as any).delete().eq("id", id);
    toast.success("Event deleted");
    fetchAll();
  };

  const toggleCollapse = (blockId: string) => {
    setCollapsedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId); else next.add(blockId);
      return next;
    });
  };

  const getLocationName = (block: ItineraryBlock) => {
    if (block.location_vendor_id) {
      return vendors.find(v => v.id === block.location_vendor_id)?.name || block.location_name || null;
    }
    return block.location_name || null;
  };

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Clock className="w-4 h-4 text-accent" />
          </span>
          Day Planner
        </h2>
        <Button size="sm" onClick={openAddBlock} className="gap-2">
          <Plus className="w-4 h-4" /> Add Time Block
        </Button>
      </div>

      {blocks.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground text-sm mb-2">No time blocks yet.</p>
          <p className="text-muted-foreground text-xs">Create time blocks like "Pre Ceremony", "Reception" to organize your day.</p>
          <Button size="sm" variant="outline" className="mt-4 gap-2" onClick={openAddBlock}>
            <Plus className="w-4 h-4" /> Create First Block
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {blocks.map((block) => {
            const blockEvents = events[block.id] || [];
            const locationName = getLocationName(block);
            const isCollapsed = collapsedBlocks.has(block.id);

            return (
              <div key={block.id} className="border border-border rounded-sm overflow-hidden">
                {/* Block Header */}
                <div className="bg-primary/5 border-b border-border px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <button onClick={() => toggleCollapse(block.id)} className="text-muted-foreground hover:text-foreground transition-colors">
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {block.start_time && (
                            <span className="text-xs font-mono font-semibold text-accent">
                              {block.start_time.slice(0, 5)}
                              {block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ""}
                            </span>
                          )}
                          <h3 className="font-sans font-semibold text-foreground uppercase tracking-wider text-sm">
                            {block.title}
                          </h3>
                        </div>
                        {locationName && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" /> {locationName}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="secondary" className="text-[10px]">
                        {blockEvents.length} event{blockEvents.length !== 1 ? "s" : ""}
                      </Badge>
                      <button onClick={() => openEditBlock(block)} className="text-muted-foreground hover:text-accent transition-colors p-1">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteBlock(block.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Block Events */}
                {!isCollapsed && (
                  <div className="divide-y divide-border">
                    {blockEvents.length === 0 ? (
                      <div className="px-4 py-3 text-center">
                        <p className="text-xs text-muted-foreground">No events in this block yet.</p>
                      </div>
                    ) : (
                      blockEvents.map((ev) => {
                        const vendorName = getVendorName(ev.vendor_id);
                        return (
                          <div key={ev.id} className="px-4 py-3 flex items-start gap-3 group hover:bg-muted/30 transition-colors">
                            <div className="flex items-center gap-2 shrink-0 mt-0.5">
                              {ev.start_time && (
                                <span className="text-xs font-mono text-muted-foreground w-12">
                                  {ev.start_time.slice(0, 5)}
                                </span>
                              )}
                              {!ev.start_time && <span className="w-12" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-sans font-medium text-foreground">{ev.title}</span>
                                {vendorName && (
                                  <Badge variant="outline" className="text-[10px] font-sans">
                                    {vendorName}
                                  </Badge>
                                )}
                              </div>
                              {ev.description && <p className="text-xs text-muted-foreground mt-0.5">{ev.description}</p>}
                              <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                                {ev.cost != null && ev.cost > 0 && (
                                  <span className="text-xs text-accent">${Number(ev.cost).toFixed(2)}</span>
                                )}
                                {ev.confirmation_number && (
                                  <span className="text-xs text-muted-foreground">Conf: {ev.confirmation_number}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => openEditEvent(ev)} className="text-muted-foreground hover:text-accent transition-colors p-1">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => deleteEvent(ev.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {/* Add Event button */}
                    <div className="px-4 py-2">
                      <button
                        onClick={() => openAddEvent(block.id)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Event
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Block Dialog */}
      <Dialog open={showBlockForm} onOpenChange={(open) => { if (!open) { setShowBlockForm(false); setEditingBlock(null); resetBlockForm(); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingBlock ? "Edit Time Block" : "Add Time Block"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveBlock} className="space-y-3">
            <Input placeholder="Block name (e.g. Pre Ceremony) *" required value={blockForm.title} onChange={(e) => setBlockForm({ ...blockForm, title: e.target.value })} />
            <div className={`grid ${isMultiDay ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
              {isMultiDay && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Date</label>
                  <Input type="date" value={blockForm.item_date} min={tripStartDate || undefined} max={tripEndDate || undefined} onChange={(e) => setBlockForm({ ...blockForm, item_date: e.target.value })} />
                </div>
              )}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
                <Input type="time" value={blockForm.start_time} onChange={(e) => setBlockForm({ ...blockForm, start_time: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                <Input type="time" value={blockForm.end_time} onChange={(e) => setBlockForm({ ...blockForm, end_time: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Location (Venue)</label>
              <Select value={blockForm.location_vendor_id} onValueChange={(v) => {
                const vid = v === "none" ? "" : v;
                if (vid) {
                  const loc = locationVendors.find(lv => lv.id === vid);
                  setBlockForm({ ...blockForm, location_vendor_id: vid, location_name: loc?.name || "" });
                } else {
                  setBlockForm({ ...blockForm, location_vendor_id: "" });
                }
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Select venue (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No venue selected</SelectItem>
                  {locationVendors.map(v => (
                    <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!blockForm.location_vendor_id && (
              <Input placeholder="Or type a location name" value={blockForm.location_name} onChange={(e) => setBlockForm({ ...blockForm, location_name: e.target.value })} />
            )}
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingBlock ? "Save Changes" : "Add Block"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Event Dialog */}
      <Dialog open={!!showEventForm} onOpenChange={(open) => { if (!open) { setShowEventForm(null); setEditingEvent(null); resetEventForm(); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingEvent ? "Edit Event" : "Add Event"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEvent} className="space-y-3">
            <Input placeholder="Event title (e.g. Photographer Arrives) *" required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Time</label>
              <Input type="time" value={eventForm.start_time} onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Service Vendor</label>
              <Select value={eventForm.vendor_id} onValueChange={(v) => {
                const vid = v === "none" ? "" : v;
                if (vid) {
                  const sv = serviceVendors.find(s => s.id === vid);
                  setEventForm({ ...eventForm, vendor_id: vid, title: eventForm.title || sv?.name || "" });
                } else {
                  setEventForm({ ...eventForm, vendor_id: "" });
                }
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Select vendor (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No vendor</SelectItem>
                  {serviceVendors.map(v => (
                    <SelectItem key={v.id} value={v.id}>{v.name}{v.category ? ` (${v.category})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input placeholder="Description" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Cost" type="number" step="0.01" value={eventForm.cost} onChange={(e) => setEventForm({ ...eventForm, cost: e.target.value })} />
              <Input placeholder="Confirmation #" value={eventForm.confirmation_number} onChange={(e) => setEventForm({ ...eventForm, confirmation_number: e.target.value })} />
            </div>
            <Textarea placeholder="Notes" value={eventForm.notes} onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })} rows={2} />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingEvent ? "Save Changes" : "Add Event"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ItineraryBlocksSection;
