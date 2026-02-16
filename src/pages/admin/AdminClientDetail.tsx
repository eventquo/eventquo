import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeft, MapPin, Calendar } from "lucide-react";
import AddTripDialog from "@/components/admin/AddTripDialog";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
}

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  package_type: string | null;
}

const AdminClientDetail = () => {
  const { clientId } = useParams();
  const [client, setClient] = useState<Client | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [showAddTrip, setShowAddTrip] = useState(false);

  const fetchData = async () => {
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    setClient(c as Client | null);
    const { data: t } = await supabase.from("trips").select("*").eq("client_id", clientId).order("start_date", { ascending: false });
    setTrips((t as Trip[]) || []);
  };

  useEffect(() => { fetchData(); }, [clientId]);

  if (!client) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <Link to="/admin" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Clients
      </Link>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground mb-1">
          {client.first_name} {client.last_name}
        </h1>
        <div className="text-sm text-muted-foreground font-sans space-y-0.5">
          {client.email && <p>{client.email}</p>}
          {client.phone && <p>{client.phone}</p>}
          {client.notes && <p className="mt-2 italic">{client.notes}</p>}
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground">Trips</h2>
        <Button size="sm" onClick={() => setShowAddTrip(true)} className="gap-2">
          <Plus className="w-4 h-4" /> New Trip
        </Button>
      </div>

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
                  {trip.status}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <AddTripDialog open={showAddTrip} onOpenChange={setShowAddTrip} clientId={clientId!} onCreated={fetchData} />
    </div>
  );
};

export default AdminClientDetail;
