import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Calendar, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

interface Event {
  id: string;
  status: string;
  start_date: string | null;
  created_at: string;
  budget: number | null;
}

const STATUS_COLORS: Record<string, string> = {
  inquiry: "hsl(var(--icon-champagne))",
  proposal: "hsl(var(--icon-sky))",
  confirmed: "hsl(var(--icon-sage))",
  in_progress: "hsl(var(--icon-lavender))",
  completed: "hsl(var(--icon-mint))",
  cancelled: "hsl(var(--icon-rose))",
};

const STATUS_LABELS: Record<string, string> = {
  inquiry: "Inquiry",
  proposal: "Proposal",
  confirmed: "Confirmed",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const EventsAnalytics = () => {
  const { orgId } = useOrgId();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    supabase
      .from("trips")
      .select("id, status, start_date, created_at, budget")
      .eq("org_id", orgId)
      .then(({ data }) => {
        setEvents((data as Event[]) || []);
        setLoading(false);
      });
  }, [orgId]);

  const stats = useMemo(() => {
    const total = events.length;
    const confirmed = events.filter(e => e.status === "confirmed").length;
    const upcoming = events.filter(e => e.start_date && new Date(e.start_date) > new Date()).length;
    const totalRevenue = events.reduce((sum, e) => sum + (e.budget || 0), 0);
    return { total, confirmed, upcoming, totalRevenue };
  }, [events]);

  const statusBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    events.forEach(e => { counts[e.status] = (counts[e.status] || 0) + 1; });
    return Object.entries(counts).map(([key, value]) => ({
      name: STATUS_LABELS[key] || key,
      value,
      color: STATUS_COLORS[key] || "hsl(var(--icon-taupe))",
    }));
  }, [events]);

  const monthlyEvents = useMemo(() => {
    const months: Record<string, number> = {};
    events.forEach(e => {
      const d = new Date(e.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months[key] = (months[key] || 0) + 1;
    });
    return Object.entries(months)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, count]) => {
        const [y, m] = month.split("-");
        return { month: new Date(+y, +m - 1).toLocaleDateString("en-US", { month: "short" }), count };
      });
  }, [events]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  const statCards = [
    { label: "Total Events", value: stats.total, icon: Calendar, iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "Confirmed", value: stats.confirmed, icon: CheckCircle2, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
    { label: "Upcoming", value: stats.upcoming, icon: Clock, iconBg: "bg-icon-lavender", iconColor: "text-icon-bpurple" },
    { label: "Total Budget", value: `$${stats.totalRevenue.toLocaleString()}`, icon: TrendingUp, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
  ];

  return (
    <div className="space-y-6 pt-2 pb-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(s => (
          <Card key={s.label} className="p-5 border-border/60 hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl ${s.iconBg} flex items-center justify-center`}>
                <s.icon className={`w-5 h-5 ${s.iconColor}`} />
              </div>
            </div>
            <p className="text-2xl font-semibold text-foreground">{s.value}</p>
            <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{s.label}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1.5 h-5 rounded-full bg-accent" />
            <h3 className="text-sm font-semibold text-foreground">Events Created</h3>
            <span className="text-[10px] text-muted-foreground tracking-widest uppercase ml-auto">Last 6 Months</span>
          </div>
          {monthlyEvents.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyEvents} barCategoryGap="20%">
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--accent) / 0.3)" }} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 4px 12px hsl(var(--primary) / 0.08)" }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>

        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1.5 h-5 rounded-full bg-icon-bpurple" />
            <h3 className="text-sm font-semibold text-foreground">Event Pipeline</h3>
          </div>
          {statusBreakdown.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={statusBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} strokeWidth={2} stroke="hsl(var(--card))">
                    {statusBreakdown.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 4px 12px hsl(var(--primary) / 0.08)" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-3">
                {statusBreakdown.map(t => (
                  <div key={t.name} className="flex items-center gap-2.5 text-xs">
                    <span className="w-3 h-3 rounded-md" style={{ background: t.color }} />
                    <span className="text-muted-foreground">{t.name}</span>
                    <span className="font-semibold text-foreground ml-auto tabular-nums">{t.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>
      </div>
    </div>
  );
};

export default EventsAnalytics;
