import { useEffect, useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, ArrowLeft, MapPin, Clock, Calendar, User, Mail, Phone, Building2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Badge } from "@/components/ui/badge";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  org_id: string | null;
}

interface ItineraryBlock {
  id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  item_date: string | null;
  location_vendor_id: string | null;
  location_name: string | null;
}

interface BlockEvent {
  id: string;
  block_id: string;
  vendor_id: string | null;
  title: string;
  description: string | null;
  start_time: string | null;
}

interface Vendor {
  id: string;
  name: string;
}

interface PlannerInfo {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_slogan: string | null;
}

const VendorEventDetail = () => {
  const { tripId } = useParams();
  const { user, role, loading } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [blocks, setBlocks] = useState<ItineraryBlock[]>([]);
  const [events, setEvents] = useState<Record<string, BlockEvent[]>>({});
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [planner, setPlanner] = useState<PlannerInfo | null>(null);
  const [orgName, setOrgName] = useState("");
  const [vendorIds, setVendorIds] = useState<string[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user || !tripId || role !== "vendor") return;
    const fetchAll = async () => {
      const { data: vRecords } = await supabase.from("vendors").select("id").eq("user_id", user.id);
      const vIds = (vRecords || []).map((v) => v.id);
      setVendorIds(vIds);

      const { data: t } = await supabase.from("trips").select("id, name, destination, start_date, end_date, status, org_id").eq("id", tripId).maybeSingle();
      setTrip(t as Trip | null);

      // Fetch blocks
      const { data: b } = await (supabase.from("itinerary_blocks" as any).select("*").eq("trip_id", tripId).order("start_time") as any);
      const blockData = (b as ItineraryBlock[]) || [];
      setBlocks(blockData);

      // Fetch vendors
      const { data: allV } = await supabase.from("vendors").select("id, name");
      setVendors((allV as Vendor[]) || []);

      // Fetch events
      if (blockData.length > 0) {
        const blockIds = blockData.map(bl => bl.id);
        const { data: ev } = await (supabase.from("block_events" as any).select("*").in("block_id", blockIds).order("start_time") as any);
        const evMap: Record<string, BlockEvent[]> = {};
        ((ev as BlockEvent[]) || []).forEach(e => {
          if (!evMap[e.block_id]) evMap[e.block_id] = [];
          evMap[e.block_id].push(e);
        });
        setEvents(evMap);
      }

      // Get planner info
      if (t?.org_id) {
        const { data: org } = await supabase.from("organizations").select("name, owner_id").eq("id", t.org_id).maybeSingle();
        if (org) {
          setOrgName(org.name);
          const { data: profile } = await supabase.from("profiles").select("first_name, last_name, email, phone, company_slogan").eq("id", org.owner_id).maybeSingle();
          setPlanner(profile as PlannerInfo | null);
        }
      }

      setFetching(false);
    };
    fetchAll();
  }, [user, tripId, role]);

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "vendor") return <Navigate to="/dashboard" replace />;
  if (!trip) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <p className="text-muted-foreground">Event not found.</p>
    </div>
  );

  return (
    <>
      <Helmet>
        <title>{trip.name} | Vendor Portal</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      <section className="relative pt-28 pb-12 bg-primary">
        <div className="relative z-10 container mx-auto px-6">
          <Link to="/vendor-portal" className="text-cream/70 hover:text-cream text-sm flex items-center gap-1 mb-4">
            <ArrowLeft className="w-4 h-4" /> Back to Events
          </Link>
          <h1 className="text-3xl font-serif font-medium text-cream">{trip.name}</h1>
          <div className="flex flex-wrap gap-4 mt-2 text-sm text-cream/70">
            {trip.destination && (
              <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {trip.destination}</span>
            )}
            {trip.start_date && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                {trip.end_date ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
              </span>
            )}
          </div>
        </div>
      </section>

      <main className="pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 pt-8">
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Day Planner */}
            <div className="lg:col-span-2">
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-6">
                Event Schedule
              </h2>

              {blocks.length === 0 ? (
                <div className="bg-background border border-border rounded-sm p-8 text-center">
                  <p className="text-muted-foreground">No schedule available yet.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {blocks.map((block) => {
                    const blockEvents = events[block.id] || [];
                    const locationName = block.location_vendor_id ? getVendorName(block.location_vendor_id) || block.location_name : block.location_name;

                    return (
                      <div key={block.id} className="border border-border rounded-sm overflow-hidden">
                        {/* Block header */}
                        <div className="bg-primary/5 border-b border-border px-4 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            {block.start_time && (
                              <span className="text-xs font-mono font-semibold text-accent">
                                {block.start_time.slice(0, 5)}
                                {block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ""}
                              </span>
                            )}
                            <h3 className="font-sans font-semibold text-foreground uppercase tracking-wider text-sm">
                              {block.title}
                            </h3>
                          </div>
                          {locationName && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3" /> {locationName}
                            </p>
                          )}
                        </div>

                        {/* Events */}
                        <div className="divide-y divide-border">
                          {blockEvents.map((ev) => {
                            const vendorName = getVendorName(ev.vendor_id);
                            const isAssignedToMe = vendorIds.includes(ev.vendor_id || "");
                            return (
                              <div
                                key={ev.id}
                                className={`px-4 py-3 flex items-start gap-3 ${isAssignedToMe ? "border-l-4 border-l-accent bg-accent/5" : ""}`}
                              >
                                <div className="flex items-center gap-2 shrink-0 mt-0.5">
                                  {ev.start_time && (
                                    <span className="text-xs font-mono text-muted-foreground w-12">
                                      {ev.start_time.slice(0, 5)}
                                    </span>
                                  )}
                                  {!ev.start_time && <span className="w-12" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-sans font-medium text-foreground">{ev.title}</span>
                                    {vendorName && (
                                      <Badge variant="outline" className="text-[10px] font-sans">
                                        {vendorName}
                                      </Badge>
                                    )}
                                    {isAssignedToMe && (
                                      <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-accent/20 text-accent rounded-full">
                                        Your Assignment
                                      </span>
                                    )}
                                  </div>
                                  {ev.description && <p className="text-xs text-muted-foreground mt-0.5">{ev.description}</p>}
                                </div>
                              </div>
                            );
                          })}
                          {blockEvents.length === 0 && (
                            <div className="px-4 py-3 text-center">
                              <p className="text-xs text-muted-foreground">No events scheduled.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Planner info sidebar */}
            <div>
              <div className="bg-background border border-border rounded-sm p-6 sticky top-24">
                <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4">
                  Event Planner
                </h3>
                {planner ? (
                  <div className="space-y-3">
                    <p className="font-serif font-medium text-foreground text-lg">
                      {planner.first_name} {planner.last_name}
                    </p>
                    {orgName && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5" /> {orgName}
                      </p>
                    )}
                    {planner.email && (
                      <a href={`mailto:${planner.email}`} className="text-sm text-accent hover:underline flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" /> {planner.email}
                      </a>
                    )}
                    {planner.phone && (
                      <a href={`tel:${planner.phone}`} className="text-sm text-muted-foreground flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" /> {planner.phone}
                      </a>
                    )}
                    {planner.company_slogan && (
                      <p className="text-xs text-muted-foreground italic mt-4 pt-4 border-t border-border">
                        "{planner.company_slogan}"
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Planner info unavailable.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default VendorEventDetail;
