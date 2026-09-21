import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PLAN_TIERS } from "@/hooks/useAuth";
import {
  Users, Building2, TrendingUp, DollarSign, Eye, Globe, FileText,
  ArrowUpRight, ArrowDownRight, Activity, Calendar, UserPlus, MapPin, CreditCard, RefreshCw,
  ShieldOff, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { format, subDays, startOfDay, eachDayOfInterval, isSameDay } from "date-fns";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell,
} from "recharts";

/* ── types ── */
interface OrgRow {
  id: string; name: string; plan: string; is_active: boolean;
  trial_ends_at: string | null; created_at: string; stripe_subscription_id: string | null;
  previous_plan?: string | null;
  mrr_cents: number;
}
interface PageViewRow { created_at: string; path: string; referrer: string | null; country: string | null; region: string | null; city: string | null; ip_address: string | null }
interface TripRow { id: string; created_at: string; status: string; destination: string | null }
interface ClientRow { id: string; created_at: string; client_type: string }

const EXCLUDED_PREFIXES = ["/admin", "/super-admin", "/staff"];
const isMarketingView = (path: string) => !EXCLUDED_PREFIXES.some((p) => path.toLowerCase().startsWith(p));

/* ── colours ── */
const blue = "hsl(215,90%,58%)";
const green = "hsl(150,60%,50%)";
const amber = "hsl(40,85%,55%)";
const purple = "hsl(270,65%,60%)";
const rose = "hsl(350,70%,58%)";
const cyan = "hsl(185,70%,50%)";
const PIE_COLORS = [blue, green, amber, purple, rose, cyan];

const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round(((a - b) / b) * 100));

/* ── Glassmorphism card ── */
const GlassCard = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div
    className={`rounded-2xl p-5 ${className}`}
    style={{
      background: "rgba(255,255,255,0.03)",
      border: "1px solid rgba(255,255,255,0.06)",
      backdropFilter: "blur(12px)",
    }}
  >
    {children}
  </div>
);

const SuperAdminOverview = () => {
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [pageViews, setPageViews] = useState<PageViewRow[]>([]);
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [adminCount, setAdminCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 14 | 30>(30);
  const [excludedIps, setExcludedIps] = useState<string[]>([]);
  const [myIp, setMyIp] = useState<string | null>(null);
  const [excludingIp, setExcludingIp] = useState(false);
  const [syncingMrr, setSyncingMrr] = useState(false);

  const handleSyncMrr = async () => {
    setSyncingMrr(true);
    try {
      const { data, error } = await supabase.functions.invoke("sync-all-mrr");
      if (error) throw error;
      toast.success(`MRR synced for ${data?.updated || 0} organizations`);
      await fetchData();
    } catch (e: any) {
      toast.error("Sync failed: " + (e.message || "Unknown error"));
    } finally {
      setSyncingMrr(false);
    }
  };

  const fetchData = async () => {
    const since = subDays(new Date(), 90).toISOString();
    const [orgsR, pvR, tripsR, clientsR, adminsR] = await Promise.all([
      supabase.from("organizations").select("id, name, plan, is_active, trial_ends_at, created_at, stripe_subscription_id, mrr_cents, previous_plan"),
      supabase.from("page_views").select("created_at, path, referrer, country, region, city, ip_address").gte("created_at", since).order("created_at", { ascending: false }).limit(10000),
      supabase.from("trips").select("id, created_at, status, destination"),
      supabase.from("clients").select("id, created_at, client_type"),
      supabase.from("user_roles").select("id").eq("role", "admin"),
    ]);
    setOrgs(orgsR.data || []);
    setPageViews((pvR.data || []).filter((v: any) => isMarketingView(v.path) && (!v.ip_address || !excludedIps.includes(v.ip_address))));
    setTrips(tripsR.data || []);
    setClients(clientsR.data || []);
    setAdminCount(adminsR.data?.length || 0);
    setLoading(false);
  };

  useEffect(() => {
    const init = async () => {
      const { data: ips } = await supabase.from("excluded_ips").select("ip_address") as any;
      setExcludedIps((ips || []).map((r: any) => r.ip_address));
      try { const res = await fetch("https://api.ipify.org?format=json"); setMyIp((await res.json()).ip); } catch {}
    };
    init();
    fetchData();
    const interval = setInterval(fetchData, 30_000);
    const channel = supabase
      .channel('page-views-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'page_views' }, () => fetchData())
      .subscribe();
    return () => { clearInterval(interval); supabase.removeChannel(channel); };
  }, []);

  const handleExcludeMyIp = async () => {
    if (!myIp) return;
    setExcludingIp(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("excluded_ips").insert({ ip_address: myIp, label: "My IP (auto-detected)", created_by: user?.id } as any);
    if (error) { error.code === "23505" ? toast.info("IP already excluded") : toast.error("Failed to exclude IP"); }
    else { toast.success(`IP ${myIp} excluded`); setExcludedIps((prev) => [...prev, myIp]); }
    setExcludingIp(false);
  };

  /* ── derived stats ── */
  const now = new Date();
  const rangeStart = startOfDay(subDays(now, range));
  const prevStart = startOfDay(subDays(now, range * 2));
  const viewsInRange = pageViews.filter((v) => new Date(v.created_at) >= rangeStart);
  const viewsPrev = pageViews.filter((v) => { const d = new Date(v.created_at); return d >= prevStart && d < rangeStart; });
  const totalOrgs = orgs.length;
  const PAID_PLANS = ["package_one", "starter", "package_two", "professional", "package_three", "business"];
  const activeOrgs = orgs.filter((o) => o.is_active && PAID_PLANS.includes(o.plan)).length;
  const trialOrgs = orgs.filter((o) => o.plan === "trial" && (!o.trial_ends_at || new Date(o.trial_ends_at) >= now)).length;
  const expiredTrials = orgs.filter(
    (o) =>
      (o.plan === "trial" || o.previous_plan === "trial") &&
      o.trial_ends_at &&
      new Date(o.trial_ends_at) < now
  ).length;

  const mrrEstimate = useMemo(() => {
    let mrr = 0;
    for (const org of orgs) {
      if (org.plan === "trial" || !org.is_active) continue;
      if (org.mrr_cents > 0) {
        mrr += org.mrr_cents / 100;
      } else {
        // Fallback to list price for orgs without Stripe data yet
        for (const tier of Object.values(PLAN_TIERS)) {
          if (org.plan === tier.name) { mrr += tier.price; break; }
        }
      }
    }
    return mrr;
  }, [orgs]);

  const newOrgsInRange = orgs.filter((o) => new Date(o.created_at) >= rangeStart).length;
  const newOrgsPrev = orgs.filter((o) => { const d = new Date(o.created_at); return d >= prevStart && d < rangeStart; }).length;

  /* ── chart data ── */
  const days = eachDayOfInterval({ start: rangeStart, end: now });
  const viewChartData = days.map((day) => ({
    date: format(day, "MMM d"),
    views: viewsInRange.filter((v) => isSameDay(new Date(v.created_at), day)).length,
  }));
  const orgChartData = days.map((day) => ({
    date: format(day, "MMM d"),
    signups: orgs.filter((o) => isSameDay(new Date(o.created_at), day)).length,
  }));

  const topPages = useMemo(() => {
    const c: Record<string, number> = {};
    viewsInRange.forEach((v) => { c[v.path] = (c[v.path] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([path, count]) => ({ path, count }));
  }, [viewsInRange]);

  const topReferrers = useMemo(() => {
    const c: Record<string, number> = {};
    viewsInRange.forEach((v) => {
      let s = "Direct";
      if (v.referrer) { try { s = new URL(v.referrer).hostname.replace(/^www\./, ""); } catch { s = v.referrer; } }
      c[s] = (c[s] || 0) + 1;
    });
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([source, count]) => ({ source, count }));
  }, [viewsInRange]);

  const topLocations = useMemo(() => {
    const c: Record<string, number> = {};
    viewsInRange.forEach((v) => {
      if (!v.country) return;
      const label = [v.city, v.region, v.country].filter(Boolean).join(", ");
      c[label] = (c[label] || 0) + 1;
    });
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([location, count]) => ({ location, count }));
  }, [viewsInRange]);

  const planDistribution = useMemo(() => {
    const c: Record<string, number> = {};
    orgs.forEach((o) => {
      const label = o.plan === "trial" ? (o.trial_ends_at && new Date(o.trial_ends_at) < now ? "Expired Trial" : "Trial") : o.plan;
      c[label] = (c[label] || 0) + 1;
    });
    return Object.entries(c).map(([name, value]) => ({ name, value }));
  }, [orgs]);

  const recentOrgs = useMemo(() =>
    [...orgs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5),
  [orgs]);

  // Anyone who has ever started a trial — including trials that lapsed and were moved to Canceled
  const trialSignups = orgs.filter(
    (o) => o.plan === "trial" || o.previous_plan === "trial" || !!o.trial_ends_at
  ).length;
  // Anyone whose access has lapsed: deactivated orgs + trials past their end date
  const expiredSubscribers = orgs.filter(
    (o) => !o.is_active || (o.plan === "trial" && o.trial_ends_at && new Date(o.trial_ends_at) < now)
  ).length;


  const stats = [
    { label: "Trial Signups", value: trialSignups, change: null, icon: Users, gradient: "from-blue-500 to-cyan-500" },
    { label: "Expired Subscribers", value: expiredSubscribers, change: null, icon: UserPlus, gradient: "from-rose-500 to-red-500" },
    { label: "Active Subscribers", value: activeOrgs, change: null, icon: CreditCard, gradient: "from-purple-500 to-indigo-500" },
    { label: "Est. MRR", value: `$${mrrEstimate.toFixed(0)}`, change: null, icon: DollarSign, gradient: "from-amber-500 to-orange-500" },
  ];



  const secondaryStats = [
    { label: "Organizations", value: totalOrgs, icon: Building2 },
    { label: "Active Trials", value: trialOrgs, icon: Calendar },
    { label: "Expired Trials", value: expiredTrials, icon: Activity },
    { label: "Planners", value: adminCount, icon: Users },
    { label: "Clients", value: clients.length, icon: UserPlus },
    { label: "Events", value: trips.length, icon: MapPin },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
      </div>
    );
  }

  const tooltipStyle = {
    background: "rgba(15,19,35,0.95)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 12,
    fontSize: 12,
    color: "#fff",
    backdropFilter: "blur(12px)",
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Platform Overview</h1>
          <p className="text-white/40 text-sm mt-1">Real-time analytics & management</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleSyncMrr}
            disabled={syncingMrr}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/20 transition-all"
          >
            {syncingMrr ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            Sync MRR
          </button>
          {myIp && !excludedIps.includes(myIp) && (
            <button
              onClick={handleExcludeMyIp}
              disabled={excludingIp}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 transition-all"
            >
              {excludingIp ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldOff className="w-3 h-3" />}
              Exclude My IP
            </button>
          )}
          {myIp && excludedIps.includes(myIp) && (
            <span className="text-[10px] text-white/30">IP excluded ✓</span>
          )}
        </div>
      </div>

      {/* Primary stat cards — always all-time / fixed, not affected by range */}
      <div className="rounded-2xl p-4 sm:p-5" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <p className="text-[11px] uppercase tracking-wider text-white/40 font-semibold mb-3">Platform Totals</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {stats.map((s) => (
            <GlassCard key={s.label} className="relative overflow-hidden">
              <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full bg-gradient-to-br ${s.gradient} opacity-[0.08] blur-2xl`} />
              <div className="flex items-center justify-between mb-3">
                <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${s.gradient} flex items-center justify-center shadow-lg`}>
                  <s.icon className="w-4 h-4 text-white" />
                </div>
                {s.change !== null && (
                  <div className={`flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-semibold ${
                    s.change >= 0 ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                  }`}>
                    {s.change >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                    {Math.abs(s.change)}%
                  </div>
                )}
              </div>
              <p className="text-2xl sm:text-3xl font-bold text-white">{s.value}</p>
              <p className="text-[11px] text-white/40 font-medium mt-1 uppercase tracking-wider">{s.label}</p>
            </GlassCard>
          ))}
        </div>
      </div>

      {/* Range selector — controls everything below */}
      <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
        <p className="text-sm font-semibold text-white/70">Activity — last {range} days</p>
        <div className="flex gap-1 p-1 rounded-xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
          {([7, 14, 30] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3.5 py-1.5 text-xs rounded-lg font-semibold transition-all ${
                range === r
                  ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white shadow-lg shadow-blue-500/25"
                  : "text-white/40 hover:text-white/70"
              }`}
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-4">

        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
              <Eye className="w-3.5 h-3.5 text-white" />
            </div>
            <h3 className="text-sm font-semibold text-white">Daily Page Views</h3>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={viewChartData}>
                <defs>
                  <linearGradient id="viewGrad2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={blue} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={blue} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "rgba(255,255,255,0.5)" }} />
                <Area type="monotone" dataKey="views" stroke={blue} fill="url(#viewGrad2)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
              <UserPlus className="w-3.5 h-3.5 text-white" />
            </div>
            <h3 className="text-sm font-semibold text-white">New Signups</h3>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orgChartData}>
                <XAxis dataKey="date" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "rgba(255,255,255,0.5)" }} />
                <Bar dataKey="signups" fill={green} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {secondaryStats.map((s) => (
          <GlassCard key={s.label} className="text-center !p-4">
            <s.icon className="w-4 h-4 mx-auto mb-2 text-white/40" />
            <p className="text-xl sm:text-2xl font-bold text-white">{s.value}</p>
            <p className="text-[10px] text-white/35 font-semibold mt-1 uppercase tracking-wider">{s.label}</p>
          </GlassCard>
        ))}
      </div>

      {/* Bottom insights grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Top Pages */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-500 flex items-center justify-center">
              <Globe className="w-3 h-3 text-white" />
            </div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Top Pages</h3>
          </div>
          {topPages.length === 0 ? (
            <p className="text-white/30 text-sm">No data yet</p>
          ) : (
            <div className="space-y-2.5">
              {topPages.map((p, i) => {
                const max = topPages[0]?.count || 1;
                return (
                  <div key={p.path} className="flex items-center gap-2.5">
                    <span className="text-white/20 text-[10px] font-bold w-4 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[12px] text-white/80 truncate">{p.path}</span>
                        <span className="text-[10px] text-white/40 ml-2 shrink-0">{p.count}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/[0.06]">
                        <div className="h-1 rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all" style={{ width: `${(p.count / max) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>

        {/* Plan Distribution */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center">
              <FileText className="w-3 h-3 text-white" />
            </div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Plans</h3>
          </div>
          {planDistribution.length === 0 ? (
            <p className="text-white/30 text-sm">No data</p>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-28 h-28 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={planDistribution} dataKey="value" cx="50%" cy="50%" innerRadius={28} outerRadius={50} paddingAngle={2}>
                      {planDistribution.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 w-full">
                {planDistribution.map((p, i) => (
                  <div key={p.name} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-[12px] text-white/60 flex-1">{p.name}</span>
                    <span className="text-[12px] text-white font-bold">{p.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </GlassCard>

        {/* Recent Signups */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center">
              <TrendingUp className="w-3 h-3 text-white" />
            </div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Recent Signups</h3>
          </div>
          {recentOrgs.length === 0 ? (
            <p className="text-white/30 text-sm">No data</p>
          ) : (
            <div className="space-y-3">
              {recentOrgs.map((org) => {
                const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < now;
                return (
                  <div key={org.id} className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-[13px] text-white font-medium truncate">{org.name}</p>
                      <p className="text-[10px] text-white/30">{format(new Date(org.created_at), "MMM d, yyyy")}</p>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-lg font-bold shrink-0 ${
                      trialExpired ? "bg-red-500/15 text-red-400" : org.plan === "trial" ? "bg-amber-500/15 text-amber-400" : "bg-emerald-500/15 text-emerald-400"
                    }`}>
                      {trialExpired ? "Expired" : org.plan}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>

        {/* Top Referrers */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center">
              <ArrowUpRight className="w-3 h-3 text-white" />
            </div>
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Referrers</h3>
          </div>
          {topReferrers.length === 0 ? (
            <p className="text-white/30 text-sm">No data</p>
          ) : (
            <div className="space-y-2.5">
              {topReferrers.map((r, i) => {
                const max = topReferrers[0]?.count || 1;
                return (
                  <div key={r.source} className="flex items-center gap-2.5">
                    <span className="text-white/20 text-[10px] font-bold w-4 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[12px] text-white/80 truncate">{r.source}</span>
                        <span className="text-[10px] text-white/40 ml-2 shrink-0">{r.count}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-white/[0.06]">
                        <div className="h-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all" style={{ width: `${(r.count / max) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Visitor Locations */}
      <GlassCard>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-rose-500 to-pink-500 flex items-center justify-center">
            <MapPin className="w-3 h-3 text-white" />
          </div>
          <h3 className="text-xs font-semibold text-white uppercase tracking-wider">Visitor Locations</h3>
        </div>
        {topLocations.length === 0 ? (
          <p className="text-white/30 text-sm">No location data yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {topLocations.map((loc, i) => (
              <div
                key={loc.location}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.04)" }}
              >
                <span className="text-lg font-bold text-white/15">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] text-white/80 truncate">{loc.location}</p>
                  <p className="text-[10px] text-white/30">{loc.count} view{loc.count !== 1 ? "s" : ""}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};

export default SuperAdminOverview;
