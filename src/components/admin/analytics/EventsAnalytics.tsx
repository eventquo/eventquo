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
  inquiry: "hsl(var(--chart-1))",
  proposal: "hsl(var(--chart-2))",
  confirmed: "hsl(var(--chart-3))",
  in_progress: "hsl(var(--chart-4))",
  completed: "hsl(var(--chart-5))",
  cancelled: "hsl(var(--muted-foreground))",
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
      color: STATUS_COLORS[key] || "hsl(var(--chart-5))",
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
    { label: "Total Events", value: stats.total, icon: Calendar, color: "text-primary" },
    { label: "Confirmed", value: stats.confirmed, icon: CheckCircle2, color: "text-emerald-500" },
    { label: "Upcoming", value: stats.upcoming, icon: Clock, color: "text-blue-500" },
    { label: "Total Budget", value: `$${stats.totalRevenue.toLocaleString()}`, icon: TrendingUp, color: "text-amber-500" },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(s => (
          <Card key={s.label} className="p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg bg-muted flex items-center justify-center ${s.color}`}>
              <s.icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Events Created (Last 6 Months)</h3>
          {monthlyEvents.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyEvents}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Event Pipeline</h3>
          {statusBreakdown.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={statusBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} strokeWidth={2} stroke="hsl(var(--card))">
                    {statusBreakdown.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-2">
                {statusBreakdown.map(t => (
                  <div key={t.name} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: t.color }} />
                    <span className="text-muted-foreground">{t.name}</span>
                    <span className="font-semibold text-foreground ml-auto">{t.value}</span>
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
