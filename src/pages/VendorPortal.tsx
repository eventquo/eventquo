import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, LogOut, MapPin, Calendar, Building2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import tripHeroBg from "@/assets/trip-hero-bg.jpg";

interface VendorEvent {
  trip_id: string;
  trip_name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  planner_name: string;
  org_name: string;
  item_count: number;
}

const VendorPortal = () => {
  const { user, role, loading, signOut } = useAuth();
  const [events, setEvents] = useState<VendorEvent[]>([]);
  const [fetching, setFetching] = useState(true);
  const [vendorName, setVendorName] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (!user || role !== "vendor") return;
    const fetchEvents = async () => {
      const { data: vendorRecords } = await supabase
        .from("vendors")
        .select("id, name")
        .eq("user_id", user.id);

      if (!vendorRecords || vendorRecords.length === 0) {
        setFetching(false);
        return;
      }

      setVendorName(vendorRecords[0].name);
      const vendorIds = vendorRecords.map((v) => v.id);

      // Get itinerary items for these vendors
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
        .select("id, name, owner_id")
        .in("id", orgIds as string[]);

      const ownerIds = [...new Set((orgs || []).map((o) => o.owner_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .in("id", ownerIds);

      const eventList: VendorEvent[] = trips.map((trip) => {
        const org = (orgs || []).find((o) => o.id === trip.org_id);
        const profile = (profiles || []).find((p) => p.id === org?.owner_id);
        const itemCount = items.filter((i) => i.trip_id === trip.id).length;

        return {
          trip_id: trip.id,
          trip_name: trip.name,
          destination: trip.destination,
          start_date: trip.start_date,
          end_date: trip.end_date,
          status: trip.status,
          planner_name: profile ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim() : "Unknown",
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
  }, [user, role]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "vendor") return <Navigate to="/dashboard" replace />;

  const now = new Date();
  const upcomingEvents = events.filter(
    (e) => e.status !== "complete" && (!e.start_date || new Date(e.start_date) >= now)
  );
  const pastEvents = events.filter(
    (e) => e.status === "complete" || (e.start_date && new Date(e.start_date) < now)
  );

  return (
    <>
      <Helmet>
        <title>My Events | Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      {/* Hero banner matching client style */}
      <section className="relative pt-28 pb-12">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${tripHeroBg})` }}
        />
        <div className="absolute inset-0 bg-navy-dark/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/40 to-transparent" />
        <div className="relative z-10 container mx-auto px-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-serif font-medium text-cream">My Events</h1>
              {vendorName && (
                <p className="text-sm text-cream/70 mt-1 flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> {vendorName}
                </p>
              )}
            </div>
            <button
              onClick={signOut}
              className="text-sm text-cream/70 hover:text-cream flex items-center gap-1 font-sans"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      </section>

      <main className="pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 pt-8">
          <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent" /> Upcoming Events
          </h2>

          {fetching ? (
            <p className="text-muted-foreground text-sm">Loading your events…</p>
          ) : upcomingEvents.length === 0 ? (
            <div className="bg-background border border-border rounded-sm p-8 text-center mb-8">
              <p className="text-muted-foreground font-sans">No upcoming events assigned to you.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {upcomingEvents.map((event) => {
                const isDraft = event.status === "draft";
                const Wrapper = isDraft ? "div" : Link;
                const wrapperProps = isDraft ? {} : { to: `/vendor-portal/${event.trip_id}` };

                return (
                  <Wrapper
                    key={event.trip_id}
                    {...(wrapperProps as any)}
                    className={`bg-background border border-border rounded-sm p-6 block transition-colors relative ${
                      isDraft ? "opacity-60 cursor-default" : "hover:border-accent"
                    }`}
                  >
                    {isDraft && (
                      <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-muted text-muted-foreground">
                        In Planning
                      </span>
                    )}
                    {event.status === "editing" && (
                      <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-amber-100 text-amber-700">
                        Being Updated
                      </span>
                    )}
                    {event.status === "published" && (
                      <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-accent/10 text-accent">
                        Published
                      </span>
                    )}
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
                        {event.end_date ? ` — ${new Date(event.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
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

          {pastEvents.length > 0 && (
            <>
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className="text-xs font-sans text-muted-foreground hover:text-accent transition-colors mb-4"
              >
                {showCompleted ? "Hide" : "View"} past events ({pastEvents.length})
              </button>
              {showCompleted && (
                <div className="grid md:grid-cols-2 gap-6">
                  {pastEvents.map((event) => (
                    <Link
                      key={event.trip_id}
                      to={`/vendor-portal/${event.trip_id}`}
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
        </div>
      </main>
      <Footer />
    </>
  );
};

export default VendorPortal;
