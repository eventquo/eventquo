import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MapPin, Calendar, Search, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";

interface TripWithClient {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  clients: { first_name: string; last_name: string } | null;
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  editing: "Editing",
  complete: "Complete",
};

const ACTIVE_STATUSES = ["all", "draft", "published", "editing"] as const;
const ALL_STATUSES = ["all", "draft", "published", "editing", "complete"] as const;

const AdminTrips = () => {
  const [trips, setTrips] = useState<TripWithClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showCompleted, setShowCompleted] = useState(false);

  const fetchTrips = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("trips")
      .select("id, name, destination, start_date, end_date, status, clients(first_name, last_name)")
      .order("start_date", { ascending: false });
    setTrips((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchTrips(); }, []);

  const deleteTrip = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this trip and all associated data?")) return;
    await supabase.from("trips").delete().eq("id", id);
    fetchTrips();
  };

  const filtered = trips.filter((t) => {
    const q = search.toLowerCase();
    const matchesSearch =
      t.name.toLowerCase().includes(q) ||
      (t.destination?.toLowerCase().includes(q) ?? false) ||
      (t.clients ? `${t.clients.first_name} ${t.clients.last_name}`.toLowerCase().includes(q) : false);
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    const matchesCompleted = showCompleted || statusFilter === "complete" || t.status !== "complete";
    return matchesSearch && matchesStatus && matchesCompleted;
  });

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">All Trips</h1>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search trips…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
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
        <p className="text-muted-foreground text-sm">No trips found.</p>
      ) : (
        <div className="grid gap-3">
          {filtered.map((trip) => (
            <div key={trip.id} className="bg-background border border-border rounded-sm hover:border-accent transition-colors flex items-center">
              <Link
                to={`/admin/trips/${trip.id}`}
                className="flex-1 flex items-center justify-between p-4 min-w-0"
              >
              <div className="flex items-center gap-6 min-w-0">
                <div className="min-w-0">
                  <h3 className="font-sans font-medium text-foreground">{trip.name}</h3>
                  {trip.clients && (
                    <p className="text-xs text-accent font-sans mt-0.5">
                      {trip.clients.first_name} {trip.clients.last_name}
                    </p>
                  )}
                  <div className="flex items-center gap-4 mt-1 flex-wrap">
                    {trip.destination && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {trip.destination}
                      </p>
                    )}
                    {trip.start_date && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <span className="text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground shrink-0">
                {trip.status.replace("_", " ")}
              </span>
              </Link>
              <button onClick={(e) => deleteTrip(trip.id, e)} className="text-muted-foreground hover:text-destructive transition-colors px-3 shrink-0">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminTrips;
