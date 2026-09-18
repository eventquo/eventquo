import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import { Filter, ListChecks, Loader2, Save, Search, Sparkles, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { resolveDateRange } from "@/lib/dateRangePresets";

interface Contact {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
  client_type: string | null;
  is_read: boolean | null;
  has_portal_access: boolean | null;
  email_status: string | null;
  pipeline_stage_id: string | null;
  pipeline_stage_dates: Record<string, string> | null;
}

interface NewsletterList {
  id: string;
  name: string;
}

const FALLBACK_TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current Contact",
  past: "Past Contact",
};

const AdminNewsletterListBuilderInner = () => {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetListId = searchParams.get("listId");

  const [loading, setLoading] = useState(true);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [allTags, setAllTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [contactTagMap, setContactTagMap] = useState<Record<string, string[]>>({});
  const [lastEmailMap, setLastEmailMap] = useState<Record<string, string>>({});
  const [clientTypes, setClientTypes] = useState<{ key: string; label: string }[]>([]);
  const [pipelineStages, setPipelineStages] = useState<{ id: string; name: string; client_type_key: string }[]>([]);
  const [lists, setLists] = useState<NewsletterList[]>([]);

  const [filters, setFilters] = useState<FilterValues>({});
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [manualDeselect, setManualDeselect] = useState(false);

  const [newListName, setNewListName] = useState("");
  const [newListDesc, setNewListDesc] = useState("");
  const [saving, setSaving] = useState(false);
  const [addToListId, setAddToListId] = useState<string>(targetListId || "");
  const [adding, setAdding] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const sb: any = supabase;

    // PostgREST caps each response at 1000 rows — page through until exhausted.
    const fetchAllRows = async (build: () => any): Promise<any[]> => {
      const PAGE = 1000;
      let out: any[] = [];
      let from = 0;
      for (;;) {
        const { data, error } = await build().range(from, from + PAGE - 1);
        if (error) throw error;
        const batch = (data as any[]) || [];
        out = out.concat(batch);
        if (batch.length < PAGE) break;
        from += PAGE;
      }
      return out;
    };

    try {
      const [allContacts, tagsRes, allContactTags, typesRes, stagesRes, listsRes] = await Promise.all([
        fetchAllRows(() => sb.from("clients")
          .select("id, first_name, last_name, email, phone, created_at, client_type, is_read, has_portal_access, email_status, pipeline_stage_id, pipeline_stage_dates")
          .eq("org_id", orgId).not("email", "is", null).order("first_name").order("id")),
        sb.from("tags").select("id, name, color").eq("org_id", orgId),
        fetchAllRows(() => sb.from("contact_tags").select("client_id, tag_id").order("client_id")),
        sb.from("client_types").select("key, label").eq("org_id", orgId),
        sb.from("pipeline_stages").select("id, name, client_type_key").eq("org_id", orgId),
        sb.from("newsletter_lists").select("id, name").eq("org_id", orgId).order("name"),
      ]);
      setContacts(allContacts as any);
      setAllTags((tagsRes.data as any) || []);
      const tagMap: Record<string, string[]> = {};
      for (const row of allContactTags) {
        if (!tagMap[row.client_id]) tagMap[row.client_id] = [];
        tagMap[row.client_id].push(row.tag_id);
      }
      setContactTagMap(tagMap);
      setClientTypes(((typesRes.data as any) || []).map((t: any) => ({ key: t.key, label: t.label })));
      setPipelineStages((stagesRes.data as any) || []);
      setLists((listsRes.data as any) || []);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load contacts");
    }

    // last emailed via client_comments (best-effort, non-blocking)
    fetchAllRows(() => sb.from("client_comments").select("client_id, created_at")
      .eq("comm_type", "email").order("created_at", { ascending: false }))
      .then((rows) => {
        const m: Record<string, string> = {};
        for (const r of rows) if (!m[r.client_id]) m[r.client_id] = r.created_at;
        setLastEmailMap(m);
      })
      .catch(() => {});

    setLoading(false);
  }, [orgId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const leadTypeOptions = useMemo(
    () => clientTypes.length > 0
      ? clientTypes.map((t) => ({ value: t.key, label: t.label }))
      : Object.entries(FALLBACK_TYPE_LABELS).map(([value, label]) => ({ value, label })),
    [clientTypes]
  );

  const filterFields: FilterFieldConfig[] = useMemo(() => [
    {
      key: "pipeline_activity",
      label: "Pipeline activity",
      type: "pipeline-cascade" as const,
      group: "pipeline",
      cascade: { leadTypes: leadTypeOptions, stages: pipelineStages },
    },
    { key: "name", label: "Name", type: "text", placeholder: "Search by name…", group: "basics" },
    { key: "email", label: "Email", type: "text", placeholder: "Search by email…", group: "basics" },
    { key: "has_phone", label: "Has Phone Number", type: "boolean", group: "basics" },
    { key: "area_code", label: "Area Code", type: "text", placeholder: "e.g. 416…", group: "basics" },
    { key: "has_portal_access", label: "Portal Access", type: "boolean", group: "status" },
    {
      key: "email_status", label: "Email Status", type: "select", group: "status",
      options: [
        { value: "active", label: "Active" }, { value: "verified", label: "Verified" },
        { value: "unverified", label: "Unverified" }, { value: "bounced", label: "Bounced" },
        { value: "complained", label: "Complained" }, { value: "unsubscribed", label: "Unsubscribed" },
      ],
    },
    { key: "created_at", label: "Created Date", type: "dynamic-date", group: "engagement" },
    { key: "days_since_emailed", label: "Days Since Emailed", type: "text", placeholder: "Not emailed in X days…", group: "engagement" },
    ...(allTags.length > 0 ? [{
      key: "tags", label: "Tags", type: "searchable-multi-select" as const,
      placeholder: "Search tags…", group: "tags",
      options: allTags.map((t) => ({ value: t.id, label: t.name })),
    }] : []),
  ], [allTags, leadTypeOptions, pipelineStages]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (s) {
        const hay = `${c.first_name || ""} ${c.last_name || ""} ${c.email || ""}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      if (filters.name && !(`${c.first_name} ${c.last_name || ''}`).toLowerCase().includes(filters.name.toLowerCase())) return false;
      if (filters.email && !(c.email?.toLowerCase().includes(filters.email.toLowerCase()))) return false;
      if (filters.has_phone === "true" && !c.phone?.trim()) return false;
      if (filters.has_phone === "false" && c.phone?.trim()) return false;
      if (filters.area_code) {
        const digits = c.phone?.replace(/\D/g, "") || "";
        const areaDigits = digits.length >= 10 ? digits.slice(digits.length - 10, digits.length - 7) : digits.slice(0, 3);
        if (!areaDigits.startsWith(filters.area_code)) return false;
      }
      if (filters.has_portal_access === "true" && !c.has_portal_access) return false;
      if (filters.has_portal_access === "false" && c.has_portal_access) return false;
      if (filters.email_status && c.email_status !== filters.email_status) return false;
      if (filters.created_at?.preset) {
        const { from, to } = resolveDateRange(filters.created_at);
        const d = new Date(c.created_at);
        if (from && d < from) return false;
        if (to && d > to) return false;
      }
      const selectedTags: string[] = Array.isArray(filters.tags) ? filters.tags : [];
      if (selectedTags.length > 0) {
        const tags = contactTagMap[c.id] || [];
        if (!selectedTags.some((t) => tags.includes(t))) return false;
      }
      const daysFilter = parseInt(filters.days_since_emailed, 10);
      if (!isNaN(daysFilter) && daysFilter > 0) {
        const lastEmail = lastEmailMap[c.id];
        if (lastEmail) {
          const daysSince = Math.floor((Date.now() - new Date(lastEmail).getTime()) / (1000 * 60 * 60 * 24));
          if (daysSince < daysFilter) return false;
        }
      }
      const pa = filters.pipeline_activity;
      if (pa && (pa.client_type || (pa.stage_ids && pa.stage_ids.length > 0))) {
        if (pa.client_type && c.client_type !== pa.client_type) return false;
        const stageIds: string[] = Array.isArray(pa.stage_ids) ? pa.stage_ids : [];
        if (stageIds.length > 0) {
          const reachedMap = c.pipeline_stage_dates || {};
          const hits = stageIds.filter((id) => reachedMap[id]);
          if (hits.length === 0) return false;
          if (pa.date?.preset) {
            const { from, to } = resolveDateRange(pa.date);
            if (from || to) {
              const inWindow = hits.some((id) => {
                const d = new Date(reachedMap[id]);
                if (from && d < from) return false;
                if (to && d > to) return false;
                return true;
              });
              if (!inWindow) return false;
            }
          }
        }
      }
      return true;
    });
  }, [contacts, filters, contactTagMap, lastEmailMap, search]);

  // Auto-select all matches whenever filters change (unless user manually deselected)
  useEffect(() => {
    if (manualDeselect) return;
    setSelectedIds(new Set(filtered.map((c) => c.id)));
  }, [filtered, manualDeselect]);

  const toggleOne = (id: string) => {
    setManualDeselect(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => { setManualDeselect(false); setSelectedIds(new Set(filtered.map((c) => c.id))); };
  const clearAll = () => { setManualDeselect(true); setSelectedIds(new Set()); };

  const activeFilterCount = Object.values(filters).filter((v) =>
    v !== "" && v !== undefined && v !== null &&
    !(Array.isArray(v) && v.length === 0) &&
    !(typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => !x || (Array.isArray(x) && x.length === 0)))
  ).length;

  const insertMembers = async (listId: string) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || !orgId) return 0;
    // Insert in chunks
    const rows = ids.map((cid) => ({ list_id: listId, contact_id: cid, org_id: orgId }));
    const CHUNK = 500;
    let inserted = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      const { error } = await (supabase.from("newsletter_list_members" as any)
        .upsert(slice as any, { onConflict: "list_id,contact_id", ignoreDuplicates: true } as any) as any);
      if (error) throw error;
      inserted += slice.length;
    }
    return inserted;
  };

  const saveAsNewList = async () => {
    if (!orgId || !newListName.trim() || selectedIds.size === 0) return;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await (supabase.from("newsletter_lists" as any).insert({
        org_id: orgId,
        name: newListName.trim(),
        description: newListDesc.trim() || null,
        source_type: "filter",
        created_by: user?.id,
      } as any).select("id").single() as any);
      if (error || !data) throw error || new Error("Failed");
      await insertMembers((data as any).id);
      toast.success(`Created list with ${selectedIds.size} contacts`);
      navigate("/admin/newsletters/lists");
    } catch (e: any) {
      toast.error(e?.message || "Failed to create list");
    } finally {
      setSaving(false);
    }
  };

  const addToExisting = async () => {
    if (!addToListId || selectedIds.size === 0) return;
    setAdding(true);
    try {
      await insertMembers(addToListId);
      toast.success(`Added ${selectedIds.size} contacts to list`);
      navigate("/admin/newsletters/lists");
    } catch (e: any) {
      toast.error(e?.message || "Failed to add to list");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent">
      <AdminPageHeader
        title="Build a list from filters"
        subtitle="Filter your contacts with the same power as the CRM, then save the match as a newsletter list."
        icon={ListChecks}
        backTo="/admin/newsletters/lists"
        backLabel="Back to Lists"
      >
        <Button variant="outline" size="sm" onClick={() => setShowFilters(true)}>
          <Filter className="w-4 h-4 mr-1.5" />
          Filters {activeFilterCount > 0 && <Badge variant="secondary" className="ml-1.5 h-5 px-1.5">{activeFilterCount}</Badge>}
        </Button>
      </AdminPageHeader>

      <div className="px-3 sm:px-6 lg:px-8">
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          {/* Left: Contacts */}
          <div className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="p-3 border-b border-border flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Quick search name or email…"
                  className="pl-8 text-base"
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span><strong className="text-foreground">{selectedIds.size}</strong> selected · {filtered.length} matching · {contacts.length} total</span>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={selectAll}>Select all</Button>
                <Button variant="ghost" size="sm" onClick={clearAll}>Clear</Button>
              </div>
            </div>

            <div className="max-h-[65vh] overflow-y-auto divide-y divide-border">
              {loading ? (
                <div className="p-8 flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading contacts…</div>
              ) : filtered.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">No contacts match these filters.</div>
              ) : (
                filtered.slice(0, 500).map((c) => {
                  const checked = selectedIds.has(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/40 cursor-pointer">
                      <Checkbox checked={checked} onCheckedChange={() => toggleOne(c.id)} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{c.first_name} {c.last_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{c.email}</p>
                      </div>
                      {c.client_type && (
                        <Badge variant="outline" className="text-[10px] uppercase">{c.client_type}</Badge>
                      )}
                    </label>
                  );
                })
              )}
              {filtered.length > 500 && (
                <div className="p-3 text-xs text-muted-foreground text-center bg-muted/20">
                  Showing first 500 of {filtered.length}. All {selectedIds.size} selected contacts will be added.
                </div>
              )}
            </div>
          </div>

          {/* Right: Save panel */}
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground mb-1 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary" /> Save as new list
              </h3>
              <p className="text-xs text-muted-foreground mb-3">Creates a fresh list with the {selectedIds.size} selected contacts.</p>
              <div className="space-y-2.5">
                <div>
                  <Label className="text-xs">Name</Label>
                  <Input value={newListName} onChange={(e) => setNewListName(e.target.value)} placeholder="e.g. Verified leads – Toronto" />
                </div>
                <div>
                  <Label className="text-xs">Description</Label>
                  <Input value={newListDesc} onChange={(e) => setNewListDesc(e.target.value)} placeholder="Optional" />
                </div>
                <Button size="sm" onClick={saveAsNewList} disabled={saving || !newListName.trim() || selectedIds.size === 0} className="w-full">
                  {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
                  Create list ({selectedIds.size})
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <h3 className="text-sm font-semibold text-foreground mb-1 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-primary" /> Add to existing list
              </h3>
              <p className="text-xs text-muted-foreground mb-3">Adds the {selectedIds.size} selected contacts (skipping duplicates).</p>
              <div className="space-y-2.5">
                <Select value={addToListId} onValueChange={setAddToListId}>
                  <SelectTrigger><SelectValue placeholder="Choose a list…" /></SelectTrigger>
                  <SelectContent>
                    {lists.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={addToExisting} disabled={adding || !addToListId || selectedIds.size === 0} className="w-full">
                  {adding ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                  Add to list
                </Button>
              </div>
            </div>

            {activeFilterCount > 0 && (
              <div className="rounded-lg border border-dashed border-border p-3 flex items-start gap-2">
                <Filter className="w-4 h-4 text-muted-foreground mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{activeFilterCount}</strong> filter{activeFilterCount > 1 ? "s" : ""} active
                  </p>
                </div>
                <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => { setFilters({}); setManualDeselect(false); }}>
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="contacts"
        fields={filterFields}
        filters={filters}
        onFiltersChange={(f) => { setFilters(f); setManualDeselect(false); }}
        matchingCount={filtered.length}
      />
    </div>
  );
};

const AdminNewsletterListBuilder = () => (
  <UpgradeGate minTier="package_two" featureName="Newsletters">
    <AdminNewsletterListBuilderInner />
  </UpgradeGate>
);

export default AdminNewsletterListBuilder;
