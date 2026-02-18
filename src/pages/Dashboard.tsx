import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MapPin, Calendar, LogOut, Map } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import tripHeroBg from "@/assets/trip-hero-bg.jpg";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
}

const Dashboard = () => {
  const { user, role, loading, signOut } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchTrips = async () => {
      const { data } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status")
        .order("start_date", { ascending: true });
      setTrips((data as Trip[]) || []);
      setFetching(false);
    };
    fetchTrips();
  }, [user]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;

  const now = new Date();
  const upcomingTrips = trips.filter(
    (t) => t.start_date && new Date(t.start_date) >= now && ["draft", "published", "editing"].includes(t.status)
  );
  const pastTrips = trips.filter(
    (t) => t.status === "complete" || (t.start_date && new Date(t.start_date) < now)
  );

  const tripDetailPath = (tripId: string) =>
    role === "admin" ? `/admin/trips/${tripId}` : `/my-trips/${tripId}`;

  return (
    <>
      <Helmet>
        <title>Dashboard | The Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      {/* Hero banner */}
      <section className="relative pt-28 pb-12">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${tripHeroBg})` }}
        />
        <div className="absolute inset-0 bg-navy-dark/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/40 to-transparent" />
        <div className="relative z-10 container mx-auto px-6">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-serif font-medium text-cream">Dashboard</h1>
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
          {/* Quick links for admin */}
          {role === "admin" && (
            <div className="mb-8">
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
              >
                <Map className="w-4 h-4" /> Admin Panel
              </Link>
            </div>
          )}

          {/* Upcoming Trips */}
          <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent" /> Upcoming Trips
          </h2>

          {fetching ? (
            <p className="text-muted-foreground text-sm">Loading your trips…</p>
          ) : upcomingTrips.length === 0 ? (
            <div className="bg-background border border-border rounded-sm p-8 text-center mb-8">
              <p className="text-muted-foreground font-sans mb-4">No upcoming trips.</p>
              <Link
                to="/services"
                className="inline-block px-6 py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
              >
                Browse Packages
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {upcomingTrips.map((trip) => {
                const isDraft = trip.status === "draft";
                const Wrapper = isDraft ? "div" : Link;
                const wrapperProps = isDraft
                  ? {}
                  : { to: tripDetailPath(trip.id) };

                return (
                  <Wrapper
                    key={trip.id}
                    {...(wrapperProps as any)}
                    className={`bg-background border border-border rounded-sm p-6 block transition-colors relative ${
                      isDraft ? "opacity-60 cursor-default" : "hover:border-accent"
                    }`}
                  >
                    {isDraft ? (
                      <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                        In Planning
                      </span>
                    ) : (
                      <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                        {trip.status.replace("_", " ")}
                      </span>
                    )}
                    <h3 className="text-xl font-serif font-medium text-foreground mb-2 pr-24">{trip.name}</h3>
                    {trip.destination && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {trip.destination}
                      </p>
                    )}
                    {trip.start_date && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <Calendar className="w-3 h-3" />{" "}
                        {new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                        {trip.end_date
                          ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}`
                          : ""}
                      </p>
                    )}
                  </Wrapper>
                );
              })}
            </div>
          )}

          {/* Past / Complete Trips */}
          {pastTrips.length > 0 && (
            <>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 mt-8">
                Past Trips
              </h2>
              <div className="grid md:grid-cols-2 gap-6">
                {pastTrips.map((trip) => (
                  <Link
                    key={trip.id}
                    to={tripDetailPath(trip.id)}
                    className="bg-background border border-border rounded-sm p-6 hover:border-accent transition-colors block opacity-75"
                  >
                    <h3 className="text-lg font-serif font-medium text-foreground mb-1">{trip.name}</h3>
                    {trip.destination && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {trip.destination}
                      </p>
                    )}
                    <span className="inline-block mt-2 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                      {trip.status.replace("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default Dashboard;
