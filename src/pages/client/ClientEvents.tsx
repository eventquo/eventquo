import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { MapPin, Calendar, Heart, ArrowRight } from "lucide-react";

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
      {/* Wedding Website CTA */}
      <Link
        to={`/portal/wedding-website${previewQuery ? previewQuery : ""}`}
        className="block mb-8 group"
      >
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-primary/5 via-primary/10 to-accent/5 p-6 hover:shadow-lg transition-all">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <Heart className="w-6 h-6 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">
                Build Your Wedding Website
              </h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Choose from beautiful templates, share your story, and keep guests informed.
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all shrink-0" />
          </div>
        </div>
      </Link>

      <h1 className="text-2xl font-sans font-bold text-foreground tracking-tight mb-1">My Events</h1>
      <p className="text-sm text-muted-foreground mb-8">View your upcoming and past events.</p>

      {fetching ? (
        <p className="text-muted-foreground text-sm">Loading your events…</p>
      ) : events.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center">
          <Calendar className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No events yet.</p>
        </div>
      ) : (
        <>
          <p className="text-xs font-sans font-semibold tracking-wide uppercase text-muted-foreground mb-3">
            Upcoming
          </p>
          {upcoming.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl p-10 text-center mb-8">
              <p className="text-muted-foreground font-sans">No upcoming events.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4 mb-8">
              {upcoming.map((event) => (
                <Link
                  key={event.id}
                  to={`/portal/events/${event.id}${previewQuery}`}
                  className="group bg-card border border-border rounded-2xl p-5 block transition-all hover:shadow-md hover:border-primary/20 relative"
                >
                  <span className="absolute top-4 right-4 text-[11px] font-sans font-medium px-2.5 py-0.5 bg-green-500/10 text-green-700 rounded-full">
                    Booked
                  </span>
                  <h3 className="text-lg font-sans font-semibold text-foreground mb-2 pr-20 group-hover:text-primary transition-colors">{event.name}</h3>
                  {event.destination && (
                    <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> {event.destination}
                    </p>
                  )}
                  {event.start_date && (
                    <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-1">
                      <Calendar className="w-3.5 h-3.5" />{" "}
                      {new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      {event.end_date && event.end_date !== event.start_date
                        ? ` — ${new Date(event.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                        : ""}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}

          {past.length > 0 && (
            <>
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className="text-xs font-sans font-medium text-muted-foreground hover:text-foreground transition-colors mb-4"
              >
                {showCompleted ? "Hide" : "Show"} past events ({past.length})
              </button>
              {showCompleted && (
                <div className="grid md:grid-cols-2 gap-4">
                  {past.map((event) => (
                    <Link
                      key={event.id}
                      to={`/portal/events/${event.id}${previewQuery}`}
                      className="bg-card border border-border rounded-2xl p-5 hover:shadow-sm transition-all block opacity-60 hover:opacity-80"
                    >
                      <h3 className="text-base font-sans font-semibold text-foreground mb-1">{event.name}</h3>
                      {event.destination && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" /> {event.destination}
                        </p>
                      )}
                      <span className="inline-block mt-2 text-[11px] font-sans font-medium px-2.5 py-0.5 bg-muted rounded-full text-muted-foreground capitalize">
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
