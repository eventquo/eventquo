import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone } from "@/lib/utils";
import { Plus, Search, Trash2, Upload, Filter, Check } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import AddClientDialog from "@/components/admin/AddClientDialog";
import CsvImportDialog from "@/components/admin/CsvImportDialog";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import BulkActionBar from "@/components/admin/BulkActionBar";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
  client_type: string;
  is_read: boolean;
  has_portal_access: boolean;
  notes: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current Contact",
  past: "Past Contact",
};

const STATIC_FILTER_FIELDS: FilterFieldConfig[] = [
  {
    key: "client_type",
    label: "Type",
    type: "select",
    options: [
      { value: "lead", label: "Lead" },
      { value: "booked", label: "Booked" },
      { value: "current", label: "Current" },
      { value: "past", label: "Past" },
    ],
  },
  { key: "name", label: "Name", type: "text", placeholder: "Search by name…" },
  { key: "email", label: "Email", type: "text", placeholder: "Search by email…" },
  { key: "phone", label: "Phone", type: "text", placeholder: "Search by phone…" },
  {
    key: "has_portal_access",
    label: "Portal Access",
    type: "boolean",
  },
  {
    key: "is_read",
    label: "Read Status",
    type: "select",
    options: [
      { value: "unread", label: "Unread" },
      { value: "read", label: "Read" },
    ],
  },
  {
    key: "created_at",
    label: "Created Date",
    type: "date-range",
  },
  {
    key: "days_since_emailed",
    label: "Days Since Emailed",
    type: "text",
    placeholder: "Show contacts not emailed in X days…",
  },
];

const AdminClients = () => {
  const { user } = useAuth();
  const { canAddContact, contactCount, contactLimit, isUnlimited } = usePlanLimits();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterValues>({});
  const [loading, setLoading] = useState(true);
  const [allTags, setAllTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [contactTagMap, setContactTagMap] = useState<Record<string, string[]>>({});
  const [lastEmailMap, setLastEmailMap] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const fetchClients = async () => {
    setLoading(true);
    const [{ data }, { data: tags }, { data: ct }, { data: comms }] = await Promise.all([
      supabase
        .from("clients")
        .select("id, first_name, last_name, email, phone, created_at, client_type, is_read, has_portal_access, notes")
        .order("created_at", { ascending: false }),
      supabase.from("tags" as any).select("id, name, color").order("name") as any,
      supabase.from("contact_tags" as any).select("client_id, tag_id") as any,
      supabase.from("client_comments").select("client_id, created_at").eq("comm_type", "email").order("created_at", { ascending: false }),
    ]);
    setClients((data as Client[]) || []);
    setAllTags((tags as any[]) || []);
    const map: Record<string, string[]> = {};
    for (const row of (ct || []) as any[]) {
      if (!map[row.client_id]) map[row.client_id] = [];
      map[row.client_id].push(row.tag_id);
    }
    setContactTagMap(map);
    // Build last-email-date map (first occurrence per client since sorted desc)
    const emailMap: Record<string, string> = {};
    for (const row of (comms || []) as any[]) {
      if (!emailMap[row.client_id]) emailMap[row.client_id] = row.created_at;
    }
    setLastEmailMap(emailMap);
    setLoading(false);
  };

  const filterFields: FilterFieldConfig[] = useMemo(() => [
    ...STATIC_FILTER_FIELDS,
    ...(allTags.length > 0 ? [{
      key: "tags",
      label: "Tags",
      type: "multi-select" as const,
      options: allTags.map(t => ({ value: t.id, label: t.name })),
    }] : []),
  ], [allTags]);

  useEffect(() => { fetchClients(); }, []);

  const deleteClient = async (id: string) => {
    if (!window.confirm("Delete this contact and all associated data?")) return;
    await supabase.from("clients").delete().eq("id", id);
    fetchClients();
  };

  const bulkDelete = async () => {
    const count = selectedIds.size;
    if (!window.confirm(`Delete ${count} selected contact${count > 1 ? "s" : ""} and all associated data?`)) return;
    const ids = Array.from(selectedIds);
    for (let i = 0; i < ids.length; i += 50) {
      await supabase.from("clients").delete().in("id", ids.slice(i, i + 50));
    }
    setSelectedIds(new Set());
    toast.success(`Deleted ${count} contacts`);
    fetchClients();
  };

  const bulkMarkAsRead = async () => {
    const ids = Array.from(selectedIds);
    for (let i = 0; i < ids.length; i += 50) {
      await supabase.from("clients").update({ is_read: true }).in("id", ids.slice(i, i + 50));
    }
    setSelectedIds(new Set());
    toast.success(`Marked ${ids.length} contacts as read`);
    fetchClients();
  };

  const activeFilterCount = Object.values(filters).filter(v => v !== "" && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)).length;

  const filtered = clients.filter((c) => {
    const q = search.toLowerCase();
    if (q) {
      const matchesSearch =
        c.first_name.toLowerCase().includes(q) ||
        c.last_name.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.phone?.includes(q) ?? false);
      if (!matchesSearch) return false;
    }
    if (filters.client_type && c.client_type !== filters.client_type) return false;
    if (filters.name && !((`${c.first_name} ${c.last_name}`).toLowerCase().includes(filters.name.toLowerCase()))) return false;
    if (filters.email && !(c.email?.toLowerCase().includes(filters.email.toLowerCase()))) return false;
    if (filters.phone && !(c.phone?.includes(filters.phone))) return false;
    if (filters.has_portal_access === "true" && !c.has_portal_access) return false;
    if (filters.has_portal_access === "false" && c.has_portal_access) return false;
    if (filters.is_read === "unread" && c.is_read) return false;
    if (filters.is_read === "read" && !c.is_read) return false;
    if (filters.created_at?.from && c.created_at < filters.created_at.from) return false;
    if (filters.created_at?.to && c.created_at > filters.created_at.to + "T23:59:59") return false;
    const selectedTags: string[] = Array.isArray(filters.tags) ? filters.tags : [];
    if (selectedTags.length > 0) {
      const clientTags = contactTagMap[c.id] || [];
      if (!selectedTags.some(t => clientTags.includes(t))) return false;
    }
    // Days since emailed filter
    const daysFilter = parseInt(filters.days_since_emailed, 10);
    if (!isNaN(daysFilter) && daysFilter > 0) {
      const lastEmail = lastEmailMap[c.id];
      if (lastEmail) {
        const daysSince = Math.floor((Date.now() - new Date(lastEmail).getTime()) / (1000 * 60 * 60 * 24));
        if (daysSince < daysFilter) return false;
      }
      // If never emailed, always show (they need attention)
    }
    return true;
  });

  // Selection helpers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const allSelected = filtered.length > 0 && filtered.every(c => selectedIds.has(c.id));
  const someSelected = filtered.some(c => selectedIds.has(c.id));
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map(c => c.id)));
    }
  };

  const selectedContacts = filtered.filter(c => selectedIds.has(c.id));
  const selectedEmails = selectedContacts.map(c => c.email).filter(Boolean) as string[];
  const csvData = selectedContacts.map(c => ({
    "First Name": c.first_name,
    "Last Name": c.last_name,
    "Email": c.email || "",
    "Phone": c.phone || "",
    "Type": TYPE_LABELS[c.client_type] || c.client_type,
    "Portal Access": c.has_portal_access ? "Yes" : "No",
    "Notes": c.notes || "",
  }));

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Contacts</h1>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => setShowFilters(true)} size="sm" variant="outline" className="gap-2 relative">
            <Filter className="w-4 h-4" /> Filters
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-accent text-accent-foreground text-[10px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button onClick={() => setShowImport(true)} size="sm" variant="outline" className="hidden sm:inline-flex gap-2" disabled={!canAddContact}>
            <Upload className="w-4 h-4" /> Import CSV
          </Button>
          <Button onClick={() => setShowAdd(true)} size="sm" className="gap-2" disabled={!canAddContact}>
            <Plus className="w-4 h-4" /> {!canAddContact ? `Limit Reached (${contactCount}/${contactLimit})` : "Add Contact"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Contacts", value: clients.length },
          { label: "Leads", value: clients.filter(c => c.client_type === "lead").length },
          { label: "Booked", value: clients.filter(c => c.client_type === "booked").length },
          { label: "Portal Access", value: clients.filter(c => c.has_portal_access).length },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-2xl font-serif font-bold text-foreground">{stat.value}</p>
            <p className="text-xs text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Quick search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs text-muted-foreground font-sans">Active filters:</span>
          {filters.client_type && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full">
              Type: {TYPE_LABELS[filters.client_type] || filters.client_type}
            </span>
          )}
          {filters.name && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Name: {filters.name}
            </span>
          )}
          {filters.email && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Email: {filters.email}
            </span>
          )}
          {filters.has_portal_access && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              Portal: {filters.has_portal_access === "true" ? "Yes" : "No"}
            </span>
          )}
          {filters.is_read && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
              {filters.is_read === "unread" ? "Unread" : "Read"}
            </span>
          )}
          <button onClick={() => setFilters({})} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">
            Clear all
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No contacts found.</p>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="w-10 px-3 py-3"></th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">
                  <div className="flex items-center gap-2">
                    Name
                    <button
                      onClick={toggleSelectAll}
                      className="text-[10px] font-sans font-semibold tracking-wider uppercase text-accent hover:text-accent/80 transition-colors"
                    >
                      {allSelected ? "Deselect All" : "Select All"}
                    </button>
                  </div>
                </th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Type</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Email</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Phone</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const isSelected = selectedIds.has(c.id);
                const initials = `${c.first_name.charAt(0)}${c.last_name.charAt(0)}`.toUpperCase();
                return (
                <tr key={c.id} className={`border-b border-border last:border-0 hover:bg-muted/50 transition-colors ${!c.is_read ? "bg-accent/5" : ""} ${isSelected ? "bg-primary/5" : ""}`}>
                  <td className="px-3 py-3">
                    <button
                      onClick={() => toggleSelect(c.id)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0 ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:bg-accent/20"
                      }`}
                    >
                      {isSelected ? <Check className="w-4 h-4" /> : initials}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/admin/clients/${c.id}`} className="font-sans font-medium text-foreground hover:text-accent transition-colors flex items-center gap-2">
                      {!c.is_read && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
                      {c.first_name} {c.last_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    <span className="text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-muted rounded-full">
                      {TYPE_LABELS[c.client_type] || c.client_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.email || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{formatPhone(c.phone)}</td>
                  <td className="px-2 py-3">
                    <button onClick={() => deleteClient(c.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <BulkActionBar
        selectedCount={selectedIds.size}
        totalCount={filtered.length}
        onSelectAll={() => setSelectedIds(new Set(filtered.map(c => c.id)))}
        onClearSelection={() => setSelectedIds(new Set())}
        selectedEmails={selectedEmails}
        selectedIds={Array.from(selectedIds)}
        tags={allTags.map(t => ({ id: t.id, name: t.name, color: (t as any).color || "#6b7280" }))}
        tagConfig={{ table: "contact_tags", fkColumn: "client_id" }}
        csvData={csvData}
        csvFilename="contacts-export.csv"
        onTagsAdded={fetchClients}
        userId={user?.id || ""}
        onEmailSent={fetchClients}
        onDeleteSelected={bulkDelete}
        onMarkAsRead={bulkMarkAsRead}
      />

      <AddClientDialog open={showAdd} onOpenChange={setShowAdd} onCreated={fetchClients} />
      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchClients}
        table="clients"
        title="Import Contacts from CSV"
        fieldMappings={[
          { dbColumn: "first_name", label: "First Name", required: true },
          { dbColumn: "last_name", label: "Last Name", required: true },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "source", label: "Source" },
          { dbColumn: "notes", label: "Notes" },
        ]}
        tagConfig={{
          tagTable: "tags",
          junctionTable: "contact_tags",
          fkColumn: "client_id",
          createExtras: async () => {
            const { data } = await supabase.rpc("get_user_org_id");
            return { org_id: data as string, color: "#6b7280" };
          },
        }}
      />
      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="contacts"
        fields={filterFields}
        filters={filters}
        onFiltersChange={setFilters}
      />
    </div>
  );
};

export default AdminClients;
