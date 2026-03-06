import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MapPin, Calendar, Search, Trash2, Plus, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import AddTripDialog from "@/components/admin/AddTripDialog";
import FilterSidebar, { FilterFieldConfig, FilterValues } from "@/components/admin/FilterSidebar";
import { EventStatusBadge, EVENT_STATUSES } from "@/components/admin/EventStatusBadge";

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
  clients: { first_name: string; last_name: string } | null;
  trip_clients?: TripClient[];
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  editing: "Editing",
  complete: "Complete",
};

const FILTER_FIELDS: FilterFieldConfig[] = [
  {
    key: "status",
    label: "Status",
    type: "select",
    options: [
      { value: "draft", label: "Draft" },
      { value: "published", label: "Published" },
      { value: "editing", label: "Editing" },
      { value: "complete", label: "Complete" },
    ],
  },
  { key: "name", label: "Event Name", type: "text", placeholder: "Search by name…" },
  { key: "destination", label: "Destination", type: "text", placeholder: "Search by destination…" },
  { key: "contact_name", label: "Contact Name", type: "text", placeholder: "Search by contact…" },
  { key: "date_range", label: "Event Date", type: "date-range" },
  { key: "budget", label: "Budget", type: "number-range" },
  { key: "package_type", label: "Package Type", type: "text", placeholder: "Filter by package…" },
];

const AdminTrips = () => {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterValues>({});

  const fetchEvents = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("trips")
      .select("id, name, destination, start_date, end_date, status, budget, package_type, clients(first_name, last_name), trip_clients(client_id, clients(first_name, last_name))")
      .order("start_date", { ascending: false });
    setEvents((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchEvents(); }, []);

  const deleteEvent = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this event and all associated data?")) return;
    await supabase.from("trips").delete().eq("id", id);
    fetchEvents();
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

  const filtered = events.filter((t) => {
    // Quick search
    const q = search.toLowerCase();
    if (q) {
      const contactNames = getContactNames(t).join(" ").toLowerCase();
      const matchesSearch =
        t.name.toLowerCase().includes(q) ||
        (t.destination?.toLowerCase().includes(q) ?? false) ||
        contactNames.includes(q);
      if (!matchesSearch) return false;
    }

    // Sidebar filters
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

    return true;
  });

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">All Events</h1>
        <div className="flex gap-2">
          <Button onClick={() => setShowFilters(true)} size="sm" variant="outline" className="gap-2 relative">
            <Filter className="w-4 h-4" /> Filters
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-accent text-accent-foreground text-[10px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button onClick={() => setShowAddDialog(true)} size="sm">
            <Plus className="w-4 h-4 mr-1.5" /> New Event
          </Button>
        </div>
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

      {filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">No events found.</p>
      ) : (
        <div className="grid gap-3">
          {filtered.map((event) => {
            const contacts = getContactNames(event);
            return (
              <div key={event.id} className="bg-background border border-border rounded-sm hover:border-accent transition-colors flex items-center">
                <Link to={`/admin/events/${event.id}`} className="flex-1 flex items-center justify-between p-4 min-w-0">
                  <div className="flex items-center gap-6 min-w-0">
                    <div className="min-w-0">
                      <h3 className="font-sans font-medium text-foreground">{event.name}</h3>
                      {contacts.length > 0 && (
                        <p className="text-xs text-accent font-sans mt-0.5 truncate">
                          {contacts.join(", ")}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-1 flex-wrap">
                        {event.destination && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {event.destination}
                          </p>
                        )}
                        {event.start_date && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {event.start_date}{event.end_date ? ` — ${event.end_date}` : ""}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground shrink-0">
                    {event.status.replace("_", " ")}
                  </span>
                </Link>
                <button onClick={(e) => deleteEvent(event.id, e)} className="text-muted-foreground hover:text-destructive transition-colors px-3 shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <AddTripDialog open={showAddDialog} onOpenChange={setShowAddDialog} onCreated={fetchEvents} />
      <FilterSidebar
        open={showFilters}
        onOpenChange={setShowFilters}
        section="events"
        fields={FILTER_FIELDS}
        filters={filters}
        onFiltersChange={setFilters}
      />
    </div>
  );
};

export default AdminTrips;
