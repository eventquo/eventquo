import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import OrgSectionHeader from "@/components/client/OrgSectionHeader";
import { MapPin, Calendar, Heart, ArrowRight } from "lucide-react";

interface Event {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  org_id: string | null;
}

const ClientEvents = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading, orgMap, orgIds } = useClientPortal();
  const [events, setEvents] = useState<Event[]>([]);
  const [fetching, setFetching] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const multiOrg = orgIds.length > 1;

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setFetching(false);
      return;
    }
    const fetchEvents = async () => {
      const { data: clientOrgs } = await supabase
        .from("clients")
        .select("id, org_id")
        .in("id", clientIds);
      const validOrgIds = [...new Set((clientOrgs || []).map(c => c.org_id).filter(Boolean))] as string[];

      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase
          .from("trips")
          .select("id, name, destination, start_date, end_date, status, org_id")
          .in("client_id", clientIds)
          .in("org_id", validOrgIds)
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
          .select("id, name, destination, start_date, end_date, status, org_id")
          .in("id", linkedTripIds)
          .in("org_id", validOrgIds)
          .order("start_date", { ascending: false });
        linkedTrips = (data as Event[]) || [];
      }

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
    (e) => e.start_date && new Date(e.start_date) >= now && ["booked"].includes(e.status)
  );
  const past = events.filter(
    (e) => e.status === "complete" || (e.start_date && new Date(e.start_date) < now)
  );

  const previewQuery = isPreview ? `?preview=true&clientId=${clientId}` : "";

  const groupByOrg = (items: Event[]) => {
    if (!multiOrg) return [{ orgId: null, events: items }];
    const groups: Record<string, Event[]> = {};
    items.forEach(e => {
      const oid = e.org_id || "__none__";
      if (!groups[oid]) groups[oid] = [];
      groups[oid].push(e);
    });
    return orgIds
      .filter(oid => groups[oid]?.length)
      .map(oid => ({ orgId: oid, events: groups[oid] }))
      .concat(
        groups["__none__"]?.length ? [{ orgId: null, events: groups["__none__"] }] : []
      );
  };

  const EventCard = ({ event, isPast = false }: { event: Event; isPast?: boolean }) => (
    <Link
      key={event.id}
      to={`/portal/events/${event.id}${previewQuery}`}
      className={`group bg-card border border-border rounded-2xl p-5 block transition-all hover:shadow-md hover:border-primary/20 relative ${isPast ? "opacity-60 hover:opacity-80" : ""}`}
    >
      {!isPast && (
        <span className="absolute top-4 right-4 text-[11px] font-sans font-medium px-2.5 py-0.5 bg-green-500/10 text-green-700 rounded-full">
          Booked
        </span>
      )}
      <h3 className={`font-sans font-semibold text-foreground mb-2 group-hover:text-primary transition-colors ${isPast ? "text-base mb-1" : "text-lg pr-20"}`}>
        {event.name}
      </h3>
      {event.destination && (
        <p className="text-sm text-muted-foreground flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" /> {event.destination}
        </p>
      )}
      {event.start_date && !isPast && (
        <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-1">
          <Calendar className="w-3.5 h-3.5" />{" "}
          {new Date(event.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          {event.end_date && event.end_date !== event.start_date
            ? ` — ${new Date(event.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
            : ""}
        </p>
      )}
      {isPast && (
        <span className="inline-block mt-2 text-[11px] font-sans font-medium px-2.5 py-0.5 bg-muted rounded-full text-muted-foreground capitalize">
          {event.status.replace("_", " ")}
        </span>
      )}
      {!isPast && (
        <Link
          to={`/portal/events/${event.id}/wedding-website${previewQuery}`}
          onClick={(e) => e.stopPropagation()}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          <Heart className="w-3 h-3" /> Wedding Website <ArrowRight className="w-3 h-3" />
        </Link>
      )}
    </Link>
  );

  return (
    <div>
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
            <div className="mb-8">
              {groupByOrg(upcoming).map(({ orgId, events: orgEvents }) => (
                <div key={orgId || "none"}>
                  {orgId && orgMap[orgId] && (
                    <OrgSectionHeader org={orgMap[orgId]} hide={!multiOrg} />
                  )}
                  <div className="grid md:grid-cols-2 gap-4 mb-4">
                    {orgEvents.map(event => (
                      <EventCard key={event.id} event={event} />
                    ))}
                  </div>
                </div>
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
                <div>
                  {groupByOrg(past).map(({ orgId, events: orgEvents }) => (
                    <div key={orgId || "none"}>
                      {orgId && orgMap[orgId] && (
                        <OrgSectionHeader org={orgMap[orgId]} hide={!multiOrg} />
                      )}
                      <div className="grid md:grid-cols-2 gap-4 mb-4">
                        {orgEvents.map(event => (
                          <EventCard key={event.id} event={event} isPast />
                        ))}
                      </div>
                    </div>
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
