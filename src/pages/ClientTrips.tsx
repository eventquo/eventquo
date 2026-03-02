import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MapPin, Calendar, LogOut } from "lucide-react";
import { Navigate } from "react-router-dom";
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

const ClientTrips = () => {
  const { user, loading, signOut } = useAuth();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [fetching, setFetching] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const { data } = await supabase.from("trips").select("*").in("status", ["draft", "published", "editing", "complete"]).order("start_date", { ascending: false });
      setTrips((data as Trip[]) || []);
      setFetching(false);
    };
    fetch();
  }, [user]);

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  return (
    <>
      <Helmet>
        <title>My Events | The Itinerary Assistant</title>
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
            <h1 className="text-3xl font-serif font-medium text-cream">My Events</h1>
            <button onClick={signOut} className="text-sm text-cream/70 hover:text-cream flex items-center gap-1 font-sans">
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      </section>

      <main className="pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 pt-8">

          {fetching ? (
            <p className="text-muted-foreground text-sm">Loading your events…</p>
          ) : trips.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-muted-foreground font-sans mb-4">You don't have any events yet.</p>
              <Link to="/services" className="inline-block px-6 py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors">
                Browse Packages
              </Link>
            </div>
          ) : (
            <>
              <div className="grid md:grid-cols-2 gap-6">
                {trips.filter(t => showCompleted || t.status !== "complete").map((trip) => {
                  const isDraft = trip.status === "draft";
                  const Wrapper = isDraft ? "div" : Link;
                  const wrapperProps = isDraft
                    ? {}
                    : { to: `/my-trips/${trip.id}` };

                  return (
                    <Wrapper
                      key={trip.id}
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
                      {trip.status === "editing" && (
                        <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-amber-100 text-amber-700">
                          Being Updated
                        </span>
                      )}
                      {trip.status === "complete" && (
                        <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-green-100 text-green-700">
                          Complete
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
                          <Calendar className="w-3 h-3" /> {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}
                        </p>
                      )}
                    </Wrapper>
                  );
                })}
              </div>
              {trips.some(t => t.status === "complete") && (
                <button
                  onClick={() => setShowCompleted(!showCompleted)}
                  className="mt-4 text-xs font-sans text-muted-foreground hover:text-accent transition-colors"
                >
                  {showCompleted ? "Hide" : "View"} completed events ({trips.filter(t => t.status === "complete").length})
                </button>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ClientTrips;
