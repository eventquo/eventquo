import { useEffect, useState, useMemo } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { formatPhone, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";
import { Plus, Search, Trash2, Star, Upload, MapPin, HandHeart, Filter, AlertTriangle, Users, Building2 } from "lucide-react";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { toast } from "sonner";
import CsvImportDialog from "@/components/admin/CsvImportDialog";
import { Badge } from "@/components/ui/badge";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";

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
  has_portal_access: boolean;
}

const AdminVendors = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const { contactCount, contactLimit, isOverContactLimit } = usePlanLimits();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterValues>({});
  const [form, setForm] = useState({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service" });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [allTags, setAllTags] = useState<{ id: string; name: string }[]>([]);
  const [vendorTagMap, setVendorTagMap] = useState<Record<string, string[]>>({});

  const fetchVendors = async () => {
    if (!orgId) return;
    setLoading(true);
    const [{ data }, { data: tags }, { data: vt }] = await Promise.all([
      supabase.from("vendors").select("*").eq("org_id", orgId).order("name"),
      supabase.from("tags" as any).select("id, name").order("name") as any,
      supabase.from("vendor_tags" as any).select("vendor_id, tag_id") as any,
    ]);
    setVendors((data as Vendor[]) || []);
    setAllTags((tags as any[]) || []);
    const map: Record<string, string[]> = {};
    for (const row of (vt || []) as any[]) {
      if (!map[row.vendor_id]) map[row.vendor_id] = [];
      map[row.vendor_id].push(row.tag_id);
    }
    setVendorTagMap(map);
    setLoading(false);
  };

  useEffect(() => { if (!orgLoading && orgId) fetchVendors(); }, [orgId, orgLoading]);

  const resetForm = () => setForm({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service" });

  const addVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("vendors").insert({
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
    } as any);
    setSaving(false);
    setShowAdd(false);
    resetForm();
    fetchVendors();
    toast.success("Vendor added");
  };

  const deleteVendor = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this vendor?")) return;
    await supabase.from("vendors").delete().eq("id", id);
    fetchVendors();
    toast.success("Vendor deleted");
  };

  // Build dynamic category options from data
  const categoryOptions = useMemo(() => {
    const cats = new Set(vendors.map((v) => v.category).filter(Boolean) as string[]);
    return Array.from(cats).sort().map(c => ({ value: c, label: c }));
  }, [vendors]);

  const filterFields: FilterFieldConfig[] = useMemo(() => [
    {
      key: "vendor_type",
      label: "Type",
      type: "select",
      options: [
        { value: "service", label: "Service" },
        { value: "location", label: "Location" },
      ],
    },
    ...(categoryOptions.length > 0 ? [{
      key: "category",
      label: "Category",
      type: "select" as const,
      options: categoryOptions,
    }] : []),
    { key: "name", label: "Name", type: "text" as const, placeholder: "Search by name…" },
    { key: "email", label: "Email", type: "text" as const, placeholder: "Search by email…" },
    { key: "phone", label: "Phone", type: "text" as const, placeholder: "Search by phone…" },
    { key: "address", label: "Address", type: "text" as const, placeholder: "Search by address…" },
    { key: "google_rating", label: "Google Rating", type: "number-range" as const },
    { key: "has_portal_access", label: "Portal Access", type: "boolean" as const },
    ...(allTags.length > 0 ? [{
      key: "tags",
      label: "Tags",
      type: "multi-select" as const,
      options: allTags.map(t => ({ value: t.id, label: t.name })),
    }] : []),
  ], [categoryOptions, allTags]);

  const activeFilterCount = Object.values(filters).filter(v => v !== "" && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && !Array.isArray(v) && !v.from && !v.to && !v.min && !v.max)).length;

  const filtered = vendors.filter((v) => {
    // Quick search
    if (search) {
      const q = search.toLowerCase();
      const matchesSearch = v.name.toLowerCase().includes(q) ||
        (v.address || "").toLowerCase().includes(q) ||
        (v.email || "").toLowerCase().includes(q);
      if (!matchesSearch) return false;
    }

    // Sidebar filters
    if (filters.vendor_type && v.vendor_type !== filters.vendor_type) return false;
    if (filters.category && v.category !== filters.category) return false;
    if (filters.name && !v.name.toLowerCase().includes(filters.name.toLowerCase())) return false;
    if (filters.email && !(v.email?.toLowerCase().includes(filters.email.toLowerCase()))) return false;
    if (filters.phone && !(v.phone?.includes(filters.phone))) return false;
    if (filters.address && !(v.address?.toLowerCase().includes(filters.address.toLowerCase()))) return false;
    if (filters.google_rating?.min && (v.google_rating === null || v.google_rating < Number(filters.google_rating.min))) return false;
    if (filters.google_rating?.max && (v.google_rating === null || v.google_rating > Number(filters.google_rating.max))) return false;
    if (filters.has_portal_access === "true" && !v.has_portal_access) return false;
    if (filters.has_portal_access === "false" && v.has_portal_access) return false;

    // Tag filter
    const selectedTags: string[] = Array.isArray(filters.tags) ? filters.tags : [];
    if (selectedTags.length > 0) {
      const vTags = vendorTagMap[v.id] || [];
      if (!selectedTags.some(t => vTags.includes(t))) return false;
    }

    return true;
  });

  return (
    <div>
      <AdminPageHeader title="Vendors">
          <Button 
            onClick={() => setShowFilters(true)} 
            size="sm" 
            variant="ghost" 
            className="gap-2 relative text-muted-foreground hover:text-foreground hover:bg-muted/50"
          >
            <Filter className="w-4 h-4" /> Filters
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button 
            onClick={() => setShowImport(true)} 
            size="sm" 
            variant="ghost" 
            className="hidden sm:inline-flex gap-2 text-muted-foreground hover:text-foreground hover:bg-muted/50" 
          >
            <Upload className="w-4 h-4" /> Import
          </Button>
          <Button 
            onClick={() => { resetForm(); setShowAdd(true); }} 
            size="sm" 
            className="gap-2 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-md hover:shadow-lg transition-all" 
          >
            <Plus className="w-4 h-4" /> {isOverContactLimit ? `Over Limit` : "Add Vendor"}
          </Button>
      </AdminPageHeader>

      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Total Vendors", value: vendors.length, icon: Users, filterKey: null, filterVal: null },
          { label: "Services", value: vendors.filter(v => v.vendor_type === "service").length, icon: HandHeart, filterKey: "vendor_type", filterVal: "service" },
          { label: "Locations", value: vendors.filter(v => v.vendor_type === "location").length, icon: Building2, filterKey: "vendor_type", filterVal: "location" },
        ].map((stat) => {
          const isActive = stat.filterKey
            ? filters[stat.filterKey] === stat.filterVal
            : !filters.vendor_type;
          return (
            <button
              key={stat.label}
              onClick={() => {
                if (stat.filterKey) {
                  if (filters[stat.filterKey] === stat.filterVal) {
                    const next = { ...filters };
                    delete next[stat.filterKey];
                    setFilters(next);
                  } else {
                    setFilters({ ...filters, [stat.filterKey]: stat.filterVal });
                  }
                } else {
                  setFilters({});
                }
              }}
              className={cn(
                "rounded-xl border bg-card p-5 text-left transition-all hover:shadow-md group",
                isActive && "border-primary/40 bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
                  <stat.icon className="w-5 h-5 text-primary-foreground" />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
              <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Quick search…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs text-muted-foreground font-sans">Active filters:</span>
          {filters.vendor_type && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full">
              Type: {filters.vendor_type}
            </span>
          )}
          {filters.category && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Category: {filters.category}
            </span>
          )}
          {filters.name && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Name: {filters.name}
            </span>
          )}
          <button onClick={() => setFilters({})} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">
            Clear all
          </button>
        </div>
      )}

      {loading ? <p className="text-muted-foreground text-sm">Loading…</p> : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No vendors found.</p>
      ) : (
        <div className="bg-background border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Name</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden sm:table-cell">Type</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Category</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Phone</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden lg:table-cell">Rating</th>
                <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground w-16"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                  <td className="px-4 py-3">
                    <Link to={`/admin/vendors/${v.id}`} className="hover:text-accent transition-colors">
                      <span className="font-sans font-medium text-foreground">{v.name}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <Badge variant={v.vendor_type === "location" ? "default" : "secondary"} className="text-[10px] gap-1">
                      {v.vendor_type === "location" ? <><MapPin className="w-3 h-3" /> Location</> : <><HandHeart className="w-3 h-3" /> Service</>}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {v.category || "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {v.phone ? formatPhone(v.phone) : "—"}
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    {v.google_rating ? (
                      <span className="flex items-center gap-1 text-foreground">
                        <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                        {v.google_rating}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={(e) => deleteVendor(v.id, e)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Vendor Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-serif">Add Vendor</DialogTitle></DialogHeader>
          <form onSubmit={addVendor} className="space-y-3">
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
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving…" : "Add Vendor"}</Button>
          </form>
        </DialogContent>
      </Dialog>
      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchVendors}
        table="vendors"
        title="Import Vendors from CSV"
        fieldMappings={[
          { dbColumn: "name", label: "Name", required: true },
          { dbColumn: "category", label: "Category" },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "website", label: "Website" },
          { dbColumn: "address", label: "Address" },
          { dbColumn: "hours", label: "Hours" },
          { dbColumn: "notes", label: "Notes" },
        ]}
        tagConfig={{
          tagTable: "tags",
          junctionTable: "vendor_tags",
          fkColumn: "vendor_id",
          createExtras: async () => {
            const { data } = await supabase.rpc("get_user_org_id");
            return { org_id: data as string, color: "#6b7280" };
          },
        }}
      />
      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="vendors"
        fields={filterFields}
        filters={filters}
        onFiltersChange={setFilters}
      />
    </div>
  );
};

export default AdminVendors;
