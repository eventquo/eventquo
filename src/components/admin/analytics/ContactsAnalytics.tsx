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

interface ClientType {
  key: string;
  label: string;
  color: string;
  sort_order: number;
}

const FALLBACK_COLORS = [
  "hsl(var(--icon-champagne))",
  "hsl(var(--icon-sage))",
  "hsl(var(--icon-sky))",
  "hsl(var(--icon-lavender))",
  "hsl(var(--icon-taupe))",
];

const ContactsAnalytics = () => {
  const { orgId } = useOrgId();
  const [clients, setClients] = useState<Client[]>([]);
  const [clientTypes, setClientTypes] = useState<ClientType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    Promise.all([
      supabase
        .from("clients")
        .select("id, client_type, created_at, source")
        .eq("org_id", orgId),
      supabase
        .from("client_types")
        .select("key, label, color, sort_order")
        .eq("org_id", orgId)
        .order("sort_order"),
    ]).then(async ([clientsRes, typesRes]) => {
      // Paginate clients to avoid 1000-row cap
      let allClients: Client[] = (clientsRes.data as Client[]) || [];
      if (allClients.length === 1000) {
        let offset = 1000;
        let more = true;
        while (more) {
          const { data } = await supabase
            .from("clients")
            .select("id, client_type, created_at, source")
            .eq("org_id", orgId)
            .range(offset, offset + 999);
          const batch = (data as Client[]) || [];
          allClients = allClients.concat(batch);
          more = batch.length === 1000;
          offset += 1000;
        }
      }
      setClients(allClients);
      setClientTypes((typesRes.data as ClientType[]) || []);
      setLoading(false);
    });
  }, [orgId]);

  // Build label/color maps from custom client types
  const typeLabels = useMemo(() => {
    const map: Record<string, string> = {};
    clientTypes.forEach(t => { map[t.key] = t.label; });
    return map;
  }, [clientTypes]);

  const typeColors = useMemo(() => {
    const map: Record<string, string> = {};
    clientTypes.forEach((t, i) => { map[t.key] = t.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length]; });
    return map;
  }, [clientTypes]);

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
      name: typeLabels[key] || key.charAt(0).toUpperCase() + key.slice(1),
      value,
      color: typeColors[key] || "hsl(var(--icon-taupe))",
    }));
  }, [clients, typeLabels, typeColors]);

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
    { label: "Total Contacts", value: stats.total, icon: Users, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
    { label: "Leads", value: stats.leads, icon: UserPlus, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { label: "Booked", value: stats.booked, icon: UserCheck, iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "New This Month", value: stats.thisMonth, icon: TrendingUp, iconBg: "bg-icon-lavender", iconColor: "text-icon-bpurple" },
  ];

  return (
    <div className="space-y-6 pt-2 pb-8">
      {/* Stat Cards */}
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
        {/* Monthly Growth */}
        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1.5 h-5 rounded-full bg-accent" />
            <h3 className="text-sm font-semibold text-foreground">Contacts Added</h3>
            <span className="text-[10px] text-muted-foreground tracking-widest uppercase ml-auto">Last 6 Months</span>
          </div>
          {monthlyGrowth.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyGrowth} barCategoryGap="20%">
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "hsl(var(--accent) / 0.3)" }}
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 4px 12px hsl(var(--primary) / 0.08)" }}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>

        {/* Type Breakdown */}
        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1.5 h-5 rounded-full bg-icon-bpurple" />
            <h3 className="text-sm font-semibold text-foreground">Contact Types</h3>
          </div>
          {typeBreakdown.length > 0 ? (
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={typeBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} strokeWidth={2} stroke="hsl(var(--card))">
                    {typeBreakdown.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 4px 12px hsl(var(--primary) / 0.08)" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-col gap-3">
                {typeBreakdown.map(t => (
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

export default ContactsAnalytics;
