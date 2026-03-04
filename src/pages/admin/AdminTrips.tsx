import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MapPin, Calendar, Search, Trash2, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import AddTripDialog from "@/components/admin/AddTripDialog";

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
  clients: { first_name: string; last_name: string } | null;
  trip_clients?: TripClient[];
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  editing: "Editing",
  complete: "Complete",
};

const ACTIVE_STATUSES = ["all", "draft", "published", "editing"] as const;

const AdminTrips = () => {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);

  const fetchEvents = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("trips")
      .select("id, name, destination, start_date, end_date, status, clients(first_name, last_name), trip_clients(client_id, clients(first_name, last_name))")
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
    // Prefer trip_clients junction table
    if (event.trip_clients && event.trip_clients.length > 0) {
      return event.trip_clients
        .filter((tc) => tc.clients)
        .map((tc) => `${tc.clients!.first_name} ${tc.clients!.last_name}`);
    }
    // Fallback to legacy single client
    if (event.clients) {
      return [`${event.clients.first_name} ${event.clients.last_name}`];
    }
    return [];
  };

  const filtered = events.filter((t) => {
    const q = search.toLowerCase();
    const contactNames = getContactNames(t).join(" ").toLowerCase();
    const matchesSearch =
      t.name.toLowerCase().includes(q) ||
      (t.destination?.toLowerCase().includes(q) ?? false) ||
      contactNames.includes(q);
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    const matchesCompleted = showCompleted || statusFilter === "complete" || t.status !== "complete";
    return matchesSearch && matchesStatus && matchesCompleted;
  });

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">All Events</h1>
        <Button onClick={() => setShowAddDialog(true)} size="sm">
          <Plus className="w-4 h-4 mr-1.5" /> New Event
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search events…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
        <div className="flex gap-1.5 flex-wrap items-center">
          {ACTIVE_STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
                statusFilter === s
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-background text-muted-foreground border-border hover:border-accent/50"
              }`}
            >
              {s === "all" ? "All" : STATUS_LABELS[s] || s}
            </button>
          ))}
          <button
            onClick={() => { setShowCompleted(!showCompleted); setStatusFilter(showCompleted ? "all" : "complete"); }}
            className={`px-3 py-1.5 text-xs font-sans font-semibold tracking-widest uppercase rounded-full border transition-colors ${
              statusFilter === "complete"
                ? "bg-accent text-accent-foreground border-accent"
                : "bg-background text-muted-foreground border-border hover:border-accent/50"
            }`}
          >
            Complete
          </button>
        </div>
      </div>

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
    </div>
  );
};

export default AdminTrips;
