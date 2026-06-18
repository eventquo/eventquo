import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, X, Search, UserPlus, Lock } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOrgId } from "@/hooks/useOrgId";
import { useProjectCap } from "@/hooks/usePlanLimits";
import { useOrgPersona } from "@/hooks/useOrgPersona";
import { useBrandLabels } from "@/hooks/useEventBrand";
import { getContrastColor } from "@/lib/utils";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface EventType {
  id: string;
  name: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId?: string;
  initialDate?: string;
  initialName?: string;
  proposalId?: string;
  onCreated: (tripId?: string) => void;
}

const AddTripDialog = ({ open, onOpenChange, clientId, initialDate, initialName, proposalId, onCreated }: Props) => {
  const { orgId } = useOrgId();
  const { isAtCap, activeCount, cap } = useProjectCap();
  const { brands } = useOrgPersona();
  const brandLabels = useBrandLabels();

  const [form, setForm] = useState({ name: "", destination: "", start_date: "", end_date: "", package_type: "", event_type_id: "", brand_preset_id: "" });
  const selectedBrandId = form.brand_preset_id || brands[0]?.id;
  const selectedBrand = brands.find((b) => b.id === selectedBrandId) || brands[0];
  const selectedBrandColor = selectedBrand?.color || brands[0]?.color;
  const selectedBrandLabel = brandLabels[selectedBrandId] || selectedBrand?.name || "Brand";

  const [isMultiDay, setIsMultiDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [selectedClients, setSelectedClients] = useState<Client[]>([]);
  const [clientSearch, setClientSearch] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  

  useEffect(() => {
    if (!open) return;
    const fetchClients = async () => {
      const { data } = await supabase
        .from("clients")
        .select("id, first_name, last_name, email")
        .order("first_name");
      setClients(data || []);
    };
    fetchClients();
  }, [open]);

  useEffect(() => {
    if (!open || !orgId) return;
    const fetchTypes = async () => {
      const { data } = await (supabase.from("event_types" as any).select("id, name").eq("org_id", orgId).order("sort_order").order("name") as any);
      setEventTypes((data as any) || []);
    };
    fetchTypes();
  }, [open, orgId]);

  useEffect(() => {
    if (open && clientId && clients.length > 0) {
      const c = clients.find((cl) => cl.id === clientId);
      if (c && !selectedClients.some((s) => s.id === c.id)) {
        setSelectedClients([c]);
      }
    }
  }, [open, clientId, clients]);

  useEffect(() => {
    if (open && initialDate) {
      setForm(prev => ({ ...prev, start_date: initialDate }));
    }
    if (open && initialName) {
      setForm(prev => ({ ...prev, name: initialName }));
    }
  }, [open, initialDate, initialName]);

  const resetForm = () => {
    setForm({ name: "", destination: "", start_date: "", end_date: "", package_type: "", event_type_id: "", brand_preset_id: "" });
    setIsMultiDay(false);
    setSelectedClients([]);
    setClientSearch("");
    setShowDropdown(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedClients.length === 0) return;
    if (isAtCap) return;
    setSaving(true);

    const primaryClientId = selectedClients[0].id;
    const eventDate = form.start_date || null;

    // Conflict detection: check for existing events on the same date with booking/booked status
    if (eventDate) {
      const { data: conflicts } = await supabase
        .from("trips")
        .select("id, name, status")
        .eq("start_date", eventDate)
        .in("status", ["booking", "booked"] as any[]);
      if (conflicts && conflicts.length > 0) {
        const names = conflicts.map((c: any) => c.name).join(", ");
        const proceed = window.confirm(
          `⚠️ Double Booking Warning\n\nAnother event on this date already has a Booking or Booked status:\n• ${names}\n\nDo you still want to create this event?`
        );
        if (!proceed) {
          setSaving(false);
          return;
        }
      }
    }

    const chosenBrand = form.brand_preset_id || brands[0]?.id || null;
    const { data: trip, error } = await supabase.from("trips").insert({
      client_id: primaryClientId,
      name: form.name.trim(),
      destination: form.destination.trim() || null,
      start_date: eventDate,
      end_date: isMultiDay ? (form.end_date || null) : (eventDate),
      package_type: form.package_type || null,
      event_type_id: form.event_type_id || null,
      brand_preset_id: chosenBrand,
      status: "inquiry" as any,
    } as any).select("id").single();

    if (trip && !error) {
      const rows = selectedClients.map((c) => ({
        trip_id: trip.id,
        client_id: c.id,
      }));
      await supabase.from("trip_clients").insert(rows);

      // Stamp the source proposal with the new event id if applicable
      if (proposalId) {
        await supabase.from("proposals" as any).update({ converted_event_id: trip.id }).eq("id", proposalId);
      }
    }

    setSaving(false);
    resetForm();
    onOpenChange(false);
    onCreated(trip?.id);
  };

  const toggleClient = (client: Client) => {
    setSelectedClients((prev) =>
      prev.some((c) => c.id === client.id)
        ? prev.filter((c) => c.id !== client.id)
        : [...prev, client]
    );
    setClientSearch("");
    setShowDropdown(false);
  };

  const removeClient = (id: string) => {
    setSelectedClients((prev) => prev.filter((c) => c.id !== id));
  };

  const filteredClients = clients.filter((c) => {
    const q = clientSearch.toLowerCase();
    const name = `${c.first_name} ${c.last_name}`.toLowerCase();
    return (name.includes(q) || (c.email?.toLowerCase().includes(q) ?? false)) &&
      !selectedClients.some((s) => s.id === c.id);
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">New Event</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
            <Input placeholder="Event name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Location / Venue" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} />

            {/* One Day / Multi Day Toggle */}
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-2 block">Event Duration</label>
              <div className="flex rounded-md border border-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => { setIsMultiDay(false); setForm(f => ({ ...f, end_date: f.start_date })); }}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${!isMultiDay ? "bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                >
                  One Day
                </button>
                <button
                  type="button"
                  onClick={() => setIsMultiDay(true)}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${isMultiDay ? "bg-accent text-accent-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                >
                  Multi-Day
                </button>
              </div>
            </div>

            <div className={isMultiDay ? "grid grid-cols-2 gap-3" : ""}>
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">{isMultiDay ? "Start Date" : "Event Date"}</label>
                <Input type="date" value={form.start_date} max={isMultiDay ? (form.end_date || undefined) : undefined} onChange={(e) => setForm({ ...form, start_date: e.target.value, ...(!isMultiDay ? { end_date: e.target.value } : {}) })} />
              </div>
              {isMultiDay && (
                <div>
                  <label className="text-xs font-sans text-muted-foreground mb-1 block">End Date</label>
                  <Input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                </div>
              )}
            </div>

            {/* Multi-contact selector */}
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">
                Associated Contacts <span className="text-destructive">*</span>
              </label>

              {selectedClients.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {selectedClients.map((c) => (
                    <span key={c.id} className="inline-flex items-center gap-1 px-2.5 py-1 bg-accent text-accent-foreground text-xs font-sans rounded-full border border-accent">
                      {c.first_name} {c.last_name}
                      <button type="button" onClick={() => removeClient(c.id)} className="hover:text-destructive">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search contacts…"
                  value={clientSearch}
                  onChange={(e) => { setClientSearch(e.target.value); setShowDropdown(true); }}
                  onFocus={() => setShowDropdown(true)}
                  className="pl-9 text-sm"
                />
                {showDropdown && (
                  <div className="absolute z-50 top-full mt-1 left-0 right-0 max-h-64 overflow-y-auto bg-popover border border-border rounded-sm shadow-lg">
                    {filteredClients.length === 0 ? (
                      <p className="text-xs text-muted-foreground p-3 text-center">No contacts found</p>
                    ) : (
                      filteredClients.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleClient(c)}
                          className="w-full text-left px-3 py-2 hover:bg-muted transition-colors flex items-center gap-2"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-sans text-foreground truncate">{c.first_name} {c.last_name}</p>
                            {c.email && <p className="text-xs text-muted-foreground truncate">{c.email}</p>}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {brands.length > 1 && (
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Brand</label>
                <Select value={selectedBrandId} onValueChange={(v) => setForm({ ...form, brand_preset_id: v })}>
                  <SelectTrigger
                    className="w-full border-0"
                    style={{ backgroundColor: selectedBrandColor, color: getContrastColor(selectedBrandColor) }}
                  >
                    <SelectValue placeholder="Select brand">{selectedBrandLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {brandLabels[b.id] || b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground mt-1">Determines which event tabs and client-facing branding apply.</p>
              </div>
            )}

            {eventTypes.length > 0 && (
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Event Type</label>
                <Select value={form.event_type_id} onValueChange={(v) => setForm({ ...form, event_type_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select event type" /></SelectTrigger>
                  <SelectContent>
                    {eventTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {isAtCap && (
              <div className="rounded-md border border-accent/40 bg-accent/10 p-3 flex items-start gap-3">
                <Lock className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    Starter limit reached ({activeCount}/{cap} active projects)
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Upgrade to Professional for unlimited projects.
                  </p>
                  <Link
                    to="/admin/billing"
                    className="inline-flex items-center gap-1 mt-2 text-xs font-semibold tracking-wider uppercase text-accent hover:underline"
                  >
                    Upgrade Plan →
                  </Link>
                </div>
              </div>
            )}

            <Button type="submit" disabled={saving || selectedClients.length === 0 || isAtCap} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Create Event
            </Button>
          </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddTripDialog;
