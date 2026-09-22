import { useEffect, useState } from "react";
import { Link, useSearchParams, useOutletContext } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MapPin, Calendar, Building2 } from "lucide-react";

interface VendorEvent {
  trip_id: string;
  trip_name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  org_name: string;
  item_count: number;
}

interface VendorOutletContext {
  isPreview?: boolean;
  previewVendorId?: string | null;
}

const VendorEvents = () => {
  const { user } = useAuth();
  const context = useOutletContext<VendorOutletContext>() || {};
  const { isPreview, previewVendorId } = context;
  const [events, setEvents] = useState<VendorEvent[]>([]);
  const [fetching, setFetching] = useState(true);
  const [vendorName, setVendorName] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fetchEvents = async () => {
      let vendorIds: string[] = [];

      if (isPreview && previewVendorId) {
        // Preview mode: fetch by vendor ID directly
        const { data: vendorRecord } = await supabase
          .from("vendors")
          .select("id, name")
          .eq("id", previewVendorId)
          .maybeSingle();
        if (!vendorRecord) { setFetching(false); return; }
        setVendorName((vendorRecord as any).name);
        vendorIds = [(vendorRecord as any).id];
      } else {
        // Normal mode: fetch by user_id
        const { data: vendorRecords } = await supabase
          .from("vendors")
          .select("id, name")
          .eq("user_id", user.id);
        if (!vendorRecords || vendorRecords.length === 0) { setFetching(false); return; }
        setVendorName(vendorRecords[0].name);
        vendorIds = vendorRecords.map((v) => v.id);
      }

      const { data: items } = await supabase
        .from("itinerary_items")
        .select("trip_id, vendor_id")
        .in("vendor_id", vendorIds);

      if (!items || items.length === 0) {
        setFetching(false);
        return;
      }

      const tripIds = [...new Set(items.map((i) => i.trip_id))];

      const { data: trips } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status, org_id")
        .in("id", tripIds);

      if (!trips) {
        setFetching(false);
        return;
      }

      const orgIds = [...new Set(trips.map((t) => t.org_id).filter(Boolean))];
      const { data: orgs } = await supabase
        .from("organizations")
        .select("id, name")
        .in("id", orgIds as string[]);

      const eventList: VendorEvent[] = trips.map((trip) => {
        const org = (orgs || []).find((o) => o.id === trip.org_id);
        const itemCount = items.filter((i) => i.trip_id === trip.id).length;
        return {
          trip_id: trip.id,
          trip_name: trip.name,
          destination: trip.destination,
          start_date: trip.start_date,
          end_date: trip.end_date,
          status: trip.status,
          org_name: org?.name || "Unknown",
          item_count: itemCount,
        };
      });

      eventList.sort((a, b) => {
        if (!a.start_date) return 1;
        if (!b.start_date) return -1;
        return new Date(a.start_date).getTime() - new Date(b.start_date).getTime();
      });

      setEvents(eventList);
      setFetching(false);
    };
    fetchEvents();
  }, [user, isPreview, previewVendorId]);

  const now = new Date();
  const upcoming = events.filter(
    (e) => e.status !== "complete" && (!e.start_date || new Date(e.start_date) >= now)
  );
  const past = events.filter(
    (e) => e.status === "complete" || (e.start_date && new Date(e.start_date) < now)
  );

  const previewQuery = isPreview ? `?preview=true&vendorId=${previewVendorId}` : "";

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Events</h1>
      {vendorName && (
        <p className="text-sm text-muted-foreground mb-6 flex items-center gap-1">
          <Building2 className="w-3 h-3" /> {vendorName}
        </p>
      )}
      {!vendorName && <p className="text-sm text-muted-foreground mb-6">View your assigned events.</p>}

      {fetching ? (
        <p className="text-muted-foreground text-sm">Loading your events…</p>
      ) : events.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground font-sans">No events assigned to you yet.</p>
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
                const isDraft = event.status === "draft";
                const Wrapper = isDraft ? "div" : Link;
                const wrapperProps = isDraft ? {} : { to: `/company-portal/events/${event.trip_id}${previewQuery}` };
                return (
                  <Wrapper
                    key={event.trip_id}
                    {...(wrapperProps as any)}
                    className={`bg-background border border-border rounded-sm p-6 block transition-colors relative ${
                      isDraft ? "opacity-60 cursor-default" : "hover:border-accent"
                    }`}
                  >
                    <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                      {isDraft ? "In Planning" : event.status === "editing" ? "Being Updated" : event.status.replace("_", " ")}
                    </span>
                    <h3 className="text-xl font-serif font-medium text-foreground mb-2 pr-24">{event.trip_name}</h3>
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
                    <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground">
                      <span>{event.item_count} item(s) assigned</span>
                    </div>
                  </Wrapper>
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
                      key={event.trip_id}
                      to={`/company-portal/events/${event.trip_id}${previewQuery}`}
                      className="bg-background border border-border rounded-sm p-6 hover:border-accent transition-colors block opacity-75"
                    >
                      <h3 className="text-lg font-serif font-medium text-foreground mb-1">{event.trip_name}</h3>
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

export default VendorEvents;
