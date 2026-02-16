import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { MapPin, Calendar } from "lucide-react";

interface TripWithClient {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  clients: { first_name: string; last_name: string } | null;
}

const AdminTrips = () => {
  const [trips, setTrips] = useState<TripWithClient[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status, clients(first_name, last_name)")
        .order("start_date", { ascending: false });
      setTrips((data as any[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">All Trips</h1>
      {trips.length === 0 ? (
        <p className="text-muted-foreground text-sm">No trips yet.</p>
      ) : (
        <div className="grid gap-4">
          {trips.map((trip) => (
            <Link
              key={trip.id}
              to={`/admin/trips/${trip.id}`}
              className="bg-background border border-border rounded-sm p-5 hover:border-accent transition-colors block"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-sans font-medium text-foreground">{trip.name}</h3>
                  {trip.clients && (
                    <p className="text-xs text-accent font-sans mt-0.5">
                      {trip.clients.first_name} {trip.clients.last_name}
                    </p>
                  )}
                  {trip.destination && (
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                      <MapPin className="w-3 h-3" /> {trip.destination}
                    </p>
                  )}
                  {trip.start_date && (
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" /> {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}
                    </p>
                  )}
                </div>
                <span className="text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                  {trip.status.replace("_", " ")}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminTrips;
