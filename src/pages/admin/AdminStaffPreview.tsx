import { useEffect, useState, useMemo } from "react";
import { useSearchParams, Link, Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import logoWhite from "@/assets/logo-eventquo-white.png";
import {
  ArrowLeft, CalendarCheck, MapPin, Calendar, Clock, Loader2,
  LayoutDashboard, HandCoins, Megaphone, FileText, User, Menu,
  DollarSign, TrendingUp, Briefcase,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import FullPageLoader from "@/components/FullPageLoader";
import { format, addDays, startOfYear, isAfter, isBefore, parseISO } from "date-fns";
import { format, addDays, startOfYear, isAfter, isBefore, parseISO } from "date-fns";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface AssignedBlock {
  blockId: string;
  blockTitle: string;
  startTime: string | null;
  endTime: string | null;
  itemDate: string | null;
  tripId: string;
  tripName: string;
  destination: string | null;
  locationName: string | null;
  note: string | null;
}

interface AssignedEvent {
  tripId: string;
  tripName: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  blocks: { id: string; title: string; startTime: string | null; itemDate: string | null }[];
}

/* ------------------------------------------------------------------ */
/* Sidebar nav (mirrors StaffLayout)                                   */
/* ------------------------------------------------------------------ */

const navItems = [
  { key: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { key: "events", icon: CalendarCheck, label: "My Events" },
  { key: "shifts", icon: HandCoins, label: "Open Shifts" },
  { key: "communications", icon: Megaphone, label: "Communications" },
  { key: "documents", icon: FileText, label: "Documents" },
  { key: "profile", icon: User, label: "My Profile" },
];

/* ================================================================== */
/* Main Component                                                      */
/* ================================================================== */

const AdminStaffPreview = () => {
  const { role, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const staffUserId = searchParams.get("user");
  const staffName = decodeURIComponent(searchParams.get("name") || "Staff Member");
  const activeTab = searchParams.get("tab") || "dashboard";

  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Dashboard state
  const [dashLoading, setDashLoading] = useState(true);
  const [blocks, setBlocks] = useState<AssignedBlock[]>([]);
  const [ytdEarnings, setYtdEarnings] = useState(0);
  const [totalHours, setTotalHours] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [hourlyRate, setHourlyRate] = useState<number | null>(null);

  // Events state
  const [events, setEvents] = useState<AssignedEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  /* ---- Tab switcher ---- */
  const setTab = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", tab);
    setSearchParams(params, { replace: true });
  };

  /* ---- Fetch dashboard data ---- */
  useEffect(() => {
    if (!staffUserId || activeTab !== "dashboard") return;
    setDashLoading(true);
    const fetchDash = async () => {
      const now = new Date();
      const yearStart = startOfYear(now);
      const twoWeeksOut = addDays(now, 14);

      const { data: staffProfile } = await supabase
        .from("staff_profiles")
        .select("hourly_rate")
        .eq("user_id", staffUserId)
        .maybeSingle();
      const rate = (staffProfile as any)?.hourly_rate ?? 0;
      setHourlyRate(rate);

      // YTD timesheets
      const { data: timesheets } = await (supabase
        .from("staff_timesheets" as any)
        .select("clock_in, clock_out")
        .eq("user_id", staffUserId)
        .gte("clock_in", yearStart.toISOString()) as any);
      let hours = 0;
      (timesheets || []).forEach((t: any) => {
        if (t.clock_in && t.clock_out) {
          hours += (new Date(t.clock_out).getTime() - new Date(t.clock_in).getTime()) / 3600000;
        }
      });
      setTotalHours(Math.round(hours * 10) / 10);
      setYtdEarnings(Math.round(hours * rate * 100) / 100);

      // Assignments
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id, staff_note")
        .eq("user_id", staffUserId) as any);
      if (!assignments || assignments.length === 0) {
        setBlocks([]);
        setUpcomingCount(0);
        setDashLoading(false);
        return;
      }
      const noteMap: Record<string, string> = {};
      assignments.forEach((a: any) => { if (a.staff_note) noteMap[a.block_id] = a.staff_note; });
      const blockIds = assignments.map((a: any) => a.block_id);

      const { data: blks } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, end_time, item_date, trip_id, location_name")
        .in("id", blockIds) as any);
      if (!blks || blks.length === 0) {
        setBlocks([]);
        setDashLoading(false);
        return;
      }
      const tripIds = [...new Set(blks.map((b: any) => b.trip_id))];
      const { data: trips } = await supabase.from("trips").select("id, name, destination, start_date").in("id", tripIds as string[]);
      const tripMap = new Map((trips || []).map((t) => [t.id, t]));

      const mapped: AssignedBlock[] = blks.map((b: any) => {
        const trip = tripMap.get(b.trip_id);
        return {
          blockId: b.id, blockTitle: b.title, startTime: b.start_time, endTime: b.end_time,
          itemDate: b.item_date, tripId: b.trip_id, tripName: trip?.name || "Unknown Event",
          destination: trip?.destination || null, locationName: b.location_name, note: noteMap[b.id] || null,
        };
      });

      let upcoming = 0;
      mapped.forEach((b) => {
        if (b.itemDate) {
          const d = parseISO(b.itemDate);
          if (isAfter(d, now) && isBefore(d, twoWeeksOut)) upcoming++;
        }
      });
      setUpcomingCount(upcoming);
      mapped.sort((a, b) => (a.itemDate || "").localeCompare(b.itemDate || ""));
      setBlocks(mapped);
      setDashLoading(false);
    };
    fetchDash();
  }, [staffUserId, activeTab]);

  /* ---- Fetch events data ---- */
  useEffect(() => {
    if (!staffUserId || activeTab !== "events") return;
    setEventsLoading(true);
    const fetchEvents = async () => {
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id")
        .eq("user_id", staffUserId) as any);
      if (!assignments || assignments.length === 0) { setEvents([]); setEventsLoading(false); return; }

      const blockIds = assignments.map((a: any) => a.block_id);
      const { data: blks } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, item_date, trip_id")
        .in("id", blockIds) as any);
      if (!blks || blks.length === 0) { setEvents([]); setEventsLoading(false); return; }

      const tripIds = [...new Set(blks.map((b: any) => b.trip_id))];
      const { data: trips } = await supabase.from("trips").select("id, name, destination, start_date, end_date, status").in("id", tripIds as string[]);

      const eventMap = new Map<string, AssignedEvent>();
      for (const trip of (trips || [])) {
        const assignedBlockIds = new Set(blockIds);
        const tripBlocks = blks.filter((b: any) => b.trip_id === trip.id && assignedBlockIds.has(b.id))
          .map((b: any) => ({ id: b.id, title: b.title, startTime: b.start_time, itemDate: b.item_date }));
        eventMap.set(trip.id, {
          tripId: trip.id, tripName: trip.name, destination: trip.destination,
          startDate: trip.start_date, endDate: trip.end_date, status: trip.status, blocks: tripBlocks,
        });
      }
      setEvents(Array.from(eventMap.values()).sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "")));
      setEventsLoading(false);
    };
    fetchEvents();
  }, [staffUserId, activeTab]);

  /* ---- Upcoming blocks for dashboard ---- */
  const upcomingBlocks = useMemo(() => {
    const now = new Date();
    const twoWeeks = addDays(now, 14);
    return blocks
      .filter((b) => b.itemDate && isAfter(parseISO(b.itemDate), now) && isBefore(parseISO(b.itemDate), twoWeeks))
      .slice(0, 8);
  }, [blocks]);

  /* ---- Auth guard (after all hooks) ---- */
  if (authLoading) return <FullPageLoader />;
  if (role !== "admin" && role !== "super_admin") return <Navigate to="/dashboard" replace />;
  if (!staffUserId) return <Navigate to="/admin/staff" replace />;
    if (!staffUserId || activeTab !== "dashboard") return;
    setDashLoading(true);
    const fetchDash = async () => {
      const now = new Date();
      const yearStart = startOfYear(now);
      const twoWeeksOut = addDays(now, 14);

      const { data: staffProfile } = await supabase
        .from("staff_profiles")
        .select("hourly_rate")
        .eq("user_id", staffUserId)
        .maybeSingle();
      const rate = (staffProfile as any)?.hourly_rate ?? 0;
      setHourlyRate(rate);

      // YTD timesheets
      const { data: timesheets } = await (supabase
        .from("staff_timesheets" as any)
        .select("clock_in, clock_out")
        .eq("user_id", staffUserId)
        .gte("clock_in", yearStart.toISOString()) as any);
      let hours = 0;
      (timesheets || []).forEach((t: any) => {
        if (t.clock_in && t.clock_out) {
          hours += (new Date(t.clock_out).getTime() - new Date(t.clock_in).getTime()) / 3600000;
        }
      });
      setTotalHours(Math.round(hours * 10) / 10);
      setYtdEarnings(Math.round(hours * rate * 100) / 100);

      // Assignments
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id, staff_note")
        .eq("user_id", staffUserId) as any);
      if (!assignments || assignments.length === 0) {
        setBlocks([]);
        setUpcomingCount(0);
        setDashLoading(false);
        return;
      }
      const noteMap: Record<string, string> = {};
      assignments.forEach((a: any) => { if (a.staff_note) noteMap[a.block_id] = a.staff_note; });
      const blockIds = assignments.map((a: any) => a.block_id);

      const { data: blks } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, end_time, item_date, trip_id, location_name")
        .in("id", blockIds) as any);
      if (!blks || blks.length === 0) {
        setBlocks([]);
        setDashLoading(false);
        return;
      }
      const tripIds = [...new Set(blks.map((b: any) => b.trip_id))];
      const { data: trips } = await supabase.from("trips").select("id, name, destination, start_date").in("id", tripIds as string[]);
      const tripMap = new Map((trips || []).map((t) => [t.id, t]));

      const mapped: AssignedBlock[] = blks.map((b: any) => {
        const trip = tripMap.get(b.trip_id);
        return {
          blockId: b.id,
          blockTitle: b.title,
          startTime: b.start_time,
          endTime: b.end_time,
          itemDate: b.item_date,
          tripId: b.trip_id,
          tripName: trip?.name || "Unknown Event",
          destination: trip?.destination || null,
          locationName: b.location_name,
          note: noteMap[b.id] || null,
        };
      });

      let upcoming = 0;
      mapped.forEach((b) => {
        if (b.itemDate) {
          const d = parseISO(b.itemDate);
          if (isAfter(d, now) && isBefore(d, twoWeeksOut)) upcoming++;
        }
      });
      setUpcomingCount(upcoming);
      mapped.sort((a, b) => (a.itemDate || "").localeCompare(b.itemDate || ""));
      setBlocks(mapped);
      setDashLoading(false);
    };
    fetchDash();
  }, [staffUserId, activeTab]);

  /* ---- Fetch events data ---- */
  useEffect(() => {
    if (!staffUserId || activeTab !== "events") return;
    setEventsLoading(true);
    const fetchEvents = async () => {
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id")
        .eq("user_id", staffUserId) as any);
      if (!assignments || assignments.length === 0) { setEvents([]); setEventsLoading(false); return; }

      const blockIds = assignments.map((a: any) => a.block_id);
      const { data: blks } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, item_date, trip_id")
        .in("id", blockIds) as any);
      if (!blks || blks.length === 0) { setEvents([]); setEventsLoading(false); return; }

      const tripIds = [...new Set(blks.map((b: any) => b.trip_id))];
      const { data: trips } = await supabase.from("trips").select("id, name, destination, start_date, end_date, status").in("id", tripIds as string[]);

      const eventMap = new Map<string, AssignedEvent>();
      for (const trip of (trips || [])) {
        const assignedBlockIds = new Set(blockIds);
        const tripBlocks = blks.filter((b: any) => b.trip_id === trip.id && assignedBlockIds.has(b.id))
          .map((b: any) => ({ id: b.id, title: b.title, startTime: b.start_time, itemDate: b.item_date }));
        eventMap.set(trip.id, {
          tripId: trip.id, tripName: trip.name, destination: trip.destination,
          startDate: trip.start_date, endDate: trip.end_date, status: trip.status, blocks: tripBlocks,
        });
      }
      setEvents(Array.from(eventMap.values()).sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "")));
      setEventsLoading(false);
    };
    fetchEvents();
  }, [staffUserId, activeTab]);

  /* ---- Upcoming blocks for dashboard ---- */
  const upcomingBlocks = useMemo(() => {
    const now = new Date();
    const twoWeeks = addDays(now, 14);
    return blocks
      .filter((b) => b.itemDate && isAfter(parseISO(b.itemDate), now) && isBefore(parseISO(b.itemDate), twoWeeks))
      .slice(0, 8);
  }, [blocks]);

  /* ---- Auth guard (after all hooks) ---- */
  if (authLoading) return <FullPageLoader />;
  if (role !== "admin" && role !== "super_admin") return <Navigate to="/dashboard" replace />;
  if (!staffUserId) return <Navigate to="/admin/staff" replace />;

  return (
    <>
      <Helmet>
        <title>Staff Preview – {staffName} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="h-screen flex bg-muted overflow-hidden">
        {/* Sidebar – mirrors StaffLayout */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 bg-primary text-primary-foreground flex flex-col transition-transform lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } lg:static lg:h-screen`}
        >
          <div className="p-6 border-b border-navy-light flex items-center justify-center">
            <img src={logoWhite} alt="EventQuo" className="h-10" />
          </div>
          <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => { setTab(item.key); setSidebarOpen(false); }}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors w-full text-left ${
                    active
                      ? "bg-navy-light text-accent"
                      : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="p-3 border-t border-navy-light">
            <Link
              to="/admin/staff"
              className="flex items-center gap-2 px-4 py-2.5 rounded-sm text-sm font-sans text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground transition-colors w-full"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Admin
            </Link>
          </div>
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Main content */}
        <div className="flex-1 flex flex-col h-screen overflow-hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:bg-navy-light transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Preview banner */}
          <div className="bg-accent/15 border-b border-accent/25 px-4 py-2 flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="text-xs border-accent text-accent">Staff Preview</Badge>
            <span className="text-sm text-muted-foreground">
              Viewing portal as <strong className="text-foreground">{staffName}</strong>
            </span>
            <Link to="/admin/staff" className="ml-auto text-xs text-muted-foreground hover:text-foreground underline">
              ← Back to Staff
            </Link>
          </div>

          <main className="flex-1 overflow-auto p-3 sm:p-6 lg:p-8">
            {activeTab === "dashboard" && (
              <DashboardTab
                loading={dashLoading}
                staffName={staffName}
                hourlyRate={hourlyRate}
                ytdEarnings={ytdEarnings}
                totalHours={totalHours}
                upcomingCount={upcomingCount}
                upcomingBlocks={upcomingBlocks}
              />
            )}
            {activeTab === "events" && (
              <EventsTab loading={eventsLoading} events={events} staffUserId={staffUserId} />
            )}
            {activeTab !== "dashboard" && activeTab !== "events" && (
              <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
                <p className="text-muted-foreground text-sm">
                  This tab is view-only in preview mode. The staff member would see their{" "}
                  <strong>{navItems.find((n) => n.key === activeTab)?.label || activeTab}</strong> here.
                </p>
              </div>
            )}
          </main>
        </div>
      </div>
    </>
  );
};

/* ================================================================== */
/* Dashboard Tab                                                       */
/* ================================================================== */

interface DashboardTabProps {
  loading: boolean;
  staffName: string;
  hourlyRate: number | null;
  ytdEarnings: number;
  totalHours: number;
  upcomingCount: number;
  upcomingBlocks: AssignedBlock[];
}

const DashboardTab = ({ loading, staffName, hourlyRate, ytdEarnings, totalHours, upcomingCount, upcomingBlocks }: DashboardTabProps) => {
  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  const statCards = [
    { label: "YTD Earnings", value: `$${ytdEarnings.toLocaleString("en-US", { minimumFractionDigits: 2 })}`, icon: DollarSign, accent: "bg-accent/15 text-accent" },
    { label: "Hours Worked", value: `${totalHours}h`, icon: Clock, accent: "bg-icon-sky/20 text-icon-sky" },
    { label: "Upcoming (2 wk)", value: upcomingCount, icon: TrendingUp, accent: "bg-icon-sage/20 text-icon-mint" },
    { label: "Hourly Rate", value: hourlyRate != null ? `$${hourlyRate.toFixed(2)}` : "—", icon: Briefcase, accent: "bg-icon-champagne/20 text-icon-taupe" },
  ];

  return (
    <>
      <div className="mb-8">
        <h1 className="text-2xl font-serif font-medium text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Overview for {staffName}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((s) => (
          <div key={s.label} className="bg-background border border-border rounded-sm p-5">
            <div className={`w-10 h-10 rounded-xl ${s.accent} flex items-center justify-center mb-3`}>
              <s.icon className="w-5 h-5" />
            </div>
            <p className="text-xl font-semibold text-foreground">{s.value}</p>
            <p className="text-[11px] tracking-widest uppercase text-muted-foreground mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground">Upcoming Assignments</h2>
      </div>
      {upcomingBlocks.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
          <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No upcoming assignments in the next 2 weeks.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {upcomingBlocks.map((b) => (
            <div key={b.blockId} className="bg-background border border-border rounded-sm p-4 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-accent/15 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-5 h-5 text-accent" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{b.blockTitle}</p>
                <p className="text-sm text-muted-foreground">{b.tripName}</p>
                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                  {b.itemDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {format(parseISO(b.itemDate), "MMM d, yyyy")}
                    </span>
                  )}
                  {b.startTime && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {b.startTime.slice(0, 5)}
                    </span>
                  )}
                  {b.destination && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {b.destination}
                    </span>
                  )}
                </div>
                {b.note && <p className="text-xs text-muted-foreground/80 mt-1 italic">📋 {b.note}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

/* ================================================================== */
/* Events Tab                                                          */
/* ================================================================== */

interface EventsTabProps {
  loading: boolean;
  events: AssignedEvent[];
  staffUserId: string;
}

const EventsTab = ({ loading, events, staffUserId }: EventsTabProps) => {
  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <>
      <div className="mb-8">
        <h1 className="text-2xl font-serif font-medium text-foreground">My Assigned Events</h1>
        <p className="text-sm text-muted-foreground mt-1">Events and time blocks assigned to this staff member.</p>
      </div>

      {events.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
          <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No events assigned to this staff member.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {events.map((event) => (
            <div
              key={event.tripId}
              className="bg-background border border-border rounded-sm p-6 hover:border-accent/50 transition-colors"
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
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default AdminStaffPreview;
