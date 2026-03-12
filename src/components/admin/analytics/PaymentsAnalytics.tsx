import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { DollarSign, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
}

const STATUS_COLORS: Record<string, string> = {
  paid: "hsl(var(--icon-sage))",
  pending: "hsl(var(--icon-champagne))",
  overdue: "hsl(var(--icon-rose))",
  cancelled: "hsl(var(--icon-lavender))",
  refunded: "hsl(var(--icon-sky))",
};

const PaymentsAnalytics = () => {
  const { orgId } = useOrgId();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    (supabase.from("payments") as any)
      .select("id, amount, currency, status, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .then(({ data }: any) => {
        setPayments((data as Payment[]) || []);
        setLoading(false);
      });
  }, [orgId]);

  const stats = useMemo(() => {
    const totalRevenue = payments.filter(p => p.status === "paid").reduce((s, p) => s + p.amount, 0);
    const pending = payments.filter(p => p.status === "pending").reduce((s, p) => s + p.amount, 0);
    const paidCount = payments.filter(p => p.status === "paid").length;
    const total = payments.length;
    return { totalRevenue, pending, paidCount, total };
  }, [payments]);

  const statusBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    payments.forEach(p => { counts[p.status] = (counts[p.status] || 0) + 1; });
    return Object.entries(counts).map(([key, value]) => ({
      name: key.charAt(0).toUpperCase() + key.slice(1),
      value,
      color: STATUS_COLORS[key] || "hsl(var(--icon-taupe))",
    }));
  }, [payments]);

  const monthlyRevenue = useMemo(() => {
    const months: Record<string, number> = {};
    payments.filter(p => p.status === "paid").forEach(p => {
      const d = new Date(p.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      months[key] = (months[key] || 0) + p.amount;
    });
    return Object.entries(months)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => {
        const [y, m] = month.split("-");
        return { month: new Date(+y, +m - 1).toLocaleDateString("en-US", { month: "short" }), amount: Math.round(amount) };
      });
  }, [payments]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  const statCards = [
    { label: "Total Revenue", value: `$${stats.totalRevenue.toLocaleString()}`, icon: DollarSign, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
    { label: "Outstanding", value: `$${stats.pending.toLocaleString()}`, icon: Clock, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { label: "Invoices Paid", value: stats.paidCount, icon: CheckCircle2, iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "Total Invoices", value: stats.total, icon: TrendingUp, iconBg: "bg-icon-lavender", iconColor: "text-icon-bpurple" },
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
            <h3 className="text-sm font-semibold text-foreground">Revenue</h3>
            <span className="text-[10px] text-muted-foreground tracking-widest uppercase ml-auto">Last 6 Months</span>
          </div>
          {monthlyRevenue.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyRevenue} barCategoryGap="20%">
                <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" tickFormatter={v => `$${v}`} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "hsl(var(--accent) / 0.3)" }} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 4px 12px hsl(var(--primary) / 0.08)" }} formatter={(v: number) => [`$${v.toLocaleString()}`, "Revenue"]} />
                <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No data yet</p>
          )}
        </Card>

        <Card className="p-6 border-border/60">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-1.5 h-5 rounded-full bg-icon-bpurple" />
            <h3 className="text-sm font-semibold text-foreground">Invoice Status</h3>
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

export default PaymentsAnalytics;
