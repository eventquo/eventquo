import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MapPin, Calendar, LogOut, CalendarCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

interface Event {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
}

const Dashboard = () => {
  const { user, role, loading, signOut, refreshRole } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [fetching, setFetching] = useState(true);
  const [settingUp, setSettingUp] = useState(false);
  const [adminOrgCheck, setAdminOrgCheck] = useState<{ checked: boolean; needsPicker: boolean }>({ checked: false, needsPicker: false });
  const [partnerCheck, setPartnerCheck] = useState<{ checked: boolean; partnerId: string | null }>({ checked: false, partnerId: null });

  useEffect(() => {
    if (!user) { setPartnerCheck({ checked: true, partnerId: null }); return; }
    supabase
      .from("partner_users" as any)
      .select("partner_id")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => setPartnerCheck({ checked: true, partnerId: (data as any)?.partner_id || null }));
  }, [user]);

  // For admins, check whether they belong to multiple orgs and need to pick one
  useEffect(() => {
    if (!user || role !== "admin") {
      setAdminOrgCheck({ checked: true, needsPicker: false });
      return;
    }
    (async () => {
      const { data: orgs } = await supabase.rpc("get_user_admin_orgs");
      const list = (orgs ?? []) as Array<{ org_id: string }>;
      // For multi-org admins, always show picker once per browser session
      const pickedThisSession = sessionStorage.getItem("org_picked") === "1";
      const needsPicker = list.length > 1 && !pickedThisSession;
      setAdminOrgCheck({ checked: true, needsPicker });
    })();
  }, [user, role]);

  // If user is logged in but has no role, run setup-account to create their org
  useEffect(() => {
    if (!user || loading || role) return;
    const runSetup = async () => {
      setSettingUp(true);
      try {
        const meta = user.user_metadata || {};
        const body = { org_name: meta.org_name || undefined, phone: meta.phone || undefined };
        let { error } = await supabase.functions.invoke("setup-account", { body });
        if (error && (error as any)?.context?.status === 401) {
          // Stale session token: refresh once and retry
          const { error: refreshErr } = await supabase.auth.refreshSession();
          if (!refreshErr) ({ error } = await supabase.functions.invoke("setup-account", { body }));
        }
        if (error && !error.message?.includes("already set up")) {
          console.error("Setup account failed:", error);
        }
        await refreshRole();
      } catch (e) {
        console.error("Setup account failed:", e);
      }
      setSettingUp(false);
    };
    runSetup();
  }, [user, loading, role]);

  // Check portal access for clients
  useEffect(() => {
    if (!user || role !== "client") return;
    const checkAccess = async () => {
      const { data } = await supabase
        .from("clients")
        .select("has_portal_access")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data && !(data as any).has_portal_access) {
        // Client doesn't have portal access — sign them out
        await supabase.auth.signOut();
      }
    };
    checkAccess();
  }, [user, role]);

  useEffect(() => {
    if (!user) return;
    const fetchEvents = async () => {
      const { data } = await supabase
        .from("trips")
        .select("id, name, destination, start_date, end_date, status")
        .order("start_date", { ascending: true });
      setEvents((data as Event[]) || []);
      setFetching(false);
    };
    fetchEvents();
  }, [user]);

  if (loading || settingUp) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;

  // Redirect invited users who haven't completed their profile setup
  const meta = user.user_metadata || {};
  if (meta.admin_invite === true && meta.profile_complete !== true) {
    return <Navigate to="/complete-profile" replace />;
  }

  // Partner admins go to the partner portal
  if (partnerCheck.checked && partnerCheck.partnerId && role !== "super_admin" && role !== "admin") {
    return <Navigate to="/partner" replace />;
  }

  // Super admins land on the regular admin app; they can jump to the super-admin
  // panel via their profile menu. Other admins go to the admin panel as well.
  if (role === "admin" || role === "super_admin") {
    if (!adminOrgCheck.checked) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-cream">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      );
    }
    if (adminOrgCheck.needsPicker) {
      return <Navigate to="/select-org" replace />;
    }
    // White Glove landing-page signups start inside the onboarding wizard.
    if ((user?.user_metadata as any)?.white_glove_signup && !sessionStorage.getItem("wg_landed")) {
      sessionStorage.setItem("wg_landed", "1");
      return <Navigate to="/admin/white-glove-onboarding" replace />;
    }
    return <Navigate to="/admin" replace />;
  }

  // Note: wizard redirect for new orgs is handled in AdminDashboard
  if (role === "vendor") {
    return <Navigate to="/company-portal" replace />;
  }
  if (role === "referrer") {
    return <Navigate to="/referrer" replace />;
  }
  if (role === "staff") {
    return <Navigate to="/staff" replace />;
  }
  if (role === "client") {
    return <Navigate to="/portal" replace />;
  }

  const now = new Date();
  const upcomingEvents = events.filter(
    (e) => e.start_date && new Date(e.start_date) >= now && ["booked"].includes(e.status)
  );
  const pastEvents = events.filter(
    (e) => e.status === "complete" || (e.start_date && new Date(e.start_date) < now)
  );

  return (
    <>
      <Helmet>
        <title>Dashboard | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      <section className="relative pt-28 pb-12 bg-primary">
        <div className="relative z-10 container mx-auto px-6">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-serif font-medium text-cream">My Events</h1>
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
              <p className="text-muted-foreground font-sans">No upcoming events.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              {upcomingEvents.map((event) => {
                return (
                  <Link
                    key={event.id}
                    to={`/my-trips/${event.id}`}
                    className="bg-background border border-border rounded-sm p-6 block transition-colors relative hover:border-accent"
                  >
                    <span className="absolute top-4 right-4 text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-green-100 text-green-800 rounded-full">
                      Booked
                    </span>
                    <h3 className="text-xl font-serif font-medium text-foreground mb-2 pr-24">{event.name}</h3>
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
                  </Link>
                );
              })}
            </div>
          )}

          {pastEvents.length > 0 && (
            <>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 mt-8">
                Past Events
              </h2>
              <div className="grid md:grid-cols-2 gap-6">
                {pastEvents.map((event) => (
                  <Link
                    key={event.id}
                    to={`/my-trips/${event.id}`}
                    className="bg-background border border-border rounded-sm p-6 hover:border-accent transition-colors block opacity-75"
                  >
                    <h3 className="text-lg font-serif font-medium text-foreground mb-1">{event.name}</h3>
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
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default Dashboard;
