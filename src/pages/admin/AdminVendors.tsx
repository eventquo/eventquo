import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Trash2, ChevronDown, ChevronUp, Paperclip, MessageSquare, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  hours: string | null;
  google_rating: number | null;
}

interface VendorComm {
  id: string;
  comm_date: string;
  comm_type: string;
  subject: string | null;
  notes: string | null;
}

const AdminVendors = () => {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showAdd, setShowAdd] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "" });
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [comms, setComms] = useState<VendorComm[]>([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commForm, setCommForm] = useState({ comm_type: "email", subject: "", notes: "" });
  const [loading, setLoading] = useState(true);

  const fetchVendors = async () => {
    setLoading(true);
    const { data } = await supabase.from("vendors").select("*").order("name");
    setVendors((data as Vendor[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchVendors(); }, []);

  const toggleExpand = async (id: string) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    const { data } = await supabase.from("vendor_communications").select("id, comm_date, comm_type, subject, notes").eq("vendor_id", id).order("comm_date", { ascending: false });
    setComms((data as VendorComm[]) || []);
  };

  const resetForm = () => setForm({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "" });

  const openAdd = () => { resetForm(); setEditingVendor(null); setShowAdd(true); };

  const openEdit = (v: Vendor) => {
    setEditingVendor(v);
    setForm({
      name: v.name,
      category: v.category || "",
      phone: v.phone || "",
      email: v.email || "",
      website: v.website || "",
      notes: v.notes || "",
      address: (v as any).address || "",
      latitude: (v as any).latitude != null ? String((v as any).latitude) : "",
      longitude: (v as any).longitude != null ? String((v as any).longitude) : "",
      hours: (v as any).hours || "",
      google_rating: (v as any).google_rating != null ? String((v as any).google_rating) : "",
    });
    setShowAdd(true);
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      website: form.website.trim() || null,
      notes: form.notes.trim() || null,
      address: form.address.trim() || null,
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      hours: form.hours.trim() || null,
      google_rating: form.google_rating ? parseFloat(form.google_rating) : null,
    } as any;

    if (editingVendor) {
      await supabase.from("vendors").update(payload).eq("id", editingVendor.id);
    } else {
      await supabase.from("vendors").insert(payload);
    }
    setSaving(false);
    setShowAdd(false);
    setEditingVendor(null);
    resetForm();
    fetchVendors();
  };

  const deleteVendor = async (id: string) => {
    await supabase.from("vendors").delete().eq("id", id);
    fetchVendors();
  };

  const addComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expanded || !user) return;
    await supabase.from("vendor_communications").insert({
      vendor_id: expanded,
      comm_type: commForm.comm_type as any,
      subject: commForm.subject.trim() || null,
      notes: commForm.notes.trim() || null,
      user_id: user.id,
    });
    setShowAddComm(false);
    setCommForm({ comm_type: "email", subject: "", notes: "" });
    toggleExpand(expanded);
  };

  const categories = useMemo(() => {
    const cats = new Set(vendors.map((v) => v.category).filter(Boolean) as string[]);
    return ["all", ...Array.from(cats).sort()];
  }, [vendors]);

  const filtered = vendors.filter((v) => {
    const matchesSearch = v.name.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = categoryFilter === "all" || v.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Vendors</h1>
        <Button onClick={openAdd} size="sm" className="gap-2">
          <Plus className="w-4 h-4" /> Add Vendor
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search vendors…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
        {categories.length > 2 && (
          <div className="flex gap-1.5 flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                  categoryFilter === cat
                    ? "bg-accent text-accent-foreground border-accent"
                    : "bg-background text-muted-foreground border-border hover:border-accent/50"
                }`}
              >
                {cat === "all" ? "All" : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? <p className="text-muted-foreground text-sm">Loading…</p> : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No vendors found.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((v) => (
            <div key={v.id} className="bg-background border border-border rounded-sm overflow-hidden">
              <div className="p-4 flex items-start justify-between cursor-pointer" onClick={() => toggleExpand(v.id)}>
                <div>
                  <h3 className="font-sans font-medium text-foreground">{v.name}</h3>
                  {v.category && <span className="text-xs text-accent font-sans">{v.category}</span>}
                  <div className="text-sm text-muted-foreground mt-1 space-y-0.5">
                    {v.address && <p>{v.address}</p>}
                    {v.email && <p>{v.email}</p>}
                    {v.phone && <p>{formatPhone(v.phone)}</p>}
                    {v.website && <a href={v.website} target="_blank" rel="noopener noreferrer" className="hover:text-accent block">{v.website}</a>}
                    {v.hours && <p>Hours: {v.hours}</p>}
                    {v.google_rating && <p>⭐ {v.google_rating} / 5</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={(e) => { e.stopPropagation(); openEdit(v); }} className="text-muted-foreground hover:text-accent">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); deleteVendor(v.id); }} className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {expanded === v.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
              </div>

              {expanded === v.id && (
                <div className="border-t border-border p-4 bg-muted/30">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">Communications</h4>
                    <Button size="sm" variant="outline" onClick={() => setShowAddComm(true)} className="gap-1 text-xs">
                      <MessageSquare className="w-3 h-3" /> Add Note
                    </Button>
                  </div>
                  {comms.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No communications logged.</p>
                  ) : (
                    <div className="space-y-2">
                      {comms.map((c) => (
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
          ))}
        </div>
      )}

      {/* Add Vendor Dialog */}
      <Dialog open={showAdd} onOpenChange={(open) => { setShowAdd(open); if (!open) setEditingVendor(null); }}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-serif">{editingVendor ? "Edit Vendor" : "Add Vendor"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSaveVendor} className="space-y-3">
            <Input placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Latitude" type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
              <Input placeholder="Longitude" type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </div>
            <Input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <Input placeholder="Hours (e.g. Mon-Fri 9am-5pm)" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
            <Input placeholder="Google Reviews Rating (e.g. 4.5)" type="number" step="0.1" min="0" max="5" value={form.google_rating} onChange={(e) => setForm({ ...form, google_rating: e.target.value })} />
            <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving…" : editingVendor ? "Save Changes" : "Add Vendor"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Communication Dialog */}
      <Dialog open={showAddComm} onOpenChange={setShowAddComm}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-serif">Log Communication</DialogTitle></DialogHeader>
          <form onSubmit={addComm} className="space-y-3">
            <select value={commForm.comm_type} onChange={(e) => setCommForm({ ...commForm, comm_type: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
              <option value="email">Email</option>
              <option value="call">Call</option>
              <option value="text">Text</option>
              <option value="other">Other</option>
            </select>
            <Input placeholder="Subject" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} />
            <textarea placeholder="Notes" value={commForm.notes} onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background min-h-[100px]" />
            <Button type="submit" className="w-full">Log Communication</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminVendors;
