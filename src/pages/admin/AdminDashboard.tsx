import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Users, Map, Building2, CreditCard, ArrowRight, Calendar, TrendingUp, Clock, DollarSign } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

interface MonthlyEarning {
  month: string;
  amount: number;
}

interface Stats {
  totalClients: number;
  leads: number;
  booked: number;
  current: number;
  totalTrips: number;
  activeTrips: number;
  totalVendors: number;
  pendingPayments: number;
  totalRevenue: number;
  monthlyEarnings: MonthlyEarning[];
  recentClients: { id: string; first_name: string; last_name: string; client_type: string; created_at: string }[];
  upcomingTrips: { id: string; name: string; destination: string | null; start_date: string | null; status: string; client_id: string }[];
}

const AdminDashboard = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const [
        { data: clients },
        { data: trips },
        { data: vendors },
        { data: payments },
      ] = await Promise.all([
        supabase.from("clients").select("id, first_name, last_name, client_type, created_at").order("created_at", { ascending: false }),
        supabase.from("trips").select("id, name, destination, start_date, status, client_id").order("start_date", { ascending: true }),
        supabase.from("vendors").select("id"),
        supabase.from("payments").select("id, status, amount, created_at"),
      ]);

      const clientList = clients || [];
      const tripList = trips || [];
      const paymentList = payments || [];

      const paidPayments = paymentList.filter(p => p.status === "paid");
      const totalRevenue = paidPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

      // Build monthly earnings for last 6 months
      const monthlyMap = new window.Map<string, number>();
      const now2 = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now2.getFullYear(), now2.getMonth() - i, 1);
        const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        monthlyMap.set(key, 0);
      }
      for (const p of paidPayments) {
        const d = new Date(p.created_at);
        const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        if (monthlyMap.has(key)) {
          monthlyMap.set(key, (monthlyMap.get(key) || 0) + Number(p.amount || 0));
        }
      }
      const monthlyEarnings = Array.from(monthlyMap.entries()).map(([month, amount]) => ({ month, amount }));

      setStats({
        totalClients: clientList.length,
        leads: clientList.filter(c => c.client_type === "lead").length,
        booked: clientList.filter(c => c.client_type === "booked").length,
        current: clientList.filter(c => c.client_type === "current").length,
        totalTrips: tripList.length,
        activeTrips: tripList.filter(t => ["draft", "published", "editing"].includes(t.status)).length,
        totalVendors: (vendors || []).length,
        pendingPayments: paymentList.filter(p => p.status === "pending").length,
        totalRevenue,
        monthlyEarnings,
        recentClients: clientList.slice(0, 5),
        upcomingTrips: tripList
          .filter(t => t.start_date && new Date(t.start_date) >= new Date() && ["draft", "published", "editing"].includes(t.status))
          .slice(0, 5),
      });
      setLoading(false);
    };
    fetchStats();
  }, []);

  if (loading) return <p className="text-muted-foreground">Loading…</p>;
  if (!stats) return null;

  const statCards = [
    { label: "Total Revenue", value: `$${stats.totalRevenue.toLocaleString()}`, icon: DollarSign, to: "/admin/payments", color: "bg-accent" },
    { label: "Total Contacts", value: stats.totalClients, icon: Users, to: "/admin/clients", color: "bg-primary" },
    { label: "Active Trips", value: stats.activeTrips, icon: Map, to: "/admin/trips", color: "bg-primary" },
    { label: "Pending Payments", value: stats.pendingPayments, icon: CreditCard, to: "/admin/payments", color: "bg-destructive" },
  ];

  const quickLinks = [
    { label: "Contacts", description: "Manage all contacts", icon: Users, to: "/admin/clients" },
    { label: "Trips", description: "View & build itineraries", icon: Map, to: "/admin/trips" },
    { label: "Vendors", description: "Vendor directory", icon: Building2, to: "/admin/vendors" },
    { label: "Payments", description: "Track payments", icon: CreditCard, to: "/admin/payments" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">Welcome Back</h1>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((s) => (
          <Link
            key={s.label}
            to={s.to}
            className="bg-background border border-border rounded-sm p-5 hover:shadow-md transition-shadow group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-sm ${s.color} flex items-center justify-center`}>
                <s.icon className="w-5 h-5 text-primary-foreground" />
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <p className="text-2xl font-serif font-semibold text-foreground">{s.value}</p>
            <p className="text-xs font-sans tracking-widest uppercase text-muted-foreground mt-1">{s.label}</p>
          </Link>
        ))}
      </div>

      {/* Monthly Earnings Chart */}
      <div className="bg-background border border-border rounded-sm p-5 mb-8">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><DollarSign className="w-4 h-4 text-accent" /></span> Monthly Earnings
        </h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.monthlyEarnings}>
              <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
              <Tooltip formatter={(value: number) => [`$${value.toLocaleString()}`, "Revenue"]} />
              <Bar dataKey="amount" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Contact Breakdown */}
      <div className="grid lg:grid-cols-3 gap-4 mb-8">
        <div className="bg-background border border-border rounded-sm p-5">
          <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><TrendingUp className="w-4 h-4 text-accent" /></span> Contact Pipeline
          </h3>
          <div className="space-y-2">
            {[
              { label: "Leads", count: stats.leads, color: "bg-accent" },
              { label: "Booked", count: stats.booked, color: "bg-primary" },
              { label: "Current", count: stats.current, color: "bg-muted-foreground" },
            ].map((seg) => (
              <div key={seg.label} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full ${seg.color}`} />
                  <span className="text-sm font-sans text-foreground">{seg.label}</span>
                </div>
                <span className="text-sm font-semibold text-foreground">{seg.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Trips */}
        <div className="bg-background border border-border rounded-sm p-5 lg:col-span-2">
          <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Calendar className="w-4 h-4 text-accent" /></span> Upcoming Trips
          </h3>
          {stats.upcomingTrips.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming trips.</p>
          ) : (
            <div className="space-y-2">
              {stats.upcomingTrips.map((t) => (
                <Link
                  key={t.id}
                  to={`/admin/trips/${t.id}`}
                  className="flex items-center justify-between p-3 rounded-sm hover:bg-muted/50 transition-colors group"
                >
                  <div>
                    <p className="text-sm font-sans font-medium text-foreground group-hover:text-accent transition-colors">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.destination || "TBD"} • {t.start_date ? new Date(t.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "No date"}
                    </p>
                  </div>
                  <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                    {t.status.replace("_", " ")}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Contacts */}
      <div className="bg-background border border-border rounded-sm p-5 mb-8">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Clock className="w-4 h-4 text-accent" /></span> Recent Contacts
          </h3>
          <Link to="/admin/clients" className="text-xs text-accent hover:underline">View All →</Link>
        </div>
        <div className="space-y-2">
          {stats.recentClients.map((c) => (
            <Link
              key={c.id}
              to={`/admin/clients/${c.id}`}
              className="flex items-center justify-between p-3 rounded-sm hover:bg-muted/50 transition-colors group"
            >
              <div>
                <p className="text-sm font-sans font-medium text-foreground group-hover:text-accent transition-colors">
                  {c.first_name} {c.last_name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                {c.client_type}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Quick Links */}
      <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3">Quick Links</h3>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {quickLinks.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="bg-background border border-border rounded-sm p-4 hover:border-accent hover:shadow-sm transition-all group"
          >
            <link.icon className="w-5 h-5 text-muted-foreground group-hover:text-accent transition-colors mb-2" />
            <p className="text-sm font-sans font-medium text-foreground">{link.label}</p>
            <p className="text-xs text-muted-foreground">{link.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default AdminDashboard;
