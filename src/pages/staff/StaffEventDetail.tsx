import { useEffect, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, MapPin, Calendar, Clock, User, Building2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
}

interface Block {
  id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  item_date: string | null;
  location_name: string | null;
  sort_order: number;
}

interface BlockEvent {
  id: string;
  block_id: string;
  title: string;
  description: string | null;
  start_time: string | null;
  vendor_id: string | null;
}

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  phone: string | null;
  email: string | null;
}

interface StaffEventDetailProps {
  previewMode?: boolean;
}

const StaffEventDetail = ({ previewMode = false }: StaffEventDetailProps) => {
  const { tripId } = useParams();
  const [searchParams] = useSearchParams();
  const previewUserId = previewMode ? searchParams.get("user") : null;
  const [trip, setTrip] = useState<Trip | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [events, setEvents] = useState<Record<string, BlockEvent[]>>({});
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [assignedBlockIds, setAssignedBlockIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tripId) return;
    const fetchAll = async () => {
      const [{ data: t }, { data: b }, { data: v }] = await Promise.all([
        supabase.from("trips").select("id, name, destination, start_date, end_date, status").eq("id", tripId).maybeSingle(),
        supabase.from("itinerary_blocks" as any).select("*").eq("trip_id", tripId).order("start_time") as any,
        supabase.from("vendors").select("id, name, category, phone, email").order("name"),
      ]);
      setTrip(t as Trip | null);
      const blockData = (b as Block[]) || [];
      setBlocks(blockData);
      setVendors((v as Vendor[]) || []);

      if (previewMode && previewUserId) {
        // In preview mode, fetch assignments for the specific staff user
        const { data: assignments } = await (supabase
          .from("staff_assignments" as any)
          .select("block_id")
          .eq("user_id", previewUserId) as any);
        const staffBlockIds = new Set<string>((assignments || []).map((a: any) => a.block_id));
        setAssignedBlockIds(staffBlockIds);
      } else if (!previewMode) {
        // Get my assignments
        const { data: assignments } = await (supabase
          .from("staff_assignments" as any)
          .select("block_id") as any);
        const myBlockIds = new Set<string>((assignments || []).map((a: any) => a.block_id));
        setAssignedBlockIds(myBlockIds);
      }

      // Fetch block events
      if (blockData.length > 0) {
        const blockIds = blockData.map((bl: any) => bl.id);
        const { data: ev } = await (supabase.from("block_events" as any).select("*").in("block_id", blockIds).order("start_time") as any);
        const evMap: Record<string, BlockEvent[]> = {};
        ((ev as BlockEvent[]) || []).forEach((e: any) => {
          if (!evMap[e.block_id]) evMap[e.block_id] = [];
          evMap[e.block_id].push(e);
        });
        setEvents(evMap);
      }
      setLoading(false);
    };
    fetchAll();
  }, [tripId, previewMode]);

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );

  if (!trip) return <p className="text-muted-foreground">Event not found.</p>;

  const backLink = previewMode ? `/admin/events/${tripId}` : "/staff";
  const backLabel = previewMode ? "Back to Event" : "Back to My Events";

  return (
    <>
      <Helmet>
        <title>{trip.name} | {previewMode ? "Staff Preview" : "Staff"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      {previewMode && (
        <div className="mb-4 px-4 py-2.5 bg-accent/10 border border-accent/20 rounded-md flex items-center gap-2">
          <Badge variant="outline" className="text-xs border-accent text-accent">Staff Preview Mode</Badge>
          <span className="text-sm text-muted-foreground">You are viewing this event as a staff member would see it.</span>
        </div>
      )}

      <Link to={backLink} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> {backLabel}
      </Link>

      {/* Event Header */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground">{trip.name}</h1>
            {trip.destination && <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {trip.destination}</p>}
          </div>
          <span className={`text-xs font-sans font-medium px-2 py-1 rounded-md ${trip.status === "booked" ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"}`}>
            {trip.status === "booked" ? "Booked" : trip.status}
          </span>
        </div>
        {trip.start_date && (
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-sm text-foreground flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent" />
              {new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              {trip.end_date && ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`}
            </p>
          </div>
        )}
      </div>

      {/* Day Planner */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-4">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Clock className="w-4 h-4 text-accent" />
          </span>
          Day Planner
        </h2>

        {blocks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No time blocks yet.</p>
        ) : (
          <div className="space-y-3">
            {blocks.map((block) => {
              const blockEvents = events[block.id] || [];
              const isAssigned = assignedBlockIds.has(block.id);

              return (
                <div key={block.id} className={`relative bg-card border rounded-xl overflow-hidden transition-all ${isAssigned ? "border-accent/40 ring-1 ring-accent/20" : "border-border"}`}>
                  <div className="px-4 py-3.5 flex items-center gap-3">
                    <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${isAssigned ? "bg-accent/20" : "bg-primary/10"}`}>
                      <Clock className={`w-4 h-4 ${isAssigned ? "text-accent" : "text-primary"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-sans font-semibold text-foreground text-sm">{block.title}</h3>
                        {block.start_time && (
                          <span className="text-[11px] font-mono font-medium text-accent bg-accent/10 px-2 py-0.5 rounded-full">
                            {block.start_time.slice(0, 5)}
                            {block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ""}
                          </span>
                        )}
                        {isAssigned && (
                          <Badge className="text-[10px] bg-accent/10 text-accent border-accent/20">Assigned to you</Badge>
                        )}
                      </div>
                      {block.location_name && (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
                          <MapPin className="w-3 h-3" /> {block.location_name}
                        </p>
                      )}
                    </div>
                  </div>

                  {blockEvents.length > 0 && (
                    <div className="px-4 pb-3 pt-0">
                      <div className="ml-[52px] space-y-1">
                        {blockEvents.map((ev) => {
                          const vendorName = getVendorName(ev.vendor_id);
                          return (
                            <div key={ev.id} className="flex items-start gap-3 py-2 px-3 rounded-lg -mx-1">
                              <div className="shrink-0 w-11 pt-0.5">
                                {ev.start_time ? (
                                  <span className="text-[11px] font-mono text-muted-foreground">{ev.start_time.slice(0, 5)}</span>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground/40">—</span>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-medium text-foreground">{ev.title}</span>
                                  {vendorName && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-accent bg-accent/10 px-1.5 py-0.5 rounded-full">
                                      <User className="w-2.5 h-2.5" /> {vendorName}
                                    </span>
                                  )}
                                </div>
                                {ev.description && <p className="text-[11px] text-muted-foreground mt-0.5">{ev.description}</p>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Vendor List */}
      <div className="bg-background border border-border rounded-sm p-6">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-4">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Building2 className="w-4 h-4 text-accent" />
          </span>
          Vendors
        </h2>

        {(() => {
          const vendorIds = new Set<string>();
          Object.values(events).flat().forEach(ev => {
            if (ev.vendor_id) vendorIds.add(ev.vendor_id);
          });
          const eventVendors = vendors.filter(v => vendorIds.has(v.id));

          if (eventVendors.length === 0) {
            return <p className="text-sm text-muted-foreground">No vendors assigned yet.</p>;
          }

          return (
            <div className="space-y-2">
              {eventVendors.map((vendor) => (
                <div key={vendor.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/40">
                  <div className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center">
                    <Building2 className="w-4 h-4 text-accent" />
                  </div>
                  <div>
                    <p className="text-sm font-sans font-semibold text-foreground">{vendor.name}</p>
                    {vendor.category && <p className="text-xs text-muted-foreground">{vendor.category}</p>}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </>
  );
};

export default StaffEventDetail;
