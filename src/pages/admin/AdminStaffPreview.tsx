import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, CalendarCheck, MapPin, Calendar, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface AssignedEvent {
  tripId: string;
  tripName: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  blocks: { id: string; title: string; startTime: string | null; itemDate: string | null }[];
}

const AdminStaffPreview = () => {
  const [searchParams] = useSearchParams();
  const staffUserId = searchParams.get("user");
  const staffName = searchParams.get("name") || "Staff Member";
  const [events, setEvents] = useState<AssignedEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!staffUserId) { setLoading(false); return; }

    const fetchAssignments = async () => {
      // Get all staff assignments for target user
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id")
        .eq("user_id", staffUserId) as any);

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

      const tripIds = [...new Set(blocks.map((b: any) => b.trip_id))];

      const { data: trips } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status")
        .in("id", tripIds as string[]);

      const assignedBlockIds = new Set(blockIds);
      const eventMap = new Map<string, AssignedEvent>();
      for (const trip of (trips || [])) {
        const tripBlocks = blocks
          .filter((b: any) => b.trip_id === trip.id && assignedBlockIds.has(b.id))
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
  }, [staffUserId]);

  if (!staffUserId) {
    return (
      <div>
        <Link to="/admin/staff" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to Staff
        </Link>
        <p className="text-muted-foreground">No staff member selected.</p>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Staff Preview | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <Link to="/admin/staff" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Staff
      </Link>

      <div className="mb-6 px-4 py-2.5 bg-accent/10 border border-accent/20 rounded-md flex items-center gap-2 flex-wrap">
        <Badge variant="outline" className="text-xs border-accent text-accent">Staff Preview Mode</Badge>
        <span className="text-sm text-muted-foreground">
          Viewing the staff portal as <strong className="text-foreground">{staffName}</strong> would see it.
        </span>
      </div>

      <div className="mb-8">
        <h1 className="text-2xl font-serif font-medium text-foreground">My Assigned Events</h1>
        <p className="text-sm text-muted-foreground mt-1">Events and time blocks assigned to this staff member.</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : events.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
          <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No events assigned to this staff member.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {events.map((event) => (
            <Link
              key={event.tripId}
              to={`/admin/events/${event.tripId}/staff-preview?user=${staffUserId}`}
              className="bg-background border border-border rounded-sm p-6 hover:border-accent/50 transition-colors block"
            >
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-lg font-serif font-medium text-foreground">{event.tripName}</h3>
                <span className={`text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                  event.status === "booked" ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"
                }`}>
                  {event.status === "booked" ? "Booked" : event.status}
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
                  <Clock className="w-3 h-3" /> Assignments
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

export default AdminStaffPreview;
