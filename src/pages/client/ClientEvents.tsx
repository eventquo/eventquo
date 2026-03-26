import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { MapPin, Calendar } from "lucide-react";

interface Event {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
}

const ClientEvents = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading } = useClientPortal();
  const [events, setEvents] = useState<Event[]>([]);
  const [fetching, setFetching] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setFetching(false);
      return;
    }
    const fetchEvents = async () => {
      // Get trips where this client is primary or linked via trip_clients
      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase
          .from("trips")
          .select("id, name, destination, start_date, end_date, status")
          .in("client_id", clientIds)
          .order("start_date", { ascending: false }),
        supabase
          .from("trip_clients")
          .select("trip_id")
          .in("client_id", clientIds),
      ]);

      const linkedTripIds = (linkedRows || []).map(r => r.trip_id);
      let linkedTrips: Event[] = [];
      if (linkedTripIds.length > 0) {
        const { data } = await supabase
          .from("trips")
          .select("id, name, destination, start_date, end_date, status")
          .in("id", linkedTripIds)
          .order("start_date", { ascending: false });
        linkedTrips = (data as Event[]) || [];
      }

      // Deduplicate
      const all = [...(primaryTrips || []), ...linkedTrips];
      const seen = new Set<string>();
      const unique = all.filter(e => { if (seen.has(e.id)) return false; seen.add(e.id); return true; });

      setEvents(unique as Event[]);
      setFetching(false);
    };
    fetchEvents();
  }, [clientIds, ctxLoading]);

  const now = new Date();
  const upcoming = events.filter(
    (e) =>
      e.start_date &&
      new Date(e.start_date) >= now &&
      ["booked"].includes(e.status)
  );
  const past = events.filter(
    (e) =>
      e.status === "complete" ||
      (e.start_date && new Date(e.start_date) < now)
  );

  const previewQuery = isPreview ? `?preview=true&clientId=${clientId}` : "";

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Events</h1>
      <p className="text-sm text-muted-foreground mb-6">View your upcoming and past events.</p>

      {fetching ? (
        <p className="text-muted-foreground text-sm">Loading your events…</p>
      ) : events.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground font-sans">No events yet.</p>
        </div>
      ) : (
        <>
          <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent" /> Upcoming
          </h2>
          {upcoming.length === 0 ? (
            <div className="bg-background border border-border rounded-sm p-8 text-center mb-8">
              <p className="text-muted-foreground font-sans">No upcoming events.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {upcoming.map((event) => {
                return (
                  <Link
                    key={event.id}
                    to={`/portal/events/${event.id}${previewQuery}`}
                    className="bg-background border border-border rounded-sm p-6 block transition-colors relative hover:border-accent"
                  >
                    <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-green-100 text-green-800 rounded-full">
                      Booked
                    </span>
                    <h3 className="text-xl font-serif font-medium text-foreground mb-2 pr-24">{event.name}</h3>
                    {event.destination && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {event.destination}
                      </p>
                    )}
                    {event.start_date && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <Calendar className="w-3 h-3" />{" "}
                        {new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        {event.end_date && event.end_date !== event.start_date
                          ? ` — ${new Date(event.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                          : ""}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}

          {past.length > 0 && (
            <>
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className="text-xs font-sans text-muted-foreground hover:text-accent transition-colors mb-4"
              >
                {showCompleted ? "Hide" : "Show"} past events ({past.length})
              </button>
              {showCompleted && (
                <div className="grid md:grid-cols-2 gap-6">
                  {past.map((event) => (
                    <Link
                      key={event.id}
                      to={`/portal/events/${event.id}${previewQuery}`}
                      className="bg-background border border-border rounded-sm p-6 hover:border-accent transition-colors block opacity-75"
                    >
                      <h3 className="text-lg font-serif font-medium text-foreground mb-1">{event.name}</h3>
                      {event.destination && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {event.destination}
                        </p>
                      )}
                      <span className="inline-block mt-2 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                        {event.status.replace("_", " ")}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default ClientEvents;
