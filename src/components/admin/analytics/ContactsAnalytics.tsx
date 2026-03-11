import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Users, UserPlus, UserCheck, TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

interface Client {
  id: string;
  client_type: string;
  created_at: string;
  source: string | null;
}

const TYPE_COLORS: Record<string, string> = {
  lead: "hsl(var(--chart-1))",
  booked: "hsl(var(--chart-2))",
  current: "hsl(var(--chart-3))",
  past: "hsl(var(--chart-4))",
};

const TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current",
  past: "Past",
};

const ContactsAnalytics = () => {
  const { orgId } = useOrgId();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    supabase
      .from("clients")
      .select("id, client_type, created_at, source")
      .eq("org_id", orgId)
      .then(({ data }) => {
        setClients((data as Client[]) || []);
        setLoading(false);
      });
  }, [orgId]);

  const stats = useMemo(() => {
    const total = clients.length;
    const leads = clients.filter(c => c.client_type === "lead").length;
    const booked = clients.filter(c => c.client_type === "booked").length;
    const thisMonth = clients.filter(c => {
      const d = new Date(c.created_at);
      const now = new Date();
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    return { total, leads, booked, thisMonth };
  }, [clients]);

  const typeBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    clients.forEach(c => { counts[c.client_type] = (counts[c.client_type] || 0) + 1; });
    return Object.entries(counts).map(([key, value]) => ({
      name: TYPE_LABELS[key] || key,
      value,
      color: TYPE_COLORS[key] || "hsl(var(--chart-5))",
    }));
  }, [clients]);

  const monthlyGrowth = useMemo(() => {
    const months: Record<string, number> = {};
    clients.forEach(c => {
      const d = new Date(c.created_at);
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
  }, [clients]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  const statCards = [
    { label: "Total Contacts", value: stats.total, icon: Users, color: "text-primary" },
    { label: "Leads", value: stats.leads, icon: UserPlus, color: "text-amber-500" },
    { label: "Booked", value: stats.booked, icon: UserCheck, color: "text-emerald-500" },
    { label: "New This Month", value: stats.thisMonth, icon: TrendingUp, color: "text-blue-500" },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Stat Cards */}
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
        {/* Monthly Growth */}
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Contacts Added (Last 6 Months)</h3>
          {monthlyGrowth.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyGrowth}>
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

        {/* Type Breakdown */}
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Contact Types</h3>
          {typeBreakdown.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={typeBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} strokeWidth={2} stroke="hsl(var(--card))">
                    {typeBreakdown.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-2">
                {typeBreakdown.map(t => (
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

export default ContactsAnalytics;
