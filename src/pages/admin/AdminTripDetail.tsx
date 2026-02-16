import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plus, MapPin, Clock, Trash2, ExternalLink, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  package_type: string | null;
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
}

const CATEGORIES = ["dining", "activity", "transport", "accommodation", "other"];

const AdminTripDetail = () => {
  const { tripId } = useParams();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const emptyForm = {
    title: "", item_date: "", start_time: "", end_time: "",
    description: "", location_name: "", location_address: "",
    location_lat: "", location_lng: "", category: "activity",
    confirmation_number: "", cost: "", notes: "",
  };
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!tripId) return;
    const { data: t } = await supabase.from("trips").select("*").eq("id", tripId).maybeSingle();
    setTrip(t as Trip | null);
    const { data: i } = await supabase.from("itinerary_items").select("*").eq("trip_id", tripId).order("item_date").order("sort_order");
    setItems((i as ItineraryItem[]) || []);
  };

  useEffect(() => { fetchData(); }, [tripId]);

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("itinerary_items").insert({
      trip_id: tripId!,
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
    });
  };

  const updateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    await supabase.from("itinerary_items").update({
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
    }).eq("id", editingItem.id);
    setSaving(false);
    setEditingItem(null);
    setForm(emptyForm);
    fetchData();
  };

  const deleteItem = async (id: string) => {
    await supabase.from("itinerary_items").delete().eq("id", id);
    fetchData();
  };

  const updateStatus = async (status: string) => {
    await supabase.from("trips").update({ status: status as any }).eq("id", tripId!);
    fetchData();
  };

  const getMapsUrl = (item: ItineraryItem) => {
    if (item.location_lat && item.location_lng) {
      return `https://www.google.com/maps?q=${item.location_lat},${item.location_lng}`;
    }
    if (item.location_address) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_address)}`;
    }
    if (item.location_name) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`;
    }
    return null;
  };

  if (!trip) return <p className="text-muted-foreground">Loading…</p>;

  // Group items by date
  const grouped = items.reduce<Record<string, ItineraryItem[]>>((acc, item) => {
    const key = item.item_date || "Unscheduled";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div>
      <Link to={`/admin/clients/${trip.client_id}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Client
      </Link>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground">{trip.name}</h1>
            {trip.destination && <p className="text-sm text-muted-foreground mt-1">{trip.destination}</p>}
            {trip.start_date && <p className="text-sm text-muted-foreground">{trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}</p>}
            {trip.package_type && <p className="text-xs text-accent font-sans mt-1">{trip.package_type}</p>}
          </div>
          <select
            value={trip.status}
            onChange={(e) => updateStatus(e.target.value)}
            className="px-3 py-1.5 border border-input rounded-sm text-sm bg-background font-sans"
          >
            {["inquiry", "booked", "planning", "confirmed", "in_progress", "completed", "cancelled"].map((s) => (
              <option key={s} value={s}>{s.replace("_", " ")}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground">Itinerary</h2>
        <Button size="sm" onClick={() => setShowAdd(true)} className="gap-2">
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
                  return (
                    <div key={item.id} className="bg-background border border-border rounded-sm p-4 flex items-start gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {item.category}
                          </span>
                          {item.start_time && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {item.start_time.slice(0, 5)}{item.end_time ? ` – ${item.end_time.slice(0, 5)}` : ""}
                            </span>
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
                        <button onClick={() => deleteItem(item.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminTripDetail;
