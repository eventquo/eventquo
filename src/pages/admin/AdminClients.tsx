import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { formatPhone } from "@/lib/utils";
import { Plus, Search, Trash2, Upload, Filter, Check, ArrowUp, ArrowDown, Users, UserCheck, Sparkles, Shield, ShieldCheck, AlertTriangle, Building2, ChevronDown, ChevronRight, Zap, X, Loader2 } from "lucide-react";
import AiContactSearchDialog from "@/components/admin/AiContactSearchDialog";
import GravatarAvatar from "@/components/admin/GravatarAvatar";
import SectionTabBar, { type SectionTab } from "@/components/admin/SectionTabBar";
import ContactsAnalytics from "@/components/admin/analytics/ContactsAnalytics";
import ContactsActivity from "@/components/admin/activity/ContactsActivity";
import CrmSectionSettings, { type SectionDef } from "@/components/admin/CrmSectionSettings";
import { useCrmSectionLayout } from "@/hooks/useCrmSectionLayout";
import { useAuth } from "@/hooks/useAuth";
import { useIsMobile } from "@/hooks/use-mobile";

import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import AddClientDialog from "@/components/admin/AddClientDialog";
import CsvImportDialog from "@/components/admin/CsvImportDialog";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import BulkActionBar from "@/components/admin/BulkActionBar";
import TableViewSettings, { ColumnDef, GroupByOption, SortConfig, ColumnWidths } from "@/components/admin/TableViewSettings";
import { useCrmViewSettings } from "@/hooks/useCrmViewSettings";
import { useCrmListState } from "@/hooks/useCrmListState";
import { cn } from "@/lib/utils";
import { useCustomFieldFilters } from "@/hooks/useCustomFieldFilters";
import { resolveDateRange } from "@/lib/dateRangePresets";
import DeletingContactOverlay from "@/components/admin/DeletingContactOverlay";
import MergeContactsDialog from "@/components/admin/MergeContactsDialog";
import CreateVendorFromContactsDialog from "@/components/admin/CreateVendorFromContactsDialog";

interface Client {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
  client_type: string;
  is_read: boolean;
  has_portal_access: boolean;
  notes: string | null;
  company_name: string | null;
  website: string | null;
  location: string | null;
  source: string | null;
  email_status: string;
  pipeline_stage_id: string | null;
  pipeline_stage_dates: Record<string, string> | null;
}

interface ClientStatsSummary {
  total: number;
  portal: number;
  byType: Record<string, number>;
}

const FALLBACK_TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current Contact",
  past: "Past Contact",
};

const ALL_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Name", defaultVisible: true, sortable: true },
  { key: "type", label: "Type", defaultVisible: true, sortable: true },
  { key: "email", label: "Email", defaultVisible: true, sortable: true },
  { key: "phone", label: "Phone", defaultVisible: true, sortable: false },
  { key: "company", label: "Company", sortable: true },
  { key: "location", label: "Location", sortable: true },
  { key: "source", label: "Source", sortable: true },
  { key: "portal", label: "Portal Access", sortable: true },
  { key: "created", label: "Created Date", sortable: true },
];

const GROUP_BY_OPTIONS: GroupByOption[] = [
  { key: "client_type", label: "Type" },
  { key: "pipeline_stage", label: "Pipeline Stage" },
  { key: "email_status", label: "Email Status" },
  { key: "tags", label: "Tags" },
  { key: "location", label: "Location" },
  { key: "source", label: "Source" },
  { key: "has_portal_access", label: "Portal Access" },
];

const DEFAULT_VISIBLE = ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key);
const CLIENT_SELECT = "id, first_name, last_name, email, phone, created_at, client_type, is_read, has_portal_access, notes, company_name, website, location, source, email_status, pipeline_stage_id, pipeline_stage_dates";
const INITIAL_CLIENT_BATCH_SIZE = 20;
const STREAMING_CLIENT_BATCH_SIZE = 250;

const STATIC_FILTER_FIELDS: FilterFieldConfig[] = [
  { key: "name", label: "Name", type: "text", placeholder: "Search by name…", group: "basics" },
  { key: "email", label: "Email", type: "text", placeholder: "Search by email…", group: "basics" },
  { key: "has_phone", label: "Has Phone Number", type: "boolean", group: "basics" },
  { key: "area_code", label: "Area Code", type: "text", placeholder: "e.g. 416, 905…", group: "basics" },
  { key: "has_portal_access", label: "Portal Access", type: "boolean", group: "status" },
  {
    key: "is_read",
    label: "Read Status",
    type: "select",
    group: "status",
    options: [
      { value: "unread", label: "Unread" },
      { value: "read", label: "Read" },
    ],
  },
  {
    key: "email_status",
    label: "Email Status",
    type: "select",
    group: "status",
    options: [
      { value: "active", label: "Active" },
      { value: "verified", label: "Verified" },
      { value: "unverified", label: "Unverified" },
      { value: "bounced", label: "Bounced" },
      { value: "complained", label: "Complained" },
      { value: "unsubscribed", label: "Unsubscribed" },
    ],
  },
  { key: "created_at", label: "Created Date", type: "dynamic-date", group: "engagement" },
  { key: "days_since_emailed", label: "Days Since Emailed", type: "text", placeholder: "Show contacts not emailed in X days…", group: "engagement" },
];

const AdminClients = () => {
  const { orgId: myOrgId, loading: orgLoading } = useOrgId();
  const { addons } = useOrgAddons();
  const { user, role } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const isSuperAdmin = role === "super_admin";
  const overrideOrgId = isSuperAdmin ? searchParams.get("org") : null;
  const orgId = overrideOrgId || myOrgId;
  const [viewingOrgName, setViewingOrgName] = useState<string | null>(null);
  
  // Persisted list state (search, filters, section, AI search, collapsed groups, scroll)
  const {
    search, setSearch,
    filters, setFilters,
    sectionTab, setSectionTab,
    collapsedGroups, setCollapsedGroups,
    aiFilterIds, setAiFilterIds,
    aiSummary, setAiSummary,
    markEnteringDetail,
    restoreScrollIfReturning,
  } = useCrmListState<FilterValues>("contacts", { sectionTab: "main", filters: {} });

  const [clients, setClients] = useState<Client[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [mergeIds, setMergeIds] = useState<string[] | null>(null);
  const [vendorIds, setVendorIds] = useState<string[] | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isStreamingClients, setIsStreamingClients] = useState(false);
  const [loadedClientCount, setLoadedClientCount] = useState(0);
  const [hasMoreClients, setHasMoreClients] = useState(false);
  const [allClientsLoaded, setAllClientsLoaded] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsSummary, setStatsSummary] = useState<ClientStatsSummary>({ total: 0, portal: 0, byType: {} });
  const [allTags, setAllTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [contactTagMap, setContactTagMap] = useState<Record<string, string[]>>({});
  const [lastEmailMap, setLastEmailMap] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [clientTypes, setClientTypes] = useState<{ key: string; label: string; color: string }[]>([]);
  const [pipelineStages, setPipelineStages] = useState<{ id: string; name: string; client_type_key: string }[]>([]);
  const [deleteProgress, setDeleteProgress] = useState<{ current: number; total: number } | null>(null);
  const [singleDelete, setSingleDelete] = useState<{ current: number; total: number; label: string } | null>(null);
  const [showAiSearch, setShowAiSearch] = useState(false);
  const fetchRequestRef = useRef(0);
  const lastLoadedScopeRef = useRef<string | null>(null);
  const nextClientOffsetRef = useRef(0);
  const clientPagingLockRef = useRef(false);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  // View settings (auto-persisted to localStorage)
  const { visibleColumns, groupBy, sort, columnWidths, setVisibleColumns, setGroupBy, setSort, setColumnWidths } = useCrmViewSettings("contacts", DEFAULT_VISIBLE);
  const { filterFields: cfFilterFields, matchesCustomFilters } = useCustomFieldFilters("contact");

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const normalizedSearch = debouncedSearch.trim();
  const quickSearchClause = normalizedSearch
    ? [
        `first_name.ilike.%${normalizedSearch}%`,
        `last_name.ilike.%${normalizedSearch}%`,
        `email.ilike.%${normalizedSearch}%`,
        `phone.ilike.%${normalizedSearch}%`,
        `company_name.ilike.%${normalizedSearch}%`,
        `location.ilike.%${normalizedSearch}%`,
      ].join(",")
    : "id.not.is.null";

  const CONTACT_SECTIONS: SectionDef[] = [
    { key: "stat_cards", label: "Stat Cards", description: "Overview metrics at the top of the page" },
    { key: "search_bar", label: "Search & View Settings", description: "Quick search and table configuration" },
    { key: "data_table", label: "Data Table", description: "The main contacts table" },
  ];
  const { visibleSections, allSectionKeys, setVisibleSections, setSectionOrder } = useCrmSectionLayout("contacts", ["stat_cards", "search_bar", "data_table"]);

  // Column resize logic
  const resizingRef = useRef<{ key: string; startX: number; startWidth: number } | null>(null);
  const colWidthOf = useCallback((key: string, def: number) => columnWidths[key] ?? def, [columnWidths]);

  const startResize = useCallback((e: React.MouseEvent, key: string, def: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startWidth = colWidthOf(key, def);
    resizingRef.current = { key, startX: e.clientX, startWidth };
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      const delta = ev.clientX - resizingRef.current.startX;
      const newWidth = Math.max(60, resizingRef.current.startWidth + delta);
      setColumnWidths(prev => ({ ...prev, [resizingRef.current!.key]: newWidth }));
    };
    const onUp = () => {
      resizingRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [colWidthOf]);

  const fetchAllRows = useCallback(async (table: string, select: string, filters?: Record<string, string | boolean>, orderCol?: string) => {
    const pageSize = 1000;
    let offset = 0;
    let allRows: any[] = [];
    let more = true;
    while (more) {
      let q = (supabase.from(table as any) as any).select(select).range(offset, offset + pageSize - 1);
      if (filters) Object.entries(filters).forEach(([k, v]) => { q = q.eq(k, v); });
      if (orderCol) q = q.order(orderCol);
      const { data, error } = await q;
      if (error) throw error;
      const batch = data || [];
      allRows = allRows.concat(batch);
      more = batch.length === pageSize;
      offset += pageSize;
    }
    return allRows;
  }, []);

  // contact_tags / client_comments have no org_id column — they are scoped through
  // their parent client, so filter by the org's client ids in chunks.
  const fetchRowsByClientIds = useCallback(async (
    table: string,
    select: string,
    clientIds: string[],
    extraFilters?: Record<string, string>,
    orderCol?: string,
  ) => {
    const chunkSize = 200;
    const pageSize = 1000;
    const allRows: any[] = [];
    for (let i = 0; i < clientIds.length; i += chunkSize) {
      const chunk = clientIds.slice(i, i + chunkSize);
      let from = 0;
      // Paginate within each chunk — PostgREST caps a single request at 1000 rows,
      // which would silently truncate tags / email history for busy contacts.
      while (true) {
        let q = (supabase.from(table as any) as any).select(select).in("client_id", chunk);
        if (extraFilters) Object.entries(extraFilters).forEach(([k, v]) => { q = q.eq(k, v); });
        if (orderCol) q = q.order(orderCol);
        const { data, error } = await q.range(from, from + pageSize - 1);
        if (error) throw error;
        const rows = data || [];
        allRows.push(...rows);
        if (rows.length < pageSize) break;
        from += pageSize;
      }
    }
    return allRows;
  }, []);

  const fetchStatsSummary = useCallback(async (requestId: number, currentOrgId: string) => {
    setStatsLoading(true);
    try {
      const data = await fetchAllRows("clients", "client_type, has_portal_access", { org_id: currentOrgId, is_chat_guest: false });
      if (fetchRequestRef.current !== requestId) return;

      const summary = (data || []).reduce<ClientStatsSummary>((acc, row: any) => {
        acc.total += 1;
        if (row.has_portal_access) acc.portal += 1;
        if (row.client_type) acc.byType[row.client_type] = (acc.byType[row.client_type] || 0) + 1;
        return acc;
      }, { total: 0, portal: 0, byType: {} });

      setStatsSummary(summary);
    } catch (error) {
      console.warn("Contacts stats load failed", error);
    } finally {
      if (fetchRequestRef.current === requestId) setStatsLoading(false);
    }
  }, [fetchAllRows]);

  const loadMoreClients = useCallback(async () => {
    if (!orgId || clientPagingLockRef.current || !hasMoreClients) return;
    const requestId = fetchRequestRef.current;
    clientPagingLockRef.current = true;
    setIsStreamingClients(true);

    try {
      const from = nextClientOffsetRef.current;
      const { data, error } = await supabase
        .from("clients")
        .select(CLIENT_SELECT)
        .eq("org_id", orgId)
        .eq("is_chat_guest", false)
        .or(quickSearchClause)

        .order("created_at", { ascending: false })
        .range(from, from + STREAMING_CLIENT_BATCH_SIZE - 1);

      if (error) throw error;
      if (fetchRequestRef.current !== requestId) return;

      const batch = (data as Client[]) || [];
      if (batch.length === 0) {
        setHasMoreClients(false);
        setAllClientsLoaded(true);
        return;
      }

      nextClientOffsetRef.current = from + batch.length;
      setClients(prev => {
        const seen = new Set(prev.map(client => client.id));
        const merged = batch.filter(client => !seen.has(client.id));
        return prev.concat(merged);
      });
      setLoadedClientCount(prev => prev + batch.length);

      const hasMore = batch.length === STREAMING_CLIENT_BATCH_SIZE;
      setHasMoreClients(hasMore);
      setAllClientsLoaded(!hasMore);
    } catch (error) {
      console.warn("Contacts paging load failed", error);
    } finally {
      if (fetchRequestRef.current === requestId) setIsStreamingClients(false);
      clientPagingLockRef.current = false;
    }
  }, [orgId, hasMoreClients, quickSearchClause]);

  const loadAllClients = useCallback(async () => {
    if (!orgId || clientPagingLockRef.current) return;
    const requestId = fetchRequestRef.current;
    clientPagingLockRef.current = true;
    setIsStreamingClients(true);

    try {
      const pageSize = 1000;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const from = nextClientOffsetRef.current;
        const { data, error } = await supabase
          .from("clients")
          .select(CLIENT_SELECT)
          .eq("org_id", orgId)
          .eq("is_chat_guest", false)
          .or(quickSearchClause)

          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) throw error;
        if (fetchRequestRef.current !== requestId) return;

        const batch = (data as Client[]) || [];
        if (batch.length === 0) {
          setHasMoreClients(false);
          setAllClientsLoaded(true);
          break;
        }

        nextClientOffsetRef.current = from + batch.length;
        setClients(prev => {
          const seen = new Set(prev.map(client => client.id));
          const merged = batch.filter(client => !seen.has(client.id));
          return prev.concat(merged);
        });
        setLoadedClientCount(prev => prev + batch.length);

        if (batch.length < pageSize) {
          setHasMoreClients(false);
          setAllClientsLoaded(true);
          break;
        }
      }
    } catch (error) {
      console.warn("Contacts load-all failed", error);
    } finally {
      if (fetchRequestRef.current === requestId) setIsStreamingClients(false);
      clientPagingLockRef.current = false;
    }
  }, [orgId, quickSearchClause]);

  const fetchClients = useCallback(async () => {
    if (!orgId) return;
    const requestId = ++fetchRequestRef.current;
    const scopeKey = `${orgId}::${debouncedSearch.trim().toLowerCase()}`;
    const sameOrgRefresh = lastLoadedScopeRef.current === scopeKey;
    lastLoadedScopeRef.current = scopeKey;
    nextClientOffsetRef.current = 0;
    clientPagingLockRef.current = false;

    if (!sameOrgRefresh) {
      setClients([]);
      setAllTags([]);
      setContactTagMap({});
      setLastEmailMap({});
      setClientTypes([]);
      setPipelineStages([]);
      setSelectedIds(new Set());
      setLoadedClientCount(0);
      setStatsSummary({ total: 0, portal: 0, byType: {} });
    }

    setInitialLoading(!sameOrgRefresh);
    setIsStreamingClients(false);
    setHasMoreClients(false);
    setAllClientsLoaded(false);

    void fetchStatsSummary(requestId, orgId);

    try {
      const isCurrentRequest = () => fetchRequestRef.current === requestId;

      const { data, error } = await supabase
        .from("clients")
        .select(CLIENT_SELECT)
        .eq("org_id", orgId)
        .eq("is_chat_guest", false)
        .or(quickSearchClause)
        .order("created_at", { ascending: false })

        .range(0, INITIAL_CLIENT_BATCH_SIZE - 1);

      if (error) throw error;
      if (!isCurrentRequest()) return;

      const initialBatch = (data as Client[]) || [];
      nextClientOffsetRef.current = initialBatch.length;
      setClients(initialBatch);
      setLoadedClientCount(initialBatch.length);
      setHasMoreClients(initialBatch.length === INITIAL_CLIENT_BATCH_SIZE);
      setAllClientsLoaded(initialBatch.length < INITIAL_CLIENT_BATCH_SIZE);
      setInitialLoading(false);

      window.setTimeout(() => {
        void (async () => {
          try {
            const orgClientRows = await fetchAllRows("clients", "id", { org_id: orgId, is_chat_guest: false });
            const orgClientIds = (orgClientRows as any[]).map((r) => r.id);

            const [{ data: tags }, ct, { data: types }, { data: stages }] = await Promise.all([
              supabase.from("tags" as any).select("id, name, color").eq("org_id", orgId).order("name") as any,
              fetchRowsByClientIds("contact_tags", "client_id, tag_id", orgClientIds),
              supabase.from("client_types").select("key, label, color").eq("org_id", orgId).order("sort_order"),
              (supabase.from("pipeline_stages" as any).select("id, name, client_type_key").eq("org_id", orgId).order("sort_order") as any),
            ]);
            if (!isCurrentRequest()) return;

            setAllTags((tags as any[]) || []);
            setClientTypes((types as any[]) || []);
            setPipelineStages((stages as any[]) || []);
            const map: Record<string, string[]> = {};
            for (const row of (ct || []) as any[]) {
              if (!map[row.client_id]) map[row.client_id] = [];
              map[row.client_id].push(row.tag_id);
            }
            setContactTagMap(map);

            const comms = await fetchRowsByClientIds(
              "client_comments",
              "client_id, created_at",
              orgClientIds,
              { comm_type: "email" },
              "created_at",
            );
            if (!isCurrentRequest()) return;

            const emailMap: Record<string, string> = {};
            for (const row of comms as any[]) {
              emailMap[row.client_id] = row.created_at;
            }
            setLastEmailMap(emailMap);
          } catch (e) {
            console.warn("Deferred contacts related-data load failed", e);
          }
        })();
      }, 0);
    } catch (error) {
      console.error("Fetch clients error:", error);
      toast.error("Failed to load contacts");
      if (fetchRequestRef.current === requestId) {
        setInitialLoading(false);
        setIsStreamingClients(false);
        setHasMoreClients(false);
      }
    }
  }, [orgId, fetchAllRows, fetchRowsByClientIds, fetchStatsSummary, quickSearchClause]);

  const typeLabels: Record<string, string> = useMemo(() => {
    const map: Record<string, string> = { ...FALLBACK_TYPE_LABELS };
    for (const t of clientTypes) map[t.key] = t.label;
    return map;
  }, [clientTypes]);

  const leadTypeOptions = useMemo(
    () =>
      clientTypes.length > 0
        ? clientTypes.map((t) => ({ value: t.key, label: t.label }))
        : Object.entries(FALLBACK_TYPE_LABELS).map(([value, label]) => ({ value, label })),
    [clientTypes]
  );

  const filterFields: FilterFieldConfig[] = useMemo(
    () => [
      {
        key: "pipeline_activity",
        label: "Pipeline activity",
        type: "pipeline-cascade" as const,
        group: "pipeline",
        cascade: {
          leadTypes: leadTypeOptions,
          stages: pipelineStages,
        },
      },
      ...STATIC_FILTER_FIELDS,
      ...(allTags.length > 0
        ? [
            {
              key: "tags",
              label: "Tags",
              type: "searchable-multi-select" as const,
              placeholder: "Search tags…",
              group: "tags",
              options: allTags.map((t) => ({ value: t.id, label: t.name })),
            },
          ]
        : []),
      ...cfFilterFields.map((f) => ({ ...f, group: "custom" as const })),
    ],
    [allTags, leadTypeOptions, pipelineStages, cfFilterFields]
  );

  useEffect(() => { if (!orgLoading && orgId) void fetchClients(); }, [orgId, orgLoading, fetchClients]);

  useEffect(() => {
    if (!hasMoreClients || !loadMoreSentinelRef.current) return;

    const sentinel = loadMoreSentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          void loadMoreClients();
        }
      },
      { rootMargin: "400px 0px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreClients, loadMoreClients]);

  // Auto-load saved filter from URL param
  useEffect(() => {
    const filterId = searchParams.get("filter");
    if (!filterId) return;
    (async () => {
      const { data } = await supabase
        .from("saved_filters")
        .select("filters, name")
        .eq("id", filterId)
        .maybeSingle();
      if (data) {
        setFilters((data as any).filters || {});
        toast.success(`Loaded "${(data as any).name}"`);
      }
    })();
  }, [searchParams]);

  // Fetch org name when viewing another org's contacts
  useEffect(() => {
    if (!overrideOrgId) { setViewingOrgName(null); return; }
    supabase.from("organizations").select("name").eq("id", overrideOrgId).maybeSingle().then(({ data }) => {
      setViewingOrgName(data?.name || "Unknown Org");
    });
  }, [overrideOrgId]);

  const deleteClient = async (id: string) => {
    if (!window.confirm("Delete this contact and all associated data?")) return;
    const steps: Array<{ label: string; run: () => Promise<any> }> = [
      { label: "Removing flow enrollments…", run: () => (supabase.from("flow_enrollments" as any) as any).delete().eq("entity_id", id).eq("entity_type", "contact") },
      { label: "Removing event to-dos…", run: () => (supabase.from("event_todos" as any) as any).delete().eq("assigned_client_id", id) },
      { label: "Removing tags…", run: () => (supabase.from("contact_tags" as any) as any).delete().eq("client_id", id) },
      { label: "Removing lead tags…", run: () => (supabase.from("sa_client_tags" as any) as any).delete().eq("client_id", id) },
      { label: "Removing notes & comments…", run: () => (supabase.from("client_comments" as any) as any).delete().eq("client_id", id) },
      { label: "Removing chat messages…", run: () => (supabase.from("chat_messages" as any) as any).delete().eq("client_id", id) },
      { label: "Removing emails…", run: () => (supabase.from("emails" as any) as any).delete().eq("client_id", id) },
      { label: "Removing form submissions…", run: () => (supabase.from("form_submissions" as any) as any).delete().eq("client_id", id) },
      { label: "Removing payments…", run: () => (supabase.from("payments" as any) as any).delete().eq("client_id", id) },
      { label: "Removing message history…", run: () => (supabase.from("sms_log" as any) as any).delete().eq("client_id", id) },
      { label: "Removing call history…", run: () => (supabase.from("call_log" as any) as any).delete().eq("client_id", id) },
      { label: "Removing to-dos…", run: () => (supabase.from("todos" as any) as any).delete().eq("client_id", id) },
      { label: "Unlinking from events…", run: () => (supabase.from("trip_clients" as any) as any).delete().eq("client_id", id) },
      { label: "Removing owned events…", run: () => (supabase.from("trips" as any) as any).delete().eq("client_id", id) },
      { label: "Deleting contact record…", run: async () => {
          const { error } = await supabase.from("clients").delete().eq("id", id);
          if (error) throw error;
        } },
    ];
    setSingleDelete({ current: 0, total: steps.length, label: "Starting…" });
    try {
      for (let i = 0; i < steps.length; i++) {
        setSingleDelete({ current: i, total: steps.length, label: steps[i].label });
        await steps[i].run();
      }
      setSingleDelete({ current: steps.length, total: steps.length, label: "Done" });
      toast.success("Contact deleted");
      fetchClients();
    } catch (e: any) {
      console.error("Delete client error:", e);
      toast.error("Failed to delete contact: " + (e.message || "Unknown error"));
    } finally {
      setTimeout(() => setSingleDelete(null), 250);
    }
  };

  // Restore scroll position after the list finishes loading (only when returning from detail)
  useEffect(() => {
    if (!initialLoading && !isStreamingClients) restoreScrollIfReturning();
  }, [initialLoading, isStreamingClients, restoreScrollIfReturning]);


  const bulkDelete = async () => {
    const count = selectedIds.size;
    if (count === 0) return;
    if (!window.confirm(`Delete ${count} selected contact${count > 1 ? "s" : ""} and all associated data?`)) return;

    const ids = Array.from(selectedIds);
    let deleted = 0;
    let failed = 0;
    let lastClientDeleteError: string | null = null;

    setDeleteProgress({ current: 0, total: count });

    try {
      for (let i = 0; i < ids.length; i += 50) {
        const batch = ids.slice(i, i + 50);

        // Clean up flow enrollments & step runs for these contacts
        const { data: enrollments } = await (supabase.from("flow_enrollments" as any) as any)
          .select("id")
          .in("entity_id", batch);

        if (enrollments && enrollments.length > 0) {
          const enrollmentIds = enrollments.map((e: any) => e.id);

          for (let j = 0; j < enrollmentIds.length; j += 50) {
            await (supabase.from("flow_step_runs" as any) as any)
              .delete()
              .in("enrollment_id", enrollmentIds.slice(j, j + 50));
          }

          for (let j = 0; j < enrollmentIds.length; j += 50) {
            await (supabase.from("flow_enrollments" as any) as any)
              .delete()
              .in("id", enrollmentIds.slice(j, j + 50));
          }
        }

        // Remove/clear FK references that can block client deletion
        await (supabase.from("event_todos" as any) as any)
          .update({ assigned_client_id: null })
          .in("assigned_client_id", batch);

        await (supabase.from("contact_tags" as any) as any).delete().in("client_id", batch);
        await (supabase.from("sa_client_tags" as any) as any).delete().in("client_id", batch);
        await (supabase.from("client_comments" as any) as any).delete().in("client_id", batch);
        await (supabase.from("chat_messages" as any) as any).delete().in("client_id", batch);
        await (supabase.from("emails" as any) as any).delete().in("client_id", batch);
        await (supabase.from("form_submissions" as any) as any).delete().in("client_id", batch);
        await (supabase.from("payments" as any) as any).delete().in("client_id", batch);
        await (supabase.from("sms_log" as any) as any).delete().in("client_id", batch);
        await (supabase.from("call_log" as any) as any).delete().in("client_id", batch);
        await (supabase.from("todos" as any) as any).delete().in("client_id", batch);
        await (supabase.from("trip_clients" as any) as any).delete().in("client_id", batch);
        await (supabase.from("trips" as any) as any).delete().in("client_id", batch);

        const { data: deletedRows, error: clientDeleteError } = await (supabase.from("clients") as any)
          .delete()
          .in("id", batch)
          .select("id");

        const deletedThisBatch = deletedRows?.length ?? 0;
        deleted += deletedThisBatch;

        if (clientDeleteError) {
          console.error("Client batch delete error:", clientDeleteError);
          failed += batch.length;
          lastClientDeleteError = clientDeleteError.message;
        } else {
          failed += batch.length - deletedThisBatch;
        }

        setDeleteProgress({ current: Math.min(i + batch.length, count), total: count });
      }
    } finally {
      setDeleteProgress(null);
    }

    setSelectedIds(new Set());

    if (failed > 0) {
      toast.error(`Deleted ${deleted} contacts, ${failed} failed${lastClientDeleteError ? ` (${lastClientDeleteError})` : ""}`);
    } else {
      toast.success(`Deleted ${deleted} contacts`);
    }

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

  // When filters are active, ensure all contacts are loaded so filtering is accurate
  useEffect(() => {
    if (activeFilterCount > 0 && hasMoreClients && !isStreamingClients && !initialLoading) {
      void loadAllClients();
    }
  }, [activeFilterCount, hasMoreClients, isStreamingClients, initialLoading, loadAllClients]);


  const filtered = useMemo(() => {
    let result = clients.filter((c) => {
      // Legacy support: a saved filter using the old `client_type` key still works
      if (filters.client_type && c.client_type !== filters.client_type) return false;
      if (filters.name && !((`${c.first_name} ${c.last_name || ''}`).toLowerCase().includes(filters.name.toLowerCase()))) return false;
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
      if (filters.is_read === "unread" && c.is_read) return false;
      if (filters.is_read === "read" && !c.is_read) return false;
      if (filters.created_at?.preset) {
        const { from, to } = resolveDateRange(filters.created_at);
        const createdDate = new Date(c.created_at);
        if (from && createdDate < from) return false;
        if (to && createdDate > to) return false;
      }
      const selectedTags: string[] = Array.isArray(filters.tags) ? filters.tags : [];
      if (selectedTags.length > 0) {
        const clientTags = contactTagMap[c.id] || [];
        if (!selectedTags.some(t => clientTags.includes(t))) return false;
      }
      const daysFilter = parseInt(filters.days_since_emailed, 10);
      if (!isNaN(daysFilter) && daysFilter > 0) {
        const lastEmail = lastEmailMap[c.id];
        if (lastEmail) {
          const daysSince = Math.floor((Date.now() - new Date(lastEmail).getTime()) / (1000 * 60 * 60 * 24));
          if (daysSince < daysFilter) return false;
        }
      }
      if (filters.email_status && (c as any).email_status !== filters.email_status) return false;

      // Legacy pipeline_stage_id filter (older saved filters)
      const legacyStages: string[] = Array.isArray(filters.pipeline_stage_id) ? filters.pipeline_stage_id : [];
      if (legacyStages.length > 0 && !legacyStages.includes(c.pipeline_stage_id || "")) return false;

      // New cascading "pipeline activity" filter: lead type → stages → date reached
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
      if (!matchesCustomFilters(c.id, filters)) return false;
      return true;
    });

    // Apply sorting
    if (sort) {
      result = [...result].sort((a, b) => {
        let aVal: any;
        let bVal: any;
        switch (sort.key) {
          case "name":
            aVal = `${a.first_name} ${a.last_name || ''}`.toLowerCase();
            bVal = `${b.first_name} ${b.last_name || ''}`.toLowerCase();
            break;
          case "type":
            aVal = a.client_type;
            bVal = b.client_type;
            break;
          case "email":
            aVal = a.email?.toLowerCase() || "";
            bVal = b.email?.toLowerCase() || "";
            break;
          case "company":
            aVal = a.company_name?.toLowerCase() || "";
            bVal = b.company_name?.toLowerCase() || "";
            break;
          case "location":
            aVal = a.location?.toLowerCase() || "";
            bVal = b.location?.toLowerCase() || "";
            break;
          case "source":
            aVal = a.source?.toLowerCase() || "";
            bVal = b.source?.toLowerCase() || "";
            break;
          case "portal":
            aVal = a.has_portal_access ? 1 : 0;
            bVal = b.has_portal_access ? 1 : 0;
            break;
          case "created":
            aVal = a.created_at;
            bVal = b.created_at;
            break;
          default:
            return 0;
        }
        if (aVal < bVal) return sort.direction === "asc" ? -1 : 1;
        if (aVal > bVal) return sort.direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    // Apply AI search filter
    if (aiFilterIds) {
      const aiSet = new Set(aiFilterIds);
      result = result.filter(c => aiSet.has(c.id));
    }

    return result;
  }, [clients, filters, contactTagMap, lastEmailMap, sort, matchesCustomFilters, aiFilterIds]);

  // Grouping logic
  const pipelineStageMap = useMemo(() => new Map(pipelineStages.map(s => [s.id, s.name])), [pipelineStages]);

  const getGroupValue = (c: Client, key: string): string => {
    switch (key) {
      case "client_type": return typeLabels[c.client_type] || c.client_type;
      case "pipeline_stage": return c.pipeline_stage_id ? (pipelineStageMap.get(c.pipeline_stage_id) || "Unknown Stage") : "No Stage";
      case "email_status": {
        const status = (c as any).email_status || "active";
        return status === "verified" ? "Verified" : status === "active" ? "Active" : status === "unverified" ? "Unverified" : status === "bounced" ? "Bounced" : status === "complained" ? "Complained" : status;
      }
      case "location": return c.location || "No Location";
      case "source": return c.source || "No Source";
      case "has_portal_access": return c.has_portal_access ? "Portal Access" : "No Portal Access";
      default: return "Other";
    }
  };

  const groupedData = useMemo(() => {
    if (!groupBy) return null;

    // Tags require special handling: a contact can belong to multiple tags
    if (groupBy === "tags") {
      const tagNameMap = new Map(allTags.map(t => [t.id, t.name]));
      const groups: Record<string, Client[]> = {};
      for (const c of filtered) {
        const tagIds = contactTagMap[c.id] || [];
        if (tagIds.length === 0) {
          const key = "No Tags";
          if (!groups[key]) groups[key] = [];
          groups[key].push(c);
        } else {
          for (const tagId of tagIds) {
            const tagName = tagNameMap.get(tagId) || "Unknown Tag";
            if (!groups[tagName]) groups[tagName] = [];
            groups[tagName].push(c);
          }
        }
      }
      return Object.entries(groups).sort((a, b) => {
        if (a[0] === "No Tags") return 1;
        if (b[0] === "No Tags") return -1;
        return a[0].localeCompare(b[0]);
      });
    }

    const groups: Record<string, Client[]> = {};
    for (const c of filtered) {
      const key = getGroupValue(c, groupBy);
      if (!groups[key]) groups[key] = [];
      groups[key].push(c);
    }
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupBy, contactTagMap, allTags, pipelineStageMap]);

  // Selection helpers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const allSelected = filtered.length > 0 && filtered.every(c => selectedIds.has(c.id));
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(c => c.id)));
  };
  const toggleSelectGroup = (groupClients: Client[]) => {
    const groupIds = groupClients.map(c => c.id);
    const allGroupSelected = groupIds.every(id => selectedIds.has(id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allGroupSelected) {
        groupIds.forEach(id => next.delete(id));
      } else {
        groupIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const selectedContacts = filtered.filter(c => selectedIds.has(c.id));
  // Keep ids/emails/phones index-aligned so personalization tokens never
  // get paired with the wrong recipient.
  const selectedContactIds = selectedContacts.map(c => c.id);
  const selectedEmails = selectedContacts.map(c => c.email || "");
  const selectedPhones = selectedContacts.map(c => c.phone || "");
  const csvData = selectedContacts.map(c => ({
    "First Name": c.first_name, "Last Name": c.last_name || '',
    "Email": c.email || "", "Phone": c.phone || "",
    "Type": typeLabels[c.client_type] || c.client_type,
    "Company": c.company_name || "", "Location": c.location || "",
    "Source": c.source || "", "Portal Access": c.has_portal_access ? "Yes" : "No",
    "Notes": c.notes || "",
  }));

  const isCol = (key: string) => visibleColumns.includes(key);

  // Clickable header sort handler
  const handleHeaderSort = (key: string) => {
    const col = ALL_COLUMNS.find(c => c.key === key);
    if (!col?.sortable) return;
    if (sort?.key === key) {
      if (sort.direction === "asc") {
        setSort({ key, direction: "desc" });
      } else {
        setSort(null);
      }
    } else {
      setSort({ key, direction: "asc" });
    }
  };

  const renderSortIcon = (key: string) => {
    const col = ALL_COLUMNS.find(c => c.key === key);
    if (!col?.sortable) return null;
    if (sort?.key === key) {
      return sort.direction === "asc" 
        ? <ArrowUp className="w-3 h-3 text-primary" />
        : <ArrowDown className="w-3 h-3 text-primary" />;
    }
    return null;
  };

  const renderMobileCard = (c: Client) => {
    const isSelected = selectedIds.has(c.id);
    const typeConfig = clientTypes.find(t => t.key === c.client_type);
    const typeColor = typeConfig?.color || "#6b7280";
    const typeLabel = typeConfig?.label || typeLabels[c.client_type] || c.client_type;
    return (
      <div
        key={c.id}
        className={cn(
          "flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-0 active:bg-muted/60 transition-colors",
          !c.is_read && "bg-accent/5",
          isSelected && "bg-primary/5"
        )}
      >
        {isSelected ? (
          <button
            onClick={() => toggleSelect(c.id)}
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-primary text-primary-foreground"
          >
            <Check className="w-4 h-4" />
          </button>
        ) : (
          <button onClick={() => toggleSelect(c.id)} className="shrink-0">
            <GravatarAvatar
              email={c.email}
              name={`${c.first_name} ${c.last_name || ""}`}
              size={40}
              className="rounded-full"
              fallbackColor={typeColor}
              strokeColor={typeColor}
            />
          </button>
        )}
        <Link to={`/admin/clients/${c.id}`} onClick={markEnteringDetail} className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {!c.is_read && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
            <span className="font-medium text-foreground truncate text-[15px]">
              {c.first_name} {c.last_name || ''}
            </span>
            <span
              className="text-[10px] font-semibold tracking-widest uppercase px-1.5 py-px rounded-full whitespace-nowrap shrink-0"
              style={{ backgroundColor: `${typeColor}20`, color: typeColor }}
            >
              {typeLabel}
            </span>
          </div>
          {c.email && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{c.email}</p>
          )}
        </Link>
        <button onClick={() => deleteClient(c.id)} className="text-muted-foreground hover:text-destructive transition-colors shrink-0 p-2">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    );
  };

  const renderRow = (c: Client) => {
    const isSelected = selectedIds.has(c.id);
    const initials = `${c.first_name.charAt(0)}${(c.last_name || '').charAt(0)}`.toUpperCase();
    const typeConfig = clientTypes.find(t => t.key === c.client_type);
    const typeColor = typeConfig?.color || "#6b7280";
    const typeLabel = typeConfig?.label || typeLabels[c.client_type] || c.client_type;
    return (
      <tr key={c.id} className={`border-b border-border last:border-0 hover:bg-muted/50 transition-colors ${!c.is_read ? "bg-accent/5" : ""} ${isSelected ? "bg-primary/5" : ""}`}>
        <td className="px-3 py-3">
          {isSelected ? (
            <button
              onClick={() => toggleSelect(c.id)}
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold bg-primary text-primary-foreground shrink-0"
            >
              <Check className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={() => toggleSelect(c.id)} className="shrink-0">
              <GravatarAvatar
                email={c.email}
                name={`${c.first_name} ${c.last_name || ""}`}
                size={32}
                className="rounded-full"
                fallbackColor={typeColor}
                strokeColor={typeColor}
              />
            </button>
          )}
        </td>
        {isCol("name") && (
          <td className="px-4 py-3">
            <Link to={`/admin/clients/${c.id}`} onClick={markEnteringDetail} className="font-sans font-medium text-foreground hover:text-accent transition-colors flex items-center gap-2">
              {!c.is_read && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
              {c.first_name} {c.last_name || ''}
            </Link>
          </td>
        )}
        {isCol("type") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            <span 
              className="text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full"
              style={{ backgroundColor: `${typeColor}20`, color: typeColor }}
            >
              {typeLabel}
            </span>
          </td>
        )}
        {isCol("email") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            <div className="flex items-center gap-2">
              <span>{c.email || "—"}</span>
              {c.email_status === "verified" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800" title="Contact has opened an email">
                  <ShieldCheck className="w-2.5 h-2.5" /> Verified
                </span>
              )}
              {c.email_status === "unverified" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-yellow-100 text-yellow-700 border border-yellow-200 dark:bg-yellow-950/30 dark:text-yellow-400 dark:border-yellow-800" title="No emails opened — contact may be unverified">
                  <Shield className="w-2.5 h-2.5" /> Unverified
                </span>
              )}
              {c.email_status === "bounced" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-destructive/15 text-destructive border border-destructive/20" title="Email bounced">
                  <AlertTriangle className="w-2.5 h-2.5" /> Bounced
                </span>
              )}
              {c.email_status === "unsubscribed" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-orange-100 text-orange-700 border border-orange-200 dark:bg-orange-950/30 dark:text-orange-400 dark:border-orange-800" title="Unsubscribed">
                  <AlertTriangle className="w-2.5 h-2.5" /> Unsub
                </span>
              )}
              {c.email_status === "complained" && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-orange-100 text-orange-700 border border-orange-200" title="Spam complaint">
                  <AlertTriangle className="w-2.5 h-2.5" /> Spam
                </span>
              )}
            </div>
          </td>
        )}
        {isCol("phone") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell whitespace-nowrap min-w-[140px]">{formatPhone(c.phone)}</td>}
        {isCol("company") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.company_name || "—"}</td>}
        {isCol("location") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.location || "—"}</td>}
        {isCol("source") && <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{c.source || "—"}</td>}
        {isCol("portal") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
            <span className={`text-xs font-semibold ${c.has_portal_access ? "text-green-600" : "text-muted-foreground"}`}>
              {c.has_portal_access ? "Yes" : "No"}
            </span>
          </td>
        )}
        {isCol("created") && (
          <td className="px-4 py-3 text-muted-foreground hidden md:table-cell text-xs">
            {new Date(c.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </td>
        )}
        <td className="px-2 py-3">
          <button onClick={() => deleteClient(c.id)} className="text-muted-foreground hover:text-destructive transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
    );
  };

  const renderResizeHandle = (key: string, defaultWidth: number) => (
    <span
      onMouseDown={(e) => startResize(e, key, defaultWidth)}
      className="absolute right-0 top-0 h-full w-2 cursor-col-resize flex items-center justify-center group/rh hover:bg-primary/20 transition-colors"
      onClick={e => e.stopPropagation()}
    >
      <span className="w-px h-4 bg-border group-hover/rh:bg-primary transition-colors" />
    </span>
  );

  const thStyle = (key: string, defaultWidth: number, extraClass = "") => ({
    width: colWidthOf(key, defaultWidth),
    minWidth: colWidthOf(key, defaultWidth),
    maxWidth: colWidthOf(key, defaultWidth),
    position: "relative" as const,
  });

  const renderTableHeader = (groupClients?: Client[]) => {
    const scopedClients = groupClients || filtered;
    const scopedAllSelected = scopedClients.length > 0 && scopedClients.every(c => selectedIds.has(c.id));
    const handleToggle = groupClients ? () => toggleSelectGroup(groupClients) : toggleSelectAll;
    return (
    <thead>
      <tr className="border-b border-border bg-muted">
        <th className="px-3 py-3" style={{ width: 52, minWidth: 52 }}>
          <button
            onClick={handleToggle}
            title={scopedAllSelected ? "Deselect all" : "Select all"}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ml-1 ${
              scopedAllSelected ? "bg-primary text-primary-foreground" : "border-2 border-muted-foreground/30 text-muted-foreground hover:border-primary/50 hover:text-primary"
            }`}
          >
            <Check className="w-3 h-3" />
          </button>
        </th>
        {isCol("name") && (
          <th
            style={thStyle("name", 180)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground overflow-hidden", ALL_COLUMNS.find(c=>c.key==="name")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("name")}
          >
            <span className="flex items-center gap-1.5 pr-2">Name {renderSortIcon("name")}</span>
            {renderResizeHandle("name", 180)}
          </th>
        )}
        {isCol("type") && (
          <th
            style={thStyle("type", 110)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="type")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("type")}
          >
            <span className="flex items-center gap-1.5 pr-2">Type {renderSortIcon("type")}</span>
            {renderResizeHandle("type", 110)}
          </th>
        )}
        {isCol("email") && (
          <th
            style={thStyle("email", 200)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="email")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("email")}
          >
            <span className="flex items-center gap-1.5 pr-2">Email {renderSortIcon("email")}</span>
            {renderResizeHandle("email", 200)}
          </th>
        )}
        {isCol("phone") && (
          <th style={thStyle("phone", 150)} className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden">
            <span className="pr-2">Phone</span>
            {renderResizeHandle("phone", 150)}
          </th>
        )}
        {isCol("company") && (
          <th
            style={thStyle("company", 150)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="company")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("company")}
          >
            <span className="flex items-center gap-1.5 pr-2">Company {renderSortIcon("company")}</span>
            {renderResizeHandle("company", 150)}
          </th>
        )}
        {isCol("location") && (
          <th
            style={thStyle("location", 140)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="location")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("location")}
          >
            <span className="flex items-center gap-1.5 pr-2">Location {renderSortIcon("location")}</span>
            {renderResizeHandle("location", 140)}
          </th>
        )}
        {isCol("source") && (
          <th
            style={thStyle("source", 120)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="source")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("source")}
          >
            <span className="flex items-center gap-1.5 pr-2">Source {renderSortIcon("source")}</span>
            {renderResizeHandle("source", 120)}
          </th>
        )}
        {isCol("portal") && (
          <th
            style={thStyle("portal", 110)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="portal")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("portal")}
          >
            <span className="flex items-center gap-1.5 pr-2">Portal {renderSortIcon("portal")}</span>
            {renderResizeHandle("portal", 110)}
          </th>
        )}
        {isCol("created") && (
          <th
            style={thStyle("created", 130)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden", ALL_COLUMNS.find(c=>c.key==="created")?.sortable && "cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("created")}
          >
            <span className="flex items-center gap-1.5 pr-2">Created {renderSortIcon("created")}</span>
            {renderResizeHandle("created", 130)}
          </th>
        )}
        <th className="w-10"></th>
      </tr>
    </thead>
    );
  };

  return (
    <div>
      {viewingOrgName && (
        <div className="bg-accent/60 border-b border-accent px-4 py-2 flex items-center gap-2 text-sm">
          <Building2 className="w-4 h-4 text-primary" />
          <span>Viewing contacts for <strong>{viewingOrgName}</strong></span>
          <Link to="/admin/clients" className="ml-auto text-xs text-primary hover:underline">
            Back to my contacts
          </Link>
        </div>
      )}
      <AdminPageHeader
        title={viewingOrgName ? `${viewingOrgName} — Contacts` : "Your Contacts List"}
        icon={viewingOrgName ? undefined : Users}
        tabs={<SectionTabBar activeTab={sectionTab as SectionTab} onTabChange={(t) => setSectionTab(t as SectionTab)} mainLabel="Contacts" mainIcon={Users} />}
      >
        {sectionTab === "main" && <>
          <Button 
            onClick={() => setShowFilters(true)} 
            size="sm" 
            variant="ghost" 
            aria-label="Filters"
            className="gap-2 relative text-muted-foreground hover:text-foreground hover:bg-muted/50 px-2 sm:px-3"
          >
            <Filter className="w-4 h-4" /> <span className="hidden sm:inline">Filters</span>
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
            aria-label="Import"
            className="hidden sm:inline-flex gap-2 text-muted-foreground hover:text-foreground hover:bg-muted/50" 
          >
            <Upload className="w-4 h-4" /> Import
          </Button>
          <Button 
            onClick={() => setShowAdd(true)} 
            size="sm" 
            aria-label="Add Contact"
            className="gap-2 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-md hover:shadow-lg transition-all px-2 sm:px-3" 
          >
            <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Add Contact</span>
          </Button>
        </>}
      </AdminPageHeader>
      {sectionTab === "analytics" && <ContactsAnalytics />}
      {sectionTab === "activity" && <ContactsActivity />}
      {sectionTab === "settings" && (
        <CrmSectionSettings
          columns={ALL_COLUMNS}
          visibleColumns={visibleColumns}
          onVisibleColumnsChange={setVisibleColumns}
          groupByOptions={GROUP_BY_OPTIONS}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          sort={sort}
          onSortChange={setSort}
          columnWidths={columnWidths}
          onColumnWidthsChange={setColumnWidths}
          section="contacts"
          sectionDefs={CONTACT_SECTIONS}
          visibleSections={visibleSections}
          onVisibleSectionsChange={setVisibleSections}
          sectionOrder={allSectionKeys}
          onSectionOrderChange={setSectionOrder}
        />
      )}
      {sectionTab === "main" && <>

      {visibleSections.includes("stat_cards") && (

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {(() => {
          const dynamicCards = clientTypes.slice(0, 2).map((t, i) => ({
            label: t.label,
            value: statsSummary.byType[t.key] || 0,
            icon: i === 0 ? Sparkles : UserCheck,
            filterKey: "client_type",
            filterVal: t.key,
            iconBg: i === 0 ? "bg-icon-champagne" : "bg-icon-sky",
            iconColor: i === 0 ? "text-icon-taupe" : "text-primary",
          }));
          const fallbackCards = clientTypes.length === 0 ? [
            { label: "Leads", value: statsSummary.byType.lead || 0, icon: Sparkles, filterKey: "client_type", filterVal: "lead", iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
            { label: "Booked", value: statsSummary.byType.booked || 0, icon: UserCheck, filterKey: "client_type", filterVal: "booked", iconBg: "bg-icon-sky", iconColor: "text-primary" },
          ] : dynamicCards;
          const stats = [
            { label: "Total Contacts", value: statsSummary.total, icon: Users, filterKey: null as string | null, filterVal: null as string | null, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
            ...fallbackCards,
            { label: "Portal Access", value: statsSummary.portal, icon: Shield, filterKey: "has_portal_access", filterVal: "true", iconBg: "bg-icon-lavender", iconColor: "text-primary" },
          ];
          return stats;
        })().map((stat) => {
          const isActive = stat.filterKey
            ? filters[stat.filterKey] === stat.filterVal
            : !filters.client_type && !filters.has_portal_access;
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
                "rounded-xl border bg-card p-3.5 sm:p-5 text-left transition-all hover:shadow-md group",
                isActive && "border-primary/40 bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between mb-2 sm:mb-3">
                <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                  <stat.icon className={`w-4 h-4 sm:w-5 sm:h-5 ${stat.iconColor}`} />
                </div>
              </div>
              <p className="text-xl sm:text-2xl font-semibold text-foreground">{statsLoading ? <span className="inline-block h-7 w-12 rounded-md bg-muted animate-pulse align-middle" /> : stat.value}</p>
              <p className="text-[10px] sm:text-xs tracking-widest uppercase text-muted-foreground mt-0.5 sm:mt-1">{stat.label}</p>
            </button>
          );
        })}
      </div>
      )}

      {visibleSections.includes("search_bar") && (
      <div className="flex flex-row gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Quick search…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 text-[16px] sm:text-sm" />
        </div>
        <div className="hidden sm:flex">
            <TableViewSettings
              columns={ALL_COLUMNS}
              visibleColumns={visibleColumns}
              onVisibleColumnsChange={setVisibleColumns}
              groupByOptions={GROUP_BY_OPTIONS}
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              sort={sort}
              onSortChange={setSort}
              columnWidths={columnWidths}
              onColumnWidthsChange={setColumnWidths}
              section="contacts"
            />
        </div>
        <Button
          onClick={() => setShowAiSearch(true)}
          size="sm"
          className="gap-1.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-md font-semibold shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Search</span>
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/20 text-white/90 text-[10px] font-bold">
            <Zap className="w-2.5 h-2.5" />2
          </span>
        </Button>
      </div>
      )}

      {aiFilterIds && (
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/20">
          <Sparkles className="w-4 h-4 text-purple-500 shrink-0" />
          <span className="text-xs text-foreground flex-1">
            <strong>AI Search:</strong> {aiSummary || `${filtered.length} matching contact${filtered.length !== 1 ? "s" : ""}`}
          </span>
          <button
            onClick={() => { setAiFilterIds(null); setAiSummary(""); }}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs text-muted-foreground font-sans">Active filters:</span>
          {filters.client_type && (
            <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full">
              Type: {typeLabels[filters.client_type] || filters.client_type}
            </span>
          )}
          {filters.name && <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">Name: {filters.name}</span>}
          {filters.email && <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">Email: {filters.email}</span>}
          {filters.has_portal_access && <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">Portal: {filters.has_portal_access === "true" ? "Yes" : "No"}</span>}
          {filters.is_read && <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">{filters.is_read === "unread" ? "Unread" : "Read"}</span>}
          <button onClick={() => setFilters({})} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">Clear all</button>
        </div>
      )}

      {visibleSections.includes("data_table") && (
      <>
      {initialLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No contacts found.</p>
      ) : isMobile ? (
        /* ── Mobile card list ── */
        groupedData ? (
          <div className="space-y-4">
            {groupedData.map(([groupLabel, groupClients]) => {
              const isCollapsed = collapsedGroups.has(groupLabel);
              return (
                <div key={groupLabel}>
                  <button
                    onClick={() => setCollapsedGroups(prev => {
                      const next = new Set(prev);
                      next.has(groupLabel) ? next.delete(groupLabel) : next.add(groupLabel);
                      return next;
                    })}
                    className="flex items-center gap-2 mb-2 group cursor-pointer"
                  >
                    {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                    <span className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground/60">{groupLabel}</span>
                    <span className="text-xs text-muted-foreground">({groupClients.length})</span>
                  </button>
                  {!isCollapsed && (
                    <div className="bg-background border border-border rounded-xl overflow-hidden">
                      {groupClients.map(renderMobileCard)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-background border border-border rounded-xl overflow-hidden">
            {filtered.map(renderMobileCard)}
          </div>
        )
      ) : groupedData ? (
        <div className="space-y-4">
          {groupedData.map(([groupLabel, groupClients]) => {
            const isCollapsed = collapsedGroups.has(groupLabel);
            return (
              <div key={groupLabel}>
                <button
                  onClick={() => setCollapsedGroups(prev => {
                    const next = new Set(prev);
                    next.has(groupLabel) ? next.delete(groupLabel) : next.add(groupLabel);
                    return next;
                  })}
                  className="flex items-center gap-2 mb-2 group cursor-pointer"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                  <span className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground/60">{groupLabel}</span>
                  <span className="text-xs text-muted-foreground">({groupClients.length})</span>
                </button>
                {!isCollapsed && (
                  <div className="bg-background border border-border rounded-xl overflow-x-auto">
                    <table className="text-sm table-fixed" style={{ minWidth: "100%" }}>
                      {renderTableHeader(groupClients)}
                      <tbody>{groupClients.map(renderRow)}</tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-background border border-border rounded-xl overflow-x-auto">
          <table className="text-sm table-fixed" style={{ minWidth: "100%" }}>
            {renderTableHeader()}
            <tbody>{filtered.map(renderRow)}</tbody>
          </table>
        </div>
      )}
      {(isStreamingClients || hasMoreClients || !allClientsLoaded) && !initialLoading && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {isStreamingClients && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              Loaded {loadedClientCount}{statsSummary.total ? ` of ${statsSummary.total}` : ""} contacts
              {hasMoreClients ? " — scroll to load more" : allClientsLoaded ? " — all contacts loaded" : ""}
            </span>
          </div>
          <div ref={loadMoreSentinelRef} className="h-4 w-full" aria-hidden="true" />
          {hasMoreClients && !isStreamingClients && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void loadMoreClients()}>
                Load more contacts
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadAllClients()}>
                Load all contacts
              </Button>
            </div>
          )}
        </div>
      )}
      </>
      )}

      <BulkActionBar
        selectedCount={selectedIds.size}
        totalCount={filtered.length}
        onSelectAll={() => setSelectedIds(new Set(filtered.map(c => c.id)))}
        onClearSelection={() => setSelectedIds(new Set())}
        selectedEmails={selectedEmails}
        selectedIds={selectedContactIds}
        selectedPhones={selectedPhones}
        tags={allTags.map(t => ({ id: t.id, name: t.name, color: (t as any).color || "#6b7280" }))}
        tagConfig={{ table: "contact_tags", fkColumn: "client_id" }}
        csvData={csvData}
        csvFilename="contacts-export.csv"
        onTagsAdded={fetchClients}
        userId={user?.id || ""}
        onEmailSent={fetchClients}
        onDeleteSelected={bulkDelete}
        onMarkAsRead={bulkMarkAsRead}
        hasSms={addons.communication_hub}
        onMergeContacts={(ids) => setMergeIds(ids)}
        onCreateVendor={(ids) => setVendorIds(ids)}
        assignOwnerTable="clients"
        onOwnerAssigned={() => { setSelectedIds(new Set()); fetchClients(); }}
        contactTypes={clientTypes}
        onTypeChanged={() => { setSelectedIds(new Set()); fetchClients(); }}
      />

      <DeletingContactOverlay
        open={!!deleteProgress}
        current={deleteProgress?.current ?? 0}
        total={deleteProgress?.total ?? 0}
        title={`Deleting contacts… ${deleteProgress?.current ?? 0} / ${deleteProgress?.total ?? 0}`}
        label="Please don't close this page."
      />

      <DeletingContactOverlay
        open={!!singleDelete}
        current={singleDelete?.current ?? 0}
        total={singleDelete?.total ?? 0}
        label={singleDelete?.label}
      />

      <AddClientDialog open={showAdd} onOpenChange={setShowAdd} onCreated={fetchClients} />

      <MergeContactsDialog
        open={!!mergeIds}
        onOpenChange={(o) => { if (!o) setMergeIds(null); }}
        contactIds={mergeIds || []}
        onMerged={() => { setSelectedIds(new Set()); fetchClients(); }}
      />

      <CreateVendorFromContactsDialog
        open={!!vendorIds}
        onOpenChange={(o) => { if (!o) setVendorIds(null); }}
        contactIds={vendorIds || []}
        onCreated={() => { setSelectedIds(new Set()); fetchClients(); }}
      />
      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchClients}
        table="clients"
        title="Import Contacts from CSV"
        fieldMappings={[
          { dbColumn: "first_name", label: "First Name", required: true },
          { dbColumn: "last_name", label: "Last Name" },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "client_type", label: "Contact Type", selectOptions: clientTypes.map(ct => ({ value: ct.key, label: ct.label })) },
          { dbColumn: "company_name", label: "Company Name" },
          { dbColumn: "address", label: "Address" },
          { dbColumn: "location", label: "Location" },
          { dbColumn: "source", label: "Source" },
          { dbColumn: "website", label: "Website" },
          { dbColumn: "instagram", label: "Instagram" },
          { dbColumn: "facebook", label: "Facebook" },
          { dbColumn: "x_handle", label: "X (Twitter)" },
          { dbColumn: "linkedin", label: "LinkedIn" },
          { dbColumn: "tiktok", label: "TikTok" },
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
        matchingCount={filtered.length}
      />
      <AiContactSearchDialog
        open={showAiSearch}
        onOpenChange={setShowAiSearch}
        onResults={(ids, summary) => { setAiFilterIds(ids); setAiSummary(summary); }}
      />
      </>}
    </div>
  );
};

export default AdminClients;
