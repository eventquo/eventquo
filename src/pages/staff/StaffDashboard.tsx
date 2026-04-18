import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import {
  DollarSign, CalendarCheck, Clock, Loader2, MapPin, Calendar,
  TrendingUp, Briefcase, HandCoins,
} from "lucide-react";
import { format, addDays, startOfYear, isAfter, isBefore, parseISO } from "date-fns";
import DndToggleCard from "@/components/DndToggleCard";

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

const StaffDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [blocks, setBlocks] = useState<AssignedBlock[]>([]);
  const [ytdEarnings, setYtdEarnings] = useState(0);
  const [totalHours, setTotalHours] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [hourlyRate, setHourlyRate] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const now = new Date();
      const yearStart = startOfYear(now);
      const twoWeeksOut = addDays(now, 14);

      // Fetch staff profile for hourly rate
      const { data: staffProfile } = await supabase
        .from("staff_profiles")
        .select("hourly_rate")
        .eq("user_id", user.id)
        .maybeSingle();
      const rate = staffProfile?.hourly_rate ?? 0;
      setHourlyRate(rate);

      // Fetch YTD timesheets
      const { data: timesheets } = await supabase
        .from("staff_timesheets")
        .select("actual_hours")
        .eq("user_id", user.id)
        .gte("created_at", yearStart.toISOString())
        .eq("status", "completed");
      const hours = (timesheets || []).reduce((s, t) => s + (t.actual_hours || 0), 0);
      setTotalHours(hours);
      setYtdEarnings(hours * rate);

      // Fetch assignments with block + trip data
      const { data: assignments } = await (supabase
        .from("staff_assignments" as any)
        .select("block_id, note") as any);

      if (!assignments || assignments.length === 0) {
        setLoading(false);
        return;
      }

      const blockIds = assignments.map((a: any) => a.block_id);
      const noteMap: Record<string, string> = {};
      assignments.forEach((a: any) => { if (a.note) noteMap[a.block_id] = a.note; });

      const { data: blockData } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, end_time, item_date, trip_id, location_name")
        .in("id", blockIds) as any);

      if (!blockData || blockData.length === 0) {
        setLoading(false);
        return;
      }

      const tripIds = [...new Set((blockData as any[]).map((b: any) => b.trip_id))];
      const { data: trips } = await supabase
        .from("trips")
        .select("id, name, destination")
        .in("id", tripIds as string[]);

      const tripMap = new Map((trips || []).map(t => [t.id, t]));

      const merged: AssignedBlock[] = (blockData as any[]).map((b: any) => {
        const trip = tripMap.get(b.trip_id);
        return {
          blockId: b.id,
          blockTitle: b.title,
          startTime: b.start_time,
          endTime: b.end_time,
          itemDate: b.item_date,
          tripId: b.trip_id,
          tripName: trip?.name || "Unknown",
          destination: trip?.destination || null,
          locationName: b.location_name,
          note: noteMap[b.id] || null,
        };
      });

      // Count upcoming (next 2 weeks)
      const upcoming = merged.filter(b => {
        if (!b.itemDate) return true;
        const d = parseISO(b.itemDate);
        return isAfter(d, addDays(now, -1)) && isBefore(d, twoWeeksOut);
      });
      setUpcomingCount(upcoming.length);

      // Sort by date
      merged.sort((a, b) => {
        if (!a.itemDate) return 1;
        if (!b.itemDate) return -1;
        return a.itemDate.localeCompare(b.itemDate);
      });
      setBlocks(merged);
      setLoading(false);
    };
    fetch();
  }, [user]);

  // Filter to next 2 weeks
  const scheduleBlocks = useMemo(() => {
    const now = new Date();
    const twoWeeksOut = addDays(now, 14);
    return blocks.filter(b => {
      if (!b.itemDate) return true;
      const d = parseISO(b.itemDate);
      return isAfter(d, addDays(now, -1)) && isBefore(d, twoWeeksOut);
    });
  }, [blocks]);

  // Group by date
  const groupedSchedule = useMemo(() => {
    const groups: Record<string, AssignedBlock[]> = {};
    scheduleBlocks.forEach(b => {
      const key = b.itemDate || "Unscheduled";
      if (!groups[key]) groups[key] = [];
      groups[key].push(b);
    });
    return Object.entries(groups).sort(([a], [b]) => {
      if (a === "Unscheduled") return 1;
      if (b === "Unscheduled") return -1;
      return a.localeCompare(b);
    });
  }, [scheduleBlocks]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Dashboard | Staff Portal | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Welcome back — here's your overview.</p>
      </div>

      {/* DND toggle (only renders if user has an assigned forward phone) */}
      <div className="mb-4">
        <DndToggleCard />
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-background border border-border rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-[hsl(var(--icon-sage)/0.15)] flex items-center justify-center">
              <DollarSign className="w-4 h-4 text-[hsl(var(--icon-sage))]" />
            </div>
            <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">YTD Earnings</span>
          </div>
          <p className="text-2xl font-serif font-semibold text-foreground">${ytdEarnings.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        </div>

        <div className="bg-background border border-border rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-[hsl(var(--icon-sky)/0.15)] flex items-center justify-center">
              <Clock className="w-4 h-4 text-[hsl(var(--icon-sky))]" />
            </div>
            <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">YTD Hours</span>
          </div>
          <p className="text-2xl font-serif font-semibold text-foreground">{totalHours.toFixed(1)}h</p>
        </div>

        <div className="bg-background border border-border rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-[hsl(var(--icon-champagne)/0.15)] flex items-center justify-center">
              <HandCoins className="w-4 h-4 text-[hsl(var(--icon-champagne))]" />
            </div>
            <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">Hourly Rate</span>
          </div>
          <p className="text-2xl font-serif font-semibold text-foreground">${(hourlyRate ?? 0).toFixed(2)}/hr</p>
        </div>

        <div className="bg-background border border-border rounded-lg p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-[hsl(var(--icon-lavender)/0.15)] flex items-center justify-center">
              <Briefcase className="w-4 h-4 text-[hsl(var(--icon-lavender))]" />
            </div>
            <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">Next 2 Weeks</span>
          </div>
          <p className="text-2xl font-serif font-semibold text-foreground">{upcomingCount} shift{upcomingCount !== 1 ? "s" : ""}</p>
        </div>
      </div>

      {/* Upcoming Schedule */}
      <div className="bg-background border border-border rounded-lg p-6 mb-8">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-5">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[hsl(var(--icon-sky)/0.15)]">
            <CalendarCheck className="w-4 h-4 text-[hsl(var(--icon-sky))]" />
          </span>
          Upcoming Schedule
        </h2>

        {groupedSchedule.length === 0 ? (
          <div className="border-2 border-dashed border-border rounded-lg p-10 text-center">
            <CalendarCheck className="w-7 h-7 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground font-sans text-sm">No shifts in the next 2 weeks.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedSchedule.map(([date, items]) => (
              <div key={date}>
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">
                    {date === "Unscheduled" ? "Unscheduled" : format(parseISO(date), "EEEE, MMM d")}
                  </span>
                </div>
                <div className="space-y-2 ml-5">
                  {items.map((block) => (
                    <Link
                      key={block.blockId}
                      to={`/staff/events/${block.tripId}`}
                      className="flex items-center gap-4 bg-card border border-border rounded-lg px-4 py-3 hover:border-accent/50 transition-colors group"
                    >
                      <div className="shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Clock className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground group-hover:text-accent transition-colors">{block.blockTitle}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {block.tripName}
                          {block.locationName && ` · ${block.locationName}`}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {block.startTime && (
                          <span className="text-xs font-mono text-accent bg-accent/10 px-2 py-0.5 rounded-full">
                            {block.startTime.slice(0, 5)}
                            {block.endTime ? ` – ${block.endTime.slice(0, 5)}` : ""}
                          </span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default StaffDashboard;
