import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import GuestListSection from "@/components/admin/GuestListSection";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Users, LayoutGrid } from "lucide-react";

interface EventOption {
  id: string;
  name: string;
}

const ClientGuestList = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading } = useClientPortal();
  const [events, setEvents] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [seatingPlanId, setSeatingPlanId] = useState<string | null>(null);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setFetching(false);
      return;
    }
    const fetch = async () => {
      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase
          .from("trips")
          .select("id, name")
          .in("client_id", clientIds)
          .in("status", ["booked", "complete"])
          .order("start_date", { ascending: false }),
        supabase
          .from("trip_clients")
          .select("trip_id")
          .in("client_id", clientIds),
      ]);
      const linkedIds = (linkedRows || []).map((r) => r.trip_id);
      let linked: EventOption[] = [];
      if (linkedIds.length > 0) {
        const { data } = await supabase
          .from("trips")
          .select("id, name")
          .in("id", linkedIds)
          .in("status", ["booked", "complete"])
          .order("start_date", { ascending: false });
        linked = (data as EventOption[]) || [];
      }
      const all = [...(primaryTrips || []), ...linked];
      const seen = new Set<string>();
      const unique = all.filter((e) => {
        if (seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      });
      setEvents(unique);
      if (unique.length > 0) setSelectedEventId(unique[0].id);
      setFetching(false);
    };
    fetch();
  }, [clientIds, ctxLoading]);

  // Fetch seating plan for selected event
  useEffect(() => {
    if (!selectedEventId) { setSeatingPlanId(null); return; }
    (async () => {
      const { data } = await (supabase
        .from("seating_plans" as any)
        .select("id")
        .eq("trip_id", selectedEventId)
        .limit(1) as any);
      setSeatingPlanId(data?.[0]?.id || null);
    })();
  }, [selectedEventId]);

  const previewQuery = isPreview ? `?preview=true&clientId=${clientId}` : "";

  if (fetching) {
    return <p className="text-muted-foreground text-sm py-8 text-center">Loading…</p>;
  }

  if (events.length === 0) {
    return (
      <div className="max-w-4xl">
        <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Guest List</h1>
        <p className="text-muted-foreground text-sm mb-6">No events found.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <h1 className="text-2xl font-serif font-bold text-foreground flex items-center gap-2">
          <Users className="w-5 h-5 text-accent" /> Guest List
        </h1>
        {events.length > 1 && (
          <Select value={selectedEventId || ""} onValueChange={setSelectedEventId}>
            <SelectTrigger className="w-[240px]">
              <SelectValue placeholder="Select event" />
            </SelectTrigger>
            <SelectContent>
              {events.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {events.length === 1 && (
          <span className="text-sm text-muted-foreground">{events[0].name}</span>
        )}
        <div className="sm:ml-auto">
          {seatingPlanId && selectedEventId && (
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <Link to={`/portal/events/${selectedEventId}/floor-plan/${seatingPlanId}${previewQuery}`}>
                <LayoutGrid className="w-3.5 h-3.5" /> View Seating Chart
              </Link>
            </Button>
          )}
        </div>
      </div>
      {selectedEventId && <GuestListSection tripId={selectedEventId} />}
    </div>
  );
};

export default ClientGuestList;
