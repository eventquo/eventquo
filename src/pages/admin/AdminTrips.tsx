import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { toast } from "sonner";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { format } from "date-fns";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { MapPin, Calendar, Search, Trash2, Plus, Filter, Ban, ChevronUp, ChevronDown, ChevronRight, Check, ArrowUp, ArrowDown, Loader2, icons as lucideIcons } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import SectionTabBar, { type SectionTab } from "@/components/admin/SectionTabBar";
import EventsAnalytics from "@/components/admin/analytics/EventsAnalytics";
import EventsActivity from "@/components/admin/activity/EventsActivity";
import CrmSectionSettings, { type SectionDef } from "@/components/admin/CrmSectionSettings";
import { useCrmSectionLayout } from "@/hooks/useCrmSectionLayout";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AddTripDialog from "@/components/admin/AddTripDialog";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import { EventStatusBadge, EVENT_STATUSES } from "@/components/admin/EventStatusBadge";
import EventCalendar from "@/components/admin/EventCalendar";
import BlockDateDialog from "@/components/admin/BlockDateDialog";
import TableViewSettings, { ColumnDef, GroupByOption, SortConfig, ColumnWidths } from "@/components/admin/TableViewSettings";
import { useCrmViewSettings } from "@/hooks/useCrmViewSettings";
import { cn } from "@/lib/utils";
import { useCustomFieldFilters } from "@/hooks/useCustomFieldFilters";

interface TripClient {
  client_id: string;
  clients: { first_name: string; last_name: string } | null;
}

interface EventRow {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  budget: number | null;
  package_type: string | null;
  event_type_id: string | null;
  brand_preset_id: string | null;
  clients: { first_name: string; last_name: string } | null;
  trip_clients?: TripClient[];
}

interface EventType {
  id: string;
  name: string;
  color: string;
  icon: string | null;
}

const LucideIcon = ({ name, ...props }: { name: string; className?: string; style?: React.CSSProperties }) => {
  const pascalName = name.split("-").map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join("");
  const IconComponent = (lucideIcons as any)[pascalName];
  if (!IconComponent) return <Calendar {...props} />;
  return <IconComponent {...props} />;
};

interface BlockedDate {
  id: string;
  start_date: string;
  end_date: string;
  label: string | null;
}

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  EVENT_STATUSES.map((s) => [s.value, s.label])
);

const FILTER_FIELDS: FilterFieldConfig[] = [
  {
    key: "status",
    label: "Status",
    type: "select",
    options: EVENT_STATUSES.map((s) => ({ value: s.value, label: s.label })),
  },
  { key: "name", label: "Event Name", type: "text", placeholder: "Search by name…" },
  { key: "destination", label: "Destination", type: "text", placeholder: "Search by destination…" },
  { key: "contact_name", label: "Contact Name", type: "text", placeholder: "Search by contact…" },
  { key: "date_range", label: "Event Date", type: "date-range" },
  { key: "budget", label: "Budget", type: "number-range" },
  { key: "package_type", label: "Package Type", type: "text", placeholder: "Filter by package…" },
];

const ALL_COLUMNS: ColumnDef[] = [
  { key: "name", label: "Name", defaultVisible: true, sortable: true },
  { key: "status", label: "Status", defaultVisible: true, sortable: true },
  { key: "contact", label: "Contact", defaultVisible: true, sortable: true },
  { key: "type", label: "Type", defaultVisible: true, sortable: true },
  { key: "destination", label: "Destination", defaultVisible: true, sortable: true },
  { key: "start_date", label: "Start Date", defaultVisible: true, sortable: true },
  { key: "end_date", label: "End Date", sortable: true },
  { key: "budget", label: "Budget", sortable: true },
  { key: "package", label: "Package", sortable: true },
];

const GROUP_BY_OPTIONS: GroupByOption[] = [
  { key: "status", label: "Status" },
  { key: "event_type_id", label: "Event Type" },
  { key: "destination", label: "Destination" },
];

const DEFAULT_VISIBLE = ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key);

const AdminTrips = () => {
  const isMobile = useIsMobile();
  const { orgId, loading: orgLoading } = useOrgId();
  const { subscription } = useAuth();
  const [searchParams] = useSearchParams();
  
  const [sectionTab, setSectionTab] = useState<SectionTab>("main");
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [blockedDates, setBlockedDates] = useState<BlockedDate[]>([]);
  const [presetColors, setPresetColors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [searchParamsRoute, setSearchParamsRoute] = useSearchParams();
  const [proposalPrefill, setProposalPrefill] = useState<{ id: string; name: string; contactId?: string } | null>(null);

  useEffect(() => {
    const pid = searchParamsRoute.get("from_proposal");
    if (!pid) return;
    (async () => {
      const { data } = await supabase.from("proposals" as any).select("id, title, contact_id").eq("id", pid).maybeSingle();
      if (data) {
        setProposalPrefill({ id: (data as any).id, name: (data as any).title, contactId: (data as any).contact_id });
        setShowAddDialog(true);
      }
      searchParamsRoute.delete("from_proposal");
      setSearchParamsRoute(searchParamsRoute, { replace: true });
    })();
  }, []);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterValues>({});
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [blockInitialDate, setBlockInitialDate] = useState<Date | undefined>();
  const [newEventDate, setNewEventDate] = useState<string | undefined>();
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [showCalendar, setShowCalendar] = useState(() => {
    try { return localStorage.getItem("eq-events-calendar") !== "false"; } catch { return true; }
  });

  // View settings (auto-persisted to localStorage)
  const { visibleColumns, groupBy, sort, columnWidths, setVisibleColumns, setGroupBy, setSort, setColumnWidths } = useCrmViewSettings("events", DEFAULT_VISIBLE);
  const { filterFields: cfFilterFields, matchesCustomFilters } = useCustomFieldFilters("event");

  const EVENT_SECTIONS: SectionDef[] = [
    { key: "calendar", label: "Calendar", description: "Visual calendar view of events" },
    { key: "search_bar", label: "Search & Filters", description: "Quick search and type filter" },
    { key: "event_list", label: "Event Table", description: "The main events table" },
  ];
  const { visibleSections, allSectionKeys, setVisibleSections, setSectionOrder } = useCrmSectionLayout("events", ["calendar", "search_bar", "event_list"]);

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

  const fetchAll = async () => {
    if (!orgId) return;
    setLoading(true);
    const [eventsRes, typesRes, blockedRes, presetsRes] = await Promise.all([
      supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status, budget, package_type, event_type_id, brand_preset_id, clients(first_name, last_name), trip_clients(client_id, clients(first_name, last_name))")
        .eq("org_id", orgId)
        .order("start_date", { ascending: false }),
      supabase.from("event_types" as any).select("*").eq("org_id", orgId).order("sort_order") as any,
      supabase.from("blocked_dates" as any).select("*").eq("org_id", orgId).order("start_date") as any,
      (supabase.from("persona_presets" as any).select("id,color").or(`is_system.eq.true,org_id.eq.${orgId}`) as any),
    ]);
    setEvents((eventsRes.data as any[]) || []);
    setEventTypes((typesRes.data as EventType[]) || []);
    setBlockedDates((blockedRes.data as BlockedDate[]) || []);
    const colorMap: Record<string, string> = {};
    ((presetsRes.data as any[]) || []).forEach((p: any) => { if (p.id && p.color) colorMap[p.id] = p.color; });
    setPresetColors(colorMap);
    setLoading(false);
  };

  useEffect(() => { if (!orgLoading && orgId) fetchAll(); }, [orgId, orgLoading]);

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


  const deleteEvent = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this event and all associated data?")) return;
    await supabase.from("trips").delete().eq("id", id);
    fetchAll();
  };

  const getContactNames = (event: EventRow): string[] => {
    if (event.trip_clients && event.trip_clients.length > 0) {
      return event.trip_clients
        .filter((tc) => tc.clients)
        .map((tc) => `${tc.clients!.first_name} ${tc.clients!.last_name}`);
    }
    if (event.clients) {
      return [`${event.clients.first_name} ${event.clients.last_name}`];
    }
    return [];
  };

  const activeFilterCount = Object.values(filters).filter(v => v !== "" && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && !Array.isArray(v) && !v.from && !v.to && !v.min && !v.max)).length;

  const filtered = useMemo(() => {
    let result = events.filter((t) => {
      const q = search.toLowerCase();
      if (q) {
        const contactNames = getContactNames(t).join(" ").toLowerCase();
        const matchesSearch =
          t.name.toLowerCase().includes(q) ||
          (t.destination?.toLowerCase().includes(q) ?? false) ||
          contactNames.includes(q);
        if (!matchesSearch) return false;
      }

      if (filters.status && t.status !== filters.status) return false;
      if (filters.name && !t.name.toLowerCase().includes(filters.name.toLowerCase())) return false;
      if (filters.destination && !(t.destination?.toLowerCase().includes(filters.destination.toLowerCase()))) return false;
      if (filters.contact_name) {
        const names = getContactNames(t).join(" ").toLowerCase();
        if (!names.includes(filters.contact_name.toLowerCase())) return false;
      }
      if (filters.date_range?.from && t.start_date && t.start_date < filters.date_range.from) return false;
      if (filters.date_range?.to && t.start_date && t.start_date > filters.date_range.to) return false;
      if (filters.budget?.min && (t.budget === null || t.budget < Number(filters.budget.min))) return false;
      if (filters.budget?.max && (t.budget === null || t.budget > Number(filters.budget.max))) return false;
      if (filters.package_type && !(t.package_type?.toLowerCase().includes(filters.package_type.toLowerCase()))) return false;

      if (typeFilter !== "all" && t.event_type_id !== typeFilter) return false;
      if (!matchesCustomFilters(t.id, filters)) return false;

      return true;
    });

    // Apply sorting
    if (sort) {
      result = [...result].sort((a, b) => {
        let aVal: any;
        let bVal: any;
        switch (sort.key) {
          case "name":
            aVal = a.name.toLowerCase();
            bVal = b.name.toLowerCase();
            break;
          case "status":
            aVal = a.status;
            bVal = b.status;
            break;
          case "contact":
            aVal = getContactNames(a).join(" ").toLowerCase();
            bVal = getContactNames(b).join(" ").toLowerCase();
            break;
          case "type":
            aVal = eventTypes.find(t => t.id === a.event_type_id)?.name?.toLowerCase() || "";
            bVal = eventTypes.find(t => t.id === b.event_type_id)?.name?.toLowerCase() || "";
            break;
          case "destination":
            aVal = a.destination?.toLowerCase() || "";
            bVal = b.destination?.toLowerCase() || "";
            break;
          case "start_date":
            aVal = a.start_date || "9999-12-31";
            bVal = b.start_date || "9999-12-31";
            break;
          case "end_date":
            aVal = a.end_date || "9999-12-31";
            bVal = b.end_date || "9999-12-31";
            break;
          case "budget":
            aVal = a.budget ?? 0;
            bVal = b.budget ?? 0;
            break;
          case "package":
            aVal = a.package_type?.toLowerCase() || "";
            bVal = b.package_type?.toLowerCase() || "";
            break;
          default:
            return 0;
        }
        if (aVal < bVal) return sort.direction === "asc" ? -1 : 1;
        if (aVal > bVal) return sort.direction === "asc" ? 1 : -1;
        return 0;
      });
    } else {
      // Default sort: nearest to today
      result = [...result].sort((a, b) => {
        const aDate = a.start_date || "9999-12-31";
        const bDate = b.start_date || "9999-12-31";
        const aDiff = Math.abs(new Date(aDate).getTime() - Date.now());
        const bDiff = Math.abs(new Date(bDate).getTime() - Date.now());
        return aDiff - bDiff;
      });
    }

    return result;
  }, [events, search, filters, typeFilter, sort, eventTypes, matchesCustomFilters]);

  // Grouping logic
  const getGroupValue = (event: EventRow, key: string): string => {
    switch (key) {
      case "status": return STATUS_LABELS[event.status] || event.status;
      case "event_type_id": return eventTypes.find(t => t.id === event.event_type_id)?.name || "No Type";
      case "destination": return event.destination || "No Destination";
      default: return "Other";
    }
  };

  const groupedData = useMemo(() => {
    if (!groupBy) return null;
    const groups: Record<string, EventRow[]> = {};
    for (const e of filtered) {
      const key = getGroupValue(e, groupBy);
      if (!groups[key]) groups[key] = [];
      groups[key].push(e);
    }
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered, groupBy, eventTypes]);

  const handleBlockDate = (date: Date) => {
    setBlockInitialDate(date);
    setShowBlockDialog(true);
  };

  const deleteBlockedDate = async (id: string) => {
    await (supabase.from("blocked_dates" as any).delete().eq("id", id) as any);
    fetchAll();
  };

  const isCol = (key: string) => visibleColumns.includes(key);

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

  const renderResizeHandle = (key: string, defaultWidth: number) => (
    <span
      onMouseDown={(e) => startResize(e, key, defaultWidth)}
      className="absolute right-0 top-0 h-full w-2 cursor-col-resize flex items-center justify-center group/rh hover:bg-primary/20 transition-colors"
      onClick={e => e.stopPropagation()}
    >
      <span className="w-px h-4 bg-border group-hover/rh:bg-primary transition-colors" />
    </span>
  );

  const thStyle = (key: string, defaultWidth: number) => ({
    width: colWidthOf(key, defaultWidth),
    minWidth: colWidthOf(key, defaultWidth),
    maxWidth: colWidthOf(key, defaultWidth),
    position: "relative" as const,
  });

  const renderRow = (event: EventRow) => {
    const contacts = getContactNames(event);
    const eventType = eventTypes.find(t => t.id === event.event_type_id);
    const brandColor = event.brand_preset_id ? presetColors[event.brand_preset_id] : null;
    const showBrandStripe = subscription.tier === "package_three" && brandColor;
    return (
      <tr key={event.id} className={cn("border-b border-border last:border-0 hover:bg-muted/50 transition-colors", showBrandStripe && "border-l-[4px]")} style={showBrandStripe ? { borderLeftColor: brandColor } : undefined}>
        <td className="px-3 py-3">
          {eventType ? (
            <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: eventType.color + "20", color: eventType.color }}>
              <LucideIcon name={eventType.icon || "calendar"} className="w-4 h-4" />
            </span>
          ) : (
            <span className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 bg-muted text-muted-foreground">
              {event.name.charAt(0)}
            </span>
          )}
        </td>
        {isCol("name") && (
          <td className="px-4 py-3">
            <Link to={`/admin/events/${event.id}`} className="font-sans font-medium text-foreground hover:text-accent transition-colors">
              {event.name}
            </Link>
          </td>
        )}
        {isCol("status") && (
          <td className="px-4 py-3 hidden md:table-cell">
            <EventStatusBadge status={event.status} />
          </td>
        )}
        {isCol("contact") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell">
            {contacts.length > 0 ? contacts.join(", ") : "—"}
          </td>
        )}
        {isCol("type") && (
          <td className="px-4 py-3 hidden md:table-cell">
            {eventType ? (
              <span className="text-[10px] font-sans font-semibold px-2 py-0.5 rounded-full border" style={{ color: eventType.color, borderColor: eventType.color + "40", backgroundColor: eventType.color + "15" }}>
                {eventType.name}
              </span>
            ) : (
              <span className="text-muted-foreground text-sm">—</span>
            )}
          </td>
        )}
        {isCol("destination") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell">
            {event.destination ? (
              <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {event.destination}</span>
            ) : "—"}
          </td>
        )}
        {isCol("start_date") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell whitespace-nowrap">
            {event.start_date
              ? new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
              : "—"}
          </td>
        )}
        {isCol("end_date") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell whitespace-nowrap">
            {event.end_date
              ? new Date(event.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
              : "—"}
          </td>
        )}
        {isCol("budget") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell">
            {event.budget != null ? `$${event.budget.toLocaleString()}` : "—"}
          </td>
        )}
        {isCol("package") && (
          <td className="px-4 py-3 text-sm text-muted-foreground hidden md:table-cell">
            {event.package_type || "—"}
          </td>
        )}
        <td className="px-2 py-3">
          <button onClick={(e) => deleteEvent(event.id, e)} className="text-muted-foreground hover:text-destructive transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </td>
      </tr>
    );
  };

  const renderMobileCard = (event: EventRow) => {
    const contacts = getContactNames(event);
    const eventType = eventTypes.find(t => t.id === event.event_type_id);
    const brandColor = event.brand_preset_id ? presetColors[event.brand_preset_id] : null;
    const showBrandStripe = subscription.tier === "package_three" && brandColor;
    return (
      <Link
        key={event.id}
        to={`/admin/events/${event.id}`}
        className={cn("flex items-center gap-3 p-3 bg-background border border-border rounded-xl active:bg-muted/50 transition-colors", showBrandStripe && "border-l-[4px]")}
        style={showBrandStripe ? { borderLeftColor: brandColor } : undefined}
      >
        {eventType ? (
          <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: eventType.color + "20", color: eventType.color }}>
            <LucideIcon name={eventType.icon || "calendar"} className="w-5 h-5" />
          </span>
        ) : (
          <span className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 bg-muted text-muted-foreground">
            {event.name.charAt(0)}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground truncate text-[15px]">{event.name}</span>
            <EventStatusBadge status={event.status} />
          </div>
          {contacts.length > 0 && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{contacts.join(", ")}</p>
          )}
          <div className="flex items-center gap-3 mt-1">
            {event.start_date && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            )}
            {event.destination && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3" />
                {event.destination}
              </span>
            )}
            {eventType && (
              <span className="text-[10px] font-semibold px-1.5 py-px rounded-full whitespace-nowrap" style={{ backgroundColor: eventType.color + "15", color: eventType.color }}>
                {eventType.name}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={(e) => deleteEvent(event.id, e)}
          className="text-muted-foreground hover:text-destructive transition-colors shrink-0 p-1"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </Link>
    );
  };

  const renderTableHeader = () => (
    <thead>
      <tr className="bg-foreground/5">
        <th className="px-3 py-3" style={{ width: 52, minWidth: 52 }}></th>
        {isCol("name") && (
          <th
            style={thStyle("name", 200)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("name")}
          >
            <span className="flex items-center gap-1.5 pr-2">Name {renderSortIcon("name")}</span>
            {renderResizeHandle("name", 200)}
          </th>
        )}
        {isCol("status") && (
          <th
            style={thStyle("status", 120)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("status")}
          >
            <span className="flex items-center gap-1.5 pr-2">Status {renderSortIcon("status")}</span>
            {renderResizeHandle("status", 120)}
          </th>
        )}
        {isCol("contact") && (
          <th
            style={thStyle("contact", 180)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("contact")}
          >
            <span className="flex items-center gap-1.5 pr-2">Contact {renderSortIcon("contact")}</span>
            {renderResizeHandle("contact", 180)}
          </th>
        )}
        {isCol("type") && (
          <th
            style={thStyle("type", 120)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("type")}
          >
            <span className="flex items-center gap-1.5 pr-2">Type {renderSortIcon("type")}</span>
            {renderResizeHandle("type", 120)}
          </th>
        )}
        {isCol("destination") && (
          <th
            style={thStyle("destination", 150)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("destination")}
          >
            <span className="flex items-center gap-1.5 pr-2">Destination {renderSortIcon("destination")}</span>
            {renderResizeHandle("destination", 150)}
          </th>
        )}
        {isCol("start_date") && (
          <th
            style={thStyle("start_date", 140)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("start_date")}
          >
            <span className="flex items-center gap-1.5 pr-2">Start {renderSortIcon("start_date")}</span>
            {renderResizeHandle("start_date", 140)}
          </th>
        )}
        {isCol("end_date") && (
          <th
            style={thStyle("end_date", 140)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("end_date")}
          >
            <span className="flex items-center gap-1.5 pr-2">End {renderSortIcon("end_date")}</span>
            {renderResizeHandle("end_date", 140)}
          </th>
        )}
        {isCol("budget") && (
          <th
            style={thStyle("budget", 110)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("budget")}
          >
            <span className="flex items-center gap-1.5 pr-2">Budget {renderSortIcon("budget")}</span>
            {renderResizeHandle("budget", 110)}
          </th>
        )}
        {isCol("package") && (
          <th
            style={thStyle("package", 130)}
            className={cn("text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell overflow-hidden cursor-pointer hover:text-foreground select-none")}
            onClick={() => handleHeaderSort("package")}
          >
            <span className="flex items-center gap-1.5 pr-2">Package {renderSortIcon("package")}</span>
            {renderResizeHandle("package", 130)}
          </th>
        )}
        <th className="w-10"></th>
      </tr>
    </thead>
  );

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div>
      <AdminPageHeader
        title="Your Events List"
        icon={Calendar}
        tabs={<SectionTabBar activeTab={sectionTab} onTabChange={setSectionTab} mainLabel="Events" mainIcon={Calendar} />}
      >
        {sectionTab === "main" && <>
          <Button onClick={() => handleBlockDate(new Date())} size="sm" variant="outline" className="gap-1.5 shrink-0">
            <Ban className="w-4 h-4" /> <span className="hidden sm:inline">Block Dates</span>
          </Button>
          <Button onClick={() => setShowFilters(true)} size="sm" variant="outline" className="gap-1.5 relative shrink-0">
            <Filter className="w-4 h-4" /> <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button onClick={() => setShowAddDialog(true)} size="sm" className="shrink-0">
            <Plus className="w-4 h-4 sm:mr-1.5" /> <span className="hidden sm:inline">New Event</span>
          </Button>
        </>}
      </AdminPageHeader>
      {sectionTab === "analytics" && <EventsAnalytics />}
      {sectionTab === "activity" && <EventsActivity />}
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
          section="events"
          sectionDefs={EVENT_SECTIONS}
          visibleSections={visibleSections}
          onVisibleSectionsChange={setVisibleSections}
          sectionOrder={allSectionKeys}
          onSectionOrderChange={setSectionOrder}
        />
      )}
      {sectionTab === "main" && <>

      {visibleSections.map((sectionKey) => {
        if (sectionKey === "search_bar") return (
          <div key="search_bar" className="flex flex-col sm:flex-row sm:items-center gap-2 mb-4">
            <div className="flex gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0 sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10 text-base sm:text-sm" />
              </div>
              {eventTypes.length > 0 && (
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-32 sm:w-40 shrink-0">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {eventTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        <span className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                          {t.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="flex sm:shrink-0">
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
                section="events"
              />
            </div>
          </div>
        );

        if (sectionKey === "calendar") return (
          <div key="calendar" className="mb-4">
            <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
              <button
                onClick={() => setShowCalendar(prev => { const next = !prev; try { localStorage.setItem("eq-events-calendar", String(next)); } catch {} return next; })}
                className="flex items-center gap-1.5 text-xs font-sans text-muted-foreground hover:text-foreground transition-colors"
              >
                {showCalendar ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                {showCalendar ? "Hide calendar" : "Show calendar"}
              </button>
              {showCalendar && eventTypes.length > 0 && (
                <div className="flex items-center gap-3 flex-wrap justify-end ml-auto">
                  {eventTypes.map((t) => (
                    <span key={t.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                      {t.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {showCalendar && (
              <EventCalendar
                events={events.map(e => ({ ...e, event_type_id: e.event_type_id || null, destination: e.destination, clients: e.clients }))}
                eventTypes={eventTypes}
                blockedDates={blockedDates}
                selectedTypeFilter={typeFilter === "all" ? null : typeFilter}
                selectedStatusFilter={(filters.status as string) || null}
                onDateClick={(date) => {
                  setNewEventDate(format(date, "yyyy-MM-dd"));
                  setShowAddDialog(true);
                }}
                onBlockDate={handleBlockDate}
              />
            )}
          </div>
        );

        if (sectionKey === "event_list") return (
          <div key="event_list">
            {/* Blocked dates list */}
            {blockedDates.length > 0 && (
              <div className="mb-4 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground font-sans">Blocked:</span>
                {blockedDates.map((bd) => (
                  <span key={bd.id} className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-sans font-semibold bg-destructive/10 text-destructive border border-destructive/20 rounded-full">
                    {bd.label || "Blocked"}: {bd.start_date}{bd.end_date !== bd.start_date ? ` — ${bd.end_date}` : ""}
                    <button onClick={() => deleteBlockedDate(bd.id)} className="hover:text-destructive/80 ml-0.5">×</button>
                  </span>
                ))}
              </div>
            )}

            {activeFilterCount > 0 && (
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span className="text-xs text-muted-foreground font-sans">Active filters:</span>
                {filters.status && (
                  <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full">
                    Status: {STATUS_LABELS[filters.status] || filters.status}
                  </span>
                )}
                {filters.name && (
                  <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
                    Name: {filters.name}
                  </span>
                )}
                {filters.destination && (
                  <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
                    Destination: {filters.destination}
                  </span>
                )}
                {filters.contact_name && (
                  <span className="px-2 py-0.5 text-[10px] font-sans font-semibold bg-accent/10 text-accent border border-accent/20 rounded-full">
                    Contact: {filters.contact_name}
                  </span>
                )}
                <button onClick={() => setFilters({})} className="text-xs text-muted-foreground hover:text-foreground transition-colors underline">
                  Clear all
                </button>
              </div>
            )}



            {/* Events Table */}
            {filtered.length === 0 ? (
              <p className="text-muted-foreground text-sm">No events found.</p>
            ) : isMobile ? (
              /* Mobile card layout */
              groupedData ? (
                <div className="space-y-4">
                  {groupedData.map(([groupLabel, groupEvents]) => {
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
                          <span className="text-xs font-sans font-semibold tracking-widest uppercase text-accent">{groupLabel}</span>
                          <span className="text-xs text-muted-foreground">({groupEvents.length})</span>
                        </button>
                        {!isCollapsed && (
                          <div className="space-y-2">{groupEvents.map(renderMobileCard)}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">{filtered.map(renderMobileCard)}</div>
              )
            ) : groupedData ? (
              <div className="space-y-4">
                {groupedData.map(([groupLabel, groupEvents]) => {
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
                        <span className="text-xs font-sans font-semibold tracking-widest uppercase text-accent">{groupLabel}</span>
                        <span className="text-xs text-muted-foreground">({groupEvents.length})</span>
                      </button>
                      {!isCollapsed && (
                        <div className="bg-background border border-border rounded-xl overflow-x-auto">
                          <table className="text-sm table-fixed" style={{ minWidth: "100%" }}>
                            {renderTableHeader()}
                            <tbody>{groupEvents.map(renderRow)}</tbody>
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
          </div>
        );

        return null;
      })}

      <AddTripDialog
        open={showAddDialog}
        onOpenChange={(o) => { setShowAddDialog(o); if (!o) { setNewEventDate(undefined); setProposalPrefill(null); } }}
        initialDate={newEventDate}
        initialName={proposalPrefill?.name}
        clientId={proposalPrefill?.contactId}
        proposalId={proposalPrefill?.id}
        onCreated={fetchAll}
      />
      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="events"
        fields={[...FILTER_FIELDS, ...cfFilterFields]}
        filters={filters}
        onFiltersChange={setFilters}
        matchingCount={filtered.length}
      />
      <BlockDateDialog
        open={showBlockDialog}
        onOpenChange={setShowBlockDialog}
        initialDate={blockInitialDate}
        onCreated={fetchAll}
      />
      </>}
    </div>
  );
};

export default AdminTrips;
