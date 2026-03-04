import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { CalendarCheck, MapPin, Calendar, Clock, Loader2 } from "lucide-react";

interface AssignedEvent {
  tripId: string;
  tripName: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  blocks: { id: string; title: string; startTime: string | null; itemDate: string | null }[];
}

const StaffDashboard = () => {
  const { user } = useAuth();
  const [events, setEvents] = useState<AssignedEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchAssignments = async () => {
      // Get all staff assignments for current user
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id") as any);

      if (!assignments || assignments.length === 0) {
        setLoading(false);
        return;
      }

      const blockIds = assignments.map((a: any) => a.block_id);

      // Get blocks with trip info
      const { data: blocks } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, item_date, trip_id")
        .in("id", blockIds) as any);

      if (!blocks || blocks.length === 0) {
        setLoading(false);
        return;
      }

      // Get unique trip IDs
      const tripIds = [...new Set(blocks.map((b: any) => b.trip_id))];

      // Get trip details
      const { data: trips } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status")
        .in("id", tripIds as string[]);

      // Group blocks by trip
      const eventMap = new Map<string, AssignedEvent>();
      for (const trip of (trips || [])) {
        const tripBlocks = blocks
          .filter((b: any) => b.trip_id === trip.id)
          .map((b: any) => ({
            id: b.id,
            title: b.title,
            startTime: b.start_time,
            itemDate: b.item_date,
          }));
        eventMap.set(trip.id, {
          tripId: trip.id,
          tripName: trip.name,
          destination: trip.destination,
          startDate: trip.start_date,
          endDate: trip.end_date,
          status: trip.status,
          blocks: tripBlocks,
        });
      }

      setEvents(Array.from(eventMap.values()).sort((a, b) => {
        if (!a.startDate) return 1;
        if (!b.startDate) return -1;
        return a.startDate.localeCompare(b.startDate);
      }));
      setLoading(false);
    };
    fetchAssignments();
  }, [user]);

  return (
    <>
      <Helmet>
        <title>Staff Dashboard | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-8">
        <h1 className="text-2xl font-serif font-medium text-foreground">My Assigned Events</h1>
        <p className="text-sm text-muted-foreground mt-1">Events and time blocks you've been assigned to.</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : events.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
          <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No events assigned to you yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Your event planner will assign you to time blocks when needed.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {events.map((event) => (
            <Link
              key={event.tripId}
              to={`/staff/events/${event.tripId}`}
              className="bg-background border border-border rounded-sm p-6 hover:border-accent/50 transition-colors block"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-lg font-serif font-medium text-foreground">{event.tripName}</h3>
                <span className={`text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                  event.status === "published" ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"
                }`}>
                  {event.status === "published" ? "Live" : event.status}
                </span>
              </div>
              {event.destination && (
                <p className="text-sm text-muted-foreground flex items-center gap-1 mb-1">
                  <MapPin className="w-3 h-3" /> {event.destination}
                </p>
              )}
              {event.startDate && (
                <p className="text-sm text-muted-foreground flex items-center gap-1 mb-3">
                  <Calendar className="w-3 h-3" />
                  {new Date(event.startDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  {event.endDate && ` — ${new Date(event.endDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                </p>
              )}
              <div className="border-t border-border pt-3">
                <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Your Assignments
                </p>
                <div className="space-y-1">
                  {event.blocks.map((block) => (
                    <div key={block.id} className="text-sm text-foreground flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                      {block.title}
                      {block.startTime && <span className="text-[11px] font-mono text-muted-foreground">{block.startTime.slice(0, 5)}</span>}
                    </div>
                  ))}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
};

export default StaffDashboard;
