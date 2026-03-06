import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { ArrowLeft, Pencil, Trash2, Star, MessageSquare, Globe, Phone, Mail, MapPin, Clock, HandHeart, ShieldCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import TagPicker from "@/components/admin/TagPicker";
import { useCardPreferences } from "@/hooks/useCardPreferences";
import CardVisibilityToggle from "@/components/admin/CardVisibilityToggle";

const VENDOR_CARDS = [
  { key: "vendor_header", label: "Vendor Header" },
  { key: "portal_access", label: "Portal Access" },
  { key: "contact", label: "Contact" },
  { key: "details", label: "Details" },
  { key: "communications", label: "Communications" },
];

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
  vendor_type: string;
}

interface VendorComm {
  id: string;
  comm_date: string;
  comm_type: string;
  subject: string | null;
  notes: string | null;
}

const AdminVendorDetail = () => {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service" });
  const [saving, setSaving] = useState(false);

  // Communications
  const [comms, setComms] = useState<VendorComm[]>([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commForm, setCommForm] = useState({ comm_type: "email", subject: "", notes: "" });

  const { hiddenCards, toggleCard, isVisible } = useCardPreferences("vendor_detail", VENDOR_CARDS);

  const fetchVendor = async () => {
    if (!vendorId) return;
    const { data } = await supabase.from("vendors").select("*").eq("id", vendorId).maybeSingle();
    if (data) setVendor(data as unknown as Vendor);
  };

  const fetchComms = async () => {
    if (!vendorId) return;
    const { data } = await supabase.from("vendor_communications").select("id, comm_date, comm_type, subject, notes").eq("vendor_id", vendorId).order("comm_date", { ascending: false });
    setComms((data as VendorComm[]) || []);
  };

  useEffect(() => { fetchVendor(); fetchComms(); }, [vendorId]);

  const openEdit = () => {
    if (!vendor) return;
    setForm({
      name: vendor.name,
      category: vendor.category || "",
      phone: vendor.phone || "",
      email: vendor.email || "",
      website: vendor.website || "",
      notes: vendor.notes || "",
      address: vendor.address || "",
      latitude: vendor.latitude != null ? String(vendor.latitude) : "",
      longitude: vendor.longitude != null ? String(vendor.longitude) : "",
      hours: vendor.hours || "",
      google_rating: vendor.google_rating != null ? String(vendor.google_rating) : "",
      vendor_type: vendor.vendor_type || "service",
    });
    setShowEdit(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId) return;
    setSaving(true);
    await supabase.from("vendors").update({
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
      vendor_type: form.vendor_type,
    } as any).eq("id", vendorId);
    setSaving(false);
    setShowEdit(false);
    fetchVendor();
    toast.success("Vendor updated");
  };

  const addComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId || !user) return;
    await supabase.from("vendor_communications").insert({
      vendor_id: vendorId,
      comm_type: commForm.comm_type as any,
      subject: commForm.subject.trim() || null,
      notes: commForm.notes.trim() || null,
      user_id: user.id,
    });
    setShowAddComm(false);
    setCommForm({ comm_type: "email", subject: "", notes: "" });
    fetchComms();
    toast.success("Communication logged");
  };

  const deleteComm = async (id: string) => {
    await supabase.from("vendor_communications").delete().eq("id", id);
    fetchComms();
  };

  if (!vendor) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <Link to="/admin/vendors" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Back to Vendors
        </Link>
        <CardVisibilityToggle cards={VENDOR_CARDS} hiddenCards={hiddenCards} onToggle={toggleCard} />
      </div>

      {/* Vendor Header */}
      {isVisible("vendor_header") && (
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground mb-1">{vendor.name}</h1>
            {vendor.category && (
              <span className="inline-block text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground mb-3 mr-2">
                {vendor.category}
              </span>
            )}
            <Badge variant={vendor.vendor_type === "location" ? "default" : "secondary"} className="text-xs gap-1 mb-3">
              {vendor.vendor_type === "location" ? <><MapPin className="w-3 h-3" /> Location</> : <><HandHeart className="w-3 h-3" /> Service</>}
            </Badge>
            <div className="mt-2">
              <TagPicker entityType="vendor" entityId={vendorId!} />
            </div>
            {(vendor as any).google_rating && (
              <div className="flex items-center gap-1.5 mt-1">
                <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                <span className="text-sm font-medium text-foreground">{(vendor as any).google_rating} / 5</span>
                <span className="text-xs text-muted-foreground">Google Reviews</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={openEdit} className="gap-2">
              <Pencil className="w-4 h-4" /> Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!window.confirm("Delete this vendor?")) return;
                await supabase.from("vendors").delete().eq("id", vendorId!);
                toast.success("Vendor deleted");
                navigate("/admin/vendors");
              }}
              className="gap-2 text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </Button>
          </div>
        </div>
      </div>
      )}

      {/* Vendor Portal Access Toggle */}
      {isVisible("portal_access") && (
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-accent" />
            </div>
            <div>
              <h2 className="text-sm font-sans font-semibold text-foreground">Vendor Portal Access</h2>
              <p className="text-xs text-muted-foreground">Allow this vendor to log in and view assigned events.</p>
            </div>
          </div>
          <Switch
            checked={(vendor as any).has_portal_access ?? false}
            onCheckedChange={async (checked) => {
              const { error } = await supabase
                .from("vendors")
                .update({ has_portal_access: checked } as any)
                .eq("id", vendorId!);
              if (error) {
                toast.error("Failed to update portal access");
              } else {
                toast.success(checked ? "Portal access granted" : "Portal access revoked");
                fetchVendor();
              }
            }}
          />
        </div>
      </div>
      )}

      {/* Contact & Details */}
      <div className="grid md:grid-cols-2 gap-6 mb-6">
        {isVisible("contact") && (
        <div className="bg-background border border-border rounded-sm p-6">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground mb-4">Contact</h2>
          <div className="space-y-3 text-sm">
            {vendor.phone && (
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-foreground">{formatPhone(vendor.phone)}</span>
              </div>
            )}
            {vendor.email && (
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                <a href={`mailto:${vendor.email}`} className="text-foreground hover:text-accent transition-colors">{vendor.email}</a>
              </div>
            )}
            {vendor.website && (
              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
                <a href={vendor.website} target="_blank" rel="noopener noreferrer" className="text-foreground hover:text-accent transition-colors truncate">{vendor.website}</a>
              </div>
            )}
            {!vendor.phone && !vendor.email && !vendor.website && (
              <p className="text-muted-foreground">No contact info.</p>
            )}
          </div>
        </div>
        )}

        {isVisible("details") && (
        <div className="bg-background border border-border rounded-sm p-6">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground mb-4">Details</h2>
          <div className="space-y-3 text-sm">
            {(vendor as any).address && (
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                <span className="text-foreground">{(vendor as any).address}</span>
              </div>
            )}
            {(vendor as any).hours && (
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                <span className="text-foreground">{(vendor as any).hours}</span>
              </div>
            )}
            {vendor.notes && (
              <div className="mt-3 pt-3 border-t border-border">
                <p className="text-muted-foreground whitespace-pre-wrap">{vendor.notes}</p>
              </div>
            )}
            {!(vendor as any).address && !(vendor as any).hours && !vendor.notes && (
              <p className="text-muted-foreground">No details.</p>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Communications */}
      {isVisible("communications") && (
      <div className="bg-background border border-border rounded-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><MessageSquare className="w-4 h-4 text-accent" /></span> Communications
            {comms.length > 0 && (
              <span className="bg-muted text-muted-foreground text-xs font-semibold px-2 py-0.5 rounded-full">{comms.length}</span>
            )}
          </h2>
          <Button size="sm" onClick={() => setShowAddComm(true)} className="gap-2 self-start sm:self-auto">
            <MessageSquare className="w-4 h-4" /> Log Communication
          </Button>
        </div>
        {comms.length === 0 ? (
          <p className="text-muted-foreground text-sm">No communications logged.</p>
        ) : (
          <div className="space-y-2">
            {comms.map((c) => (
              <div key={c.id} className="bg-muted rounded-sm px-4 py-3 group">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                      <span className="font-semibold uppercase tracking-widest">{c.comm_type}</span>
                      <span>{new Date(c.comm_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                    </div>
                    {c.subject && <p className="font-sans font-medium text-sm text-foreground">{c.subject}</p>}
                    {c.notes && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{c.notes}</p>}
                  </div>
                  <button onClick={() => deleteComm(c.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Edit Vendor Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-serif">Edit Vendor</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <Input placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Latitude" type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
              <Input placeholder="Longitude" type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </div>
            <Input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Vendor Type</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "service" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "service" ? "bg-accent text-accent-foreground border-accent" : "bg-background text-muted-foreground border-border"}`}>
                  <HandHeart className="w-3.5 h-3.5 inline mr-1.5" />Service
                </button>
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "location" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "location" ? "bg-accent text-accent-foreground border-accent" : "bg-background text-muted-foreground border-border"}`}>
                  <MapPin className="w-3.5 h-3.5 inline mr-1.5" />Location
                </button>
              </div>
            </div>
            <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <Input placeholder="Hours (e.g. Mon-Fri 9am-5pm)" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
            <Input placeholder="Google Reviews Rating (e.g. 4.5)" type="number" step="0.1" min="0" max="5" value={form.google_rating} onChange={(e) => setForm({ ...form, google_rating: e.target.value })} />
            <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving…" : "Save Changes"}</Button>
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

export default AdminVendorDetail;
