import { useEffect, useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, ArrowLeft, MapPin, Clock, Calendar, User, Mail, Phone, Building2, Utensils, Bike, Car, Hotel, MoreHorizontal } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  org_id: string | null;
}

interface ItineraryItem {
  id: string;
  item_date: string | null;
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  location_name: string | null;
  location_address: string | null;
  category: string;
  vendor_id: string | null;
  sort_order: number;
}

interface PlannerInfo {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_slogan: string | null;
}

const CATEGORY_ICONS: Record<string, typeof Utensils> = {
  dining: Utensils,
  activity: Bike,
  transport: Car,
  accommodation: Hotel,
  other: MoreHorizontal,
};

const VendorEventDetail = () => {
  const { tripId } = useParams();
  const { user, role, loading } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [planner, setPlanner] = useState<PlannerInfo | null>(null);
  const [orgName, setOrgName] = useState("");
  const [vendorIds, setVendorIds] = useState<string[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user || !tripId || role !== "vendor") return;
    const fetchAll = async () => {
      // Get vendor IDs for this user
      const { data: vRecords } = await supabase
        .from("vendors")
        .select("id")
        .eq("user_id", user.id);
      const vIds = (vRecords || []).map((v) => v.id);
      setVendorIds(vIds);

      // Get trip
      const { data: t } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status, org_id")
        .eq("id", tripId)
        .maybeSingle();
      setTrip(t as Trip | null);

      // Get all itinerary items for this trip
      const { data: i } = await supabase
        .from("itinerary_items")
        .select("id, item_date, start_time, end_time, title, description, location_name, location_address, category, vendor_id, sort_order")
        .eq("trip_id", tripId)
        .order("item_date")
        .order("sort_order");
      setItems((i as ItineraryItem[]) || []);

      // Get planner info
      if (t?.org_id) {
        const { data: org } = await supabase
          .from("organizations")
          .select("name, owner_id")
          .eq("id", t.org_id)
          .maybeSingle();
        if (org) {
          setOrgName(org.name);
          const { data: profile } = await supabase
            .from("profiles")
            .select("first_name, last_name, email, phone, company_slogan")
            .eq("id", org.owner_id)
            .maybeSingle();
          setPlanner(profile as PlannerInfo | null);
        }
      }

      setFetching(false);
    };
    fetchAll();
  }, [user, tripId, role]);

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

  // Group items by date
  const grouped: Record<string, ItineraryItem[]> = {};
  items.forEach((item) => {
    const key = item.item_date || "Unscheduled";
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  });
  const sortedDates = Object.keys(grouped).sort((a, b) => {
    if (a === "Unscheduled") return 1;
    if (b === "Unscheduled") return -1;
    return a.localeCompare(b);
  });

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
            {/* Itinerary */}
            <div className="lg:col-span-2">
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-6">
                Full Itinerary
              </h2>

              {sortedDates.map((date) => (
                <div key={date} className="mb-8">
                  <h3 className="text-sm font-sans font-semibold text-foreground mb-3 pb-2 border-b border-border">
                    {date === "Unscheduled"
                      ? "Unscheduled"
                      : new Date(date + "T00:00:00").toLocaleDateString("en-US", {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}
                  </h3>
                  <div className="space-y-3">
                    {(() => {
                      const timelineEntries: { time: string | null; sortKey: string; type: 'start' | 'end' | 'single'; item: ItineraryItem }[] = [];
                      grouped[date].forEach((item) => {
                        if (item.start_time && item.end_time) {
                          timelineEntries.push({ time: item.start_time, sortKey: item.start_time + '_0_' + item.sort_order, type: 'start', item });
                          timelineEntries.push({ time: item.end_time, sortKey: item.end_time + '_1_' + item.sort_order, type: 'end', item });
                        } else {
                          timelineEntries.push({ time: item.start_time, sortKey: (item.start_time || 'zz') + '_0_' + item.sort_order, type: 'single', item });
                        }
                      });
                      timelineEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

                      return timelineEntries.map((entry, idx) => {
                        const item = entry.item;
                        const isAssignedToMe = vendorIds.includes(item.vendor_id || "");
                        const Icon = CATEGORY_ICONS[item.category] || MoreHorizontal;

                        if (entry.type === 'end') {
                          return (
                            <div
                              key={`${item.id}-end`}
                              className={`bg-background border border-dashed rounded-sm px-4 py-3 flex items-center gap-3 ${
                                isAssignedToMe ? "border-accent" : "border-border"
                              }`}
                            >
                              <Clock className="w-3 h-3 text-muted-foreground" />
                              <span className="text-xs text-muted-foreground">{item.end_time!.slice(0, 5)}</span>
                              <span className="text-sm text-muted-foreground">{item.title} <span className="italic">Ends</span></span>
                              {isAssignedToMe && (
                                <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-accent/20 text-accent rounded-full ml-auto">
                                  Your Assignment
                                </span>
                              )}
                            </div>
                          );
                        }

                        const isStartEntry = entry.type === 'start';
                        return (
                          <div
                            key={isStartEntry ? `${item.id}-start` : item.id}
                            className={`bg-background border rounded-sm p-4 ${
                              isAssignedToMe ? "border-accent border-l-4" : "border-border"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className={`mt-0.5 p-1.5 rounded-sm ${isAssignedToMe ? "bg-accent/20 text-accent" : "bg-muted text-muted-foreground"}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4 className="font-serif font-medium text-foreground">{item.title}{isStartEntry ? ' Starts' : ''}</h4>
                                  {isAssignedToMe && (
                                    <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-accent/20 text-accent rounded-full">
                                      Your Assignment
                                    </span>
                                  )}
                                </div>
                                {item.description && (
                                  <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
                                )}
                                <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                                  {item.start_time && (
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      {item.start_time.slice(0, 5)}
                                      {isStartEntry && <span className="italic ml-0.5">Starts</span>}
                                    </span>
                                  )}
                                  {item.location_name && (
                                    <span className="flex items-center gap-1">
                                      <MapPin className="w-3 h-3" /> {item.location_name}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              ))}

              {items.length === 0 && (
                <div className="bg-background border border-border rounded-sm p-8 text-center">
                  <p className="text-muted-foreground">No itinerary items yet.</p>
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
