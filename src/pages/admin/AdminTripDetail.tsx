import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Plus, MapPin, Clock, Trash2, ExternalLink, Pencil, MessageSquare, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  package_type: string | null;
  notes: string | null;
  client_id: string;
}

interface ItineraryItem {
  id: string;
  item_date: string | null;
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  location_name: string | null;
  location_address: string | null;
  location_lat: number | null;
  location_lng: number | null;
  category: string;
  confirmation_number: string | null;
  cost: number | null;
  notes: string | null;
  sort_order: number;
  vendor_id: string | null;
}

interface Vendor {
  id: string;
  name: string;
  category: string | null;
}

interface ItemComm {
  id: string;
  comm_date: string;
  comm_type: string;
  subject: string | null;
  notes: string | null;
}

const CATEGORIES = ["dining", "activity", "transport", "accommodation", "other"];
const STATUSES = ["inquiry", "booked", "planning", "confirmed", "in_progress", "completed", "cancelled"];

const AdminTripDetail = () => {
  const { tripId } = useParams();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [showEditTrip, setShowEditTrip] = useState(false);
  const [tripForm, setTripForm] = useState({ name: "", destination: "", start_date: "", end_date: "", package_type: "", notes: "" });

  // Item communications
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [itemComms, setItemComms] = useState<ItemComm[]>([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commForm, setCommForm] = useState({ comm_type: "email", subject: "", notes: "" });

  // Vendor creation inline
  const [showNewVendor, setShowNewVendor] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");

  const emptyForm = {
    title: "", item_date: "", start_time: "", end_time: "",
    description: "", location_name: "", location_address: "",
    location_lat: "", location_lng: "", category: "activity",
    confirmation_number: "", cost: "", notes: "", vendor_id: "",
  };
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!tripId) return;
    const [{ data: t }, { data: i }, { data: v }] = await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).maybeSingle(),
      supabase.from("itinerary_items").select("*").eq("trip_id", tripId).order("item_date").order("sort_order"),
      supabase.from("vendors").select("id, name, category").order("name"),
    ]);
    setTrip(t as Trip | null);
    setItems((i as ItineraryItem[]) || []);
    setVendors((v as Vendor[]) || []);
  };

  useEffect(() => { fetchData(); }, [tripId]);

  // --- Trip edit ---
  const openEditTrip = () => {
    if (!trip) return;
    setTripForm({
      name: trip.name,
      destination: trip.destination || "",
      start_date: trip.start_date || "",
      end_date: trip.end_date || "",
      package_type: trip.package_type || "",
      notes: trip.notes || "",
    });
    setShowEditTrip(true);
  };

  const saveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId) return;
    setSaving(true);
    const { error } = await supabase.from("trips").update({
      name: tripForm.name.trim(),
      destination: tripForm.destination.trim() || null,
      start_date: tripForm.start_date || null,
      end_date: tripForm.end_date || null,
      package_type: tripForm.package_type || null,
      notes: tripForm.notes.trim() || null,
    }).eq("id", tripId);
    setSaving(false);
    if (error) { toast.error("Failed to update trip"); return; }
    toast.success("Trip updated");
    setShowEditTrip(false);
    fetchData();
  };

  const updateStatus = async (status: string) => {
    await supabase.from("trips").update({ status: status as any }).eq("id", tripId!);
    fetchData();
  };

  // --- Item add/edit ---
  const buildItemPayload = () => ({
    title: form.title.trim(),
    item_date: form.item_date || null,
    start_time: form.start_time || null,
    end_time: form.end_time || null,
    description: form.description.trim() || null,
    location_name: form.location_name.trim() || null,
    location_address: form.location_address.trim() || null,
    location_lat: form.location_lat ? parseFloat(form.location_lat) : null,
    location_lng: form.location_lng ? parseFloat(form.location_lng) : null,
    category: form.category as any,
    confirmation_number: form.confirmation_number.trim() || null,
    cost: form.cost ? parseFloat(form.cost) : null,
    notes: form.notes.trim() || null,
    vendor_id: form.vendor_id || null,
  });

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("itinerary_items").insert({
      trip_id: tripId!,
      ...buildItemPayload(),
      sort_order: items.length,
    });
    setSaving(false);
    setShowAdd(false);
    setForm(emptyForm);
    fetchData();
  };

  const openEdit = (item: ItineraryItem) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      item_date: item.item_date || "",
      start_time: item.start_time?.slice(0, 5) || "",
      end_time: item.end_time?.slice(0, 5) || "",
      description: item.description || "",
      location_name: item.location_name || "",
      location_address: item.location_address || "",
      location_lat: item.location_lat?.toString() || "",
      location_lng: item.location_lng?.toString() || "",
      category: item.category,
      confirmation_number: item.confirmation_number || "",
      cost: item.cost?.toString() || "",
      notes: item.notes || "",
      vendor_id: item.vendor_id || "",
    });
  };

  const updateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    await supabase.from("itinerary_items").update(buildItemPayload()).eq("id", editingItem.id);
    setSaving(false);
    setEditingItem(null);
    setForm(emptyForm);
    fetchData();
  };

  const deleteItem = async (id: string) => {
    await supabase.from("itinerary_items").delete().eq("id", id);
    fetchData();
  };

  // --- Vendor quick-add ---
  const createVendorInline = async () => {
    if (!newVendorName.trim()) return;
    setSaving(true);
    const { data } = await supabase.from("vendors").insert({ name: newVendorName.trim() }).select("id").single();
    setSaving(false);
    if (data) {
      setForm({ ...form, vendor_id: data.id });
      setVendors([...vendors, { id: data.id, name: newVendorName.trim(), category: null }]);
      toast.success("Vendor created");
    }
    setNewVendorName("");
    setShowNewVendor(false);
  };

  // --- Item communications ---
  const toggleItemComms = async (itemId: string) => {
    if (expandedItemId === itemId) { setExpandedItemId(null); return; }
    setExpandedItemId(itemId);
    const { data } = await supabase
      .from("itinerary_item_communications")
      .select("id, comm_date, comm_type, subject, notes")
      .eq("item_id", itemId)
      .order("comm_date", { ascending: false });
    setItemComms((data as ItemComm[]) || []);
  };

  const addItemComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expandedItemId || !user) return;
    await supabase.from("itinerary_item_communications").insert({
      item_id: expandedItemId,
      comm_type: commForm.comm_type as any,
      subject: commForm.subject.trim() || null,
      notes: commForm.notes.trim() || null,
      user_id: user.id,
    });
    setShowAddComm(false);
    setCommForm({ comm_type: "email", subject: "", notes: "" });
    toggleItemComms(expandedItemId);
  };

  // --- Maps URL ---
  const getMapsUrl = (item: ItineraryItem) => {
    if (item.location_lat && item.location_lng) return `https://www.google.com/maps?q=${item.location_lat},${item.location_lng}`;
    if (item.location_address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_address)}`;
    if (item.location_name) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`;
    return null;
  };

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  if (!trip) return <p className="text-muted-foreground">Loading…</p>;

  // Group items by date
  const grouped = items.reduce<Record<string, ItineraryItem[]>>((acc, item) => {
    const key = item.item_date || "Unscheduled";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  // Shared vendor selector component
  const VendorSelector = () => (
    <div className="space-y-2">
      <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v === "none" ? "" : v })}>
        <SelectTrigger>
          <SelectValue placeholder="Select vendor (optional)" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No vendor</SelectItem>
          {vendors.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.name}{v.category ? ` (${v.category})` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!showNewVendor ? (
        <button type="button" onClick={() => setShowNewVendor(true)} className="text-xs text-accent hover:underline">
          + Add new vendor
        </button>
      ) : (
        <div className="flex gap-2">
          <Input placeholder="Vendor name" value={newVendorName} onChange={(e) => setNewVendorName(e.target.value)} className="text-sm" />
          <Button type="button" size="sm" onClick={createVendorInline} disabled={saving}>Add</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => { setShowNewVendor(false); setNewVendorName(""); }}>Cancel</Button>
        </div>
      )}
    </div>
  );

  // Shared item form fields
  const ItemFormFields = () => (
    <>
      <Input placeholder="Title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Date</label>
          <Input type="date" value={form.item_date} onChange={(e) => setForm({ ...form, item_date: e.target.value })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Start</label>
          <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">End</label>
          <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
        </div>
      </div>
      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <VendorSelector />
      <Input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <Input placeholder="Location name" value={form.location_name} onChange={(e) => setForm({ ...form, location_name: e.target.value })} />
      <Input placeholder="Address" value={form.location_address} onChange={(e) => setForm({ ...form, location_address: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Latitude" type="number" step="any" value={form.location_lat} onChange={(e) => setForm({ ...form, location_lat: e.target.value })} />
        <Input placeholder="Longitude" type="number" step="any" value={form.location_lng} onChange={(e) => setForm({ ...form, location_lng: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Confirmation #" value={form.confirmation_number} onChange={(e) => setForm({ ...form, confirmation_number: e.target.value })} />
        <Input placeholder="Cost" type="number" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
      </div>
      <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
    </>
  );

  return (
    <div>
      <Link to={`/admin/clients/${trip.client_id}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Client
      </Link>

      {/* Trip header */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground">{trip.name}</h1>
            {trip.destination && <p className="text-sm text-muted-foreground mt-1">{trip.destination}</p>}
            {trip.start_date && <p className="text-sm text-muted-foreground">{trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}</p>}
            {trip.package_type && <p className="text-xs text-accent font-sans mt-1">{trip.package_type}</p>}
            {trip.notes && <p className="text-sm text-muted-foreground mt-2 italic">{trip.notes}</p>}
          </div>
          <div className="flex items-center gap-3">
            <select
              value={trip.status}
              onChange={(e) => updateStatus(e.target.value)}
              className="px-3 py-1.5 border border-input rounded-sm text-sm bg-background font-sans"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.replace("_", " ")}</option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={openEditTrip} className="gap-2">
              <Pencil className="w-4 h-4" /> Edit
            </Button>
          </div>
        </div>
      </div>

      {/* Itinerary */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground">Itinerary</h2>
        <Button size="sm" onClick={() => { setForm(emptyForm); setShowAdd(true); }} className="gap-2">
          <Plus className="w-4 h-4" /> Add Item
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">No itinerary items yet. Start building the schedule!</p>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dateItems]) => (
            <div key={date}>
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-3">
                {date === "Unscheduled" ? date : new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              </h3>
              <div className="space-y-2">
                {dateItems.map((item) => {
                  const mapsUrl = getMapsUrl(item);
                  const vendorName = getVendorName(item.vendor_id);
                  const isExpanded = expandedItemId === item.id;
                  return (
                    <div key={item.id} className="bg-background border border-border rounded-sm overflow-hidden">
                      <div className="p-4 flex items-start gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                              {item.category}
                            </span>
                            {item.start_time && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.start_time.slice(0, 5)}{item.end_time ? ` – ${item.end_time.slice(0, 5)}` : ""}
                              </span>
                            )}
                            {vendorName && (
                              <span className="text-xs text-accent font-sans">• {vendorName}</span>
                            )}
                          </div>
                          <h4 className="font-sans font-medium text-foreground">{item.title}</h4>
                          {item.description && <p className="text-sm text-muted-foreground mt-0.5">{item.description}</p>}
                          {item.location_name && (
                            <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                              <MapPin className="w-3 h-3" />
                              {mapsUrl ? (
                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent flex items-center gap-1">
                                  {item.location_name} <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : item.location_name}
                            </p>
                          )}
                          {item.confirmation_number && <p className="text-xs text-muted-foreground mt-1">Conf: {item.confirmation_number}</p>}
                          {item.cost && <p className="text-xs text-accent mt-0.5">${Number(item.cost).toFixed(2)}</p>}
                        </div>
                        <div className="flex flex-col gap-2">
                          <button onClick={() => openEdit(item)} className="text-muted-foreground hover:text-accent transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => toggleItemComms(item.id)} className="text-muted-foreground hover:text-accent transition-colors">
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                          </button>
                          <button onClick={() => deleteItem(item.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Item communications */}
                      {isExpanded && (
                        <div className="border-t border-border p-4 bg-muted/30">
                          <div className="flex items-center justify-between mb-3">
                            <h4 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">Communications & Notes</h4>
                            <Button size="sm" variant="outline" onClick={() => setShowAddComm(true)} className="gap-1 text-xs">
                              <Plus className="w-3 h-3" /> Add
                            </Button>
                          </div>
                          {itemComms.length === 0 ? (
                            <p className="text-sm text-muted-foreground">No communications logged for this item.</p>
                          ) : (
                            <div className="space-y-2">
                              {itemComms.map((c) => (
                                <div key={c.id} className="bg-background border border-border rounded-sm p-3">
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                                    <span className="font-semibold uppercase tracking-widest">{c.comm_type}</span>
                                    <span>{new Date(c.comm_date).toLocaleDateString()}</span>
                                  </div>
                                  {c.subject && <p className="font-sans font-medium text-sm text-foreground">{c.subject}</p>}
                                  {c.notes && <p className="text-sm text-muted-foreground mt-1">{c.notes}</p>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Item Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">Add Itinerary Item</DialogTitle>
          </DialogHeader>
          <form onSubmit={addItem} className="space-y-3">
            <ItemFormFields />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : "Add Item"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog open={!!editingItem} onOpenChange={(open) => { if (!open) { setEditingItem(null); setForm(emptyForm); } }}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Itinerary Item</DialogTitle>
          </DialogHeader>
          <form onSubmit={updateItem} className="space-y-3">
            <ItemFormFields />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Trip Dialog */}
      <Dialog open={showEditTrip} onOpenChange={setShowEditTrip}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Trip Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveTrip} className="space-y-4">
            <Input placeholder="Trip name" required value={tripForm.name} onChange={(e) => setTripForm({ ...tripForm, name: e.target.value })} />
            <Input placeholder="Destination" value={tripForm.destination} onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Start Date</label>
                <Input type="date" value={tripForm.start_date} onChange={(e) => setTripForm({ ...tripForm, start_date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">End Date</label>
                <Input type="date" value={tripForm.end_date} onChange={(e) => setTripForm({ ...tripForm, end_date: e.target.value })} />
              </div>
            </div>
            <select
              value={tripForm.package_type}
              onChange={(e) => setTripForm({ ...tripForm, package_type: e.target.value })}
              className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
            >
              <option value="">Select Package (optional)</option>
              <option value="Package 1: Custom Itinerary">Package 1: Custom Itinerary</option>
              <option value="Package 2: Done-For-You">Package 2: Done-For-You</option>
              <option value="Package 3: Big Bang Concierge">Package 3: Big Bang Concierge</option>
            </select>
            <Textarea placeholder="Notes" value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} rows={3} />
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Trip
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Item Communication Dialog */}
      <Dialog open={showAddComm} onOpenChange={setShowAddComm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Add Communication</DialogTitle>
          </DialogHeader>
          <form onSubmit={addItemComm} className="space-y-3">
            <select value={commForm.comm_type} onChange={(e) => setCommForm({ ...commForm, comm_type: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
              <option value="email">Email</option>
              <option value="call">Call</option>
              <option value="text">Text</option>
              <option value="other">Note</option>
            </select>
            <Input placeholder="Subject" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} />
            <Textarea placeholder="Notes / details" value={commForm.notes} onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })} rows={4} />
            <Button type="submit" className="w-full">Log Communication</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminTripDetail;
