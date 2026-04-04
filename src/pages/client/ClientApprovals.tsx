import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import ClientDesignReview from "@/components/client/ClientDesignReview";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { ThumbsUp } from "lucide-react";

interface EventOption {
  id: string;
  name: string;
  org_id?: string | null;
}

const ClientApprovals = () => {
  const { clientIds, isPreview, loading: ctxLoading, orgMap, orgIds } = useClientPortal();
  const multiOrg = orgIds.length > 1;
  const [events, setEvents] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setFetching(false);
      return;
    }
    const fetch = async () => {
      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase
          .from("trips")
          .select("id, name, org_id")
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
          .select("id, name, org_id")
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

  if (fetching) {
    return <p className="text-muted-foreground text-sm py-8 text-center">Loading…</p>;
  }

  if (events.length === 0) {
    return (
      <div className="max-w-4xl">
        <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Approvals</h1>
        <p className="text-muted-foreground text-sm mb-6">No events found.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <h1 className="text-2xl font-serif font-bold text-foreground flex items-center gap-2">
          <ThumbsUp className="w-5 h-5 text-accent" /> Approvals
        </h1>
        {events.length > 1 && (
          <Select value={selectedEventId || ""} onValueChange={setSelectedEventId}>
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="Select event" />
            </SelectTrigger>
            <SelectContent>
              {multiOrg ? (
                orgIds.map(oid => {
                  const orgEvents = events.filter(e => e.org_id === oid);
                  if (orgEvents.length === 0) return null;
                  return (
                    <SelectGroup key={oid}>
                      <SelectLabel className="flex items-center gap-2">
                        {orgMap[oid]?.monogram_url || orgMap[oid]?.logo_url ? (
                          <img src={(orgMap[oid]?.monogram_url || orgMap[oid]?.logo_url)!} alt="" className="w-4 h-4 rounded object-contain" />
                        ) : null}
                        {orgMap[oid]?.name || "Organization"}
                      </SelectLabel>
                      {orgEvents.map(e => (
                        <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                      ))}
                    </SelectGroup>
                  );
                })
              ) : (
                events.map(e => (
                  <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        )}
        {events.length === 1 && (
          <span className="text-sm text-muted-foreground">{events[0].name}</span>
        )}
      </div>
      {selectedEventId && <ClientDesignReview tripId={selectedEventId} />}
    </div>
  );
};

export default ClientApprovals;
