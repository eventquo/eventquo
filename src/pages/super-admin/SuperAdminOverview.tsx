import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PLAN_TIERS } from "@/hooks/useAuth";
import {
  Users, Building2, TrendingUp, DollarSign, Eye, Globe, FileText,
  ArrowUpRight, ArrowDownRight, Activity, Calendar, UserPlus, MapPin, CreditCard,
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
  id: string;
  name: string;
  plan: string;
  is_active: boolean;
  trial_ends_at: string | null;
  created_at: string;
  stripe_subscription_id: string | null;
}
interface PageViewRow { created_at: string; path: string; referrer: string | null; country: string | null; region: string | null; city: string | null; ip_address: string | null }

/** Count all public-facing views (exclude admin/super-admin/staff internal routes) */
const EXCLUDED_PREFIXES = ["/admin", "/super-admin", "/staff"];
const isMarketingView = (path: string) => {
  const lower = path.toLowerCase();
  return !EXCLUDED_PREFIXES.some((prefix) => lower.startsWith(prefix));
};
interface TripRow { id: string; created_at: string; status: string; destination: string | null }
interface ClientRow { id: string; created_at: string; client_type: string }

/* ── colour palette ── */
const blue = "hsl(210,100%,55%)";
const green = "hsl(150,60%,50%)";
const amber = "hsl(40,80%,55%)";
const purple = "hsl(280,60%,60%)";
const rose = "hsl(350,70%,55%)";
const cyan = "hsl(185,70%,50%)";

const PIE_COLORS = [blue, green, amber, purple, rose, cyan];

/* ── helpers ── */
const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round(((a - b) / b) * 100));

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

  const fetchData = async () => {
    const since = subDays(new Date(), 90).toISOString();
    const [orgsR, pvR, tripsR, clientsR, adminsR] = await Promise.all([
      supabase.from("organizations").select("id, name, plan, is_active, trial_ends_at, created_at, stripe_subscription_id"),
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
    // Fetch excluded IPs and detect own IP
    const init = async () => {
      const { data: ips } = await supabase.from("excluded_ips").select("ip_address") as any;
      const ipList = (ips || []).map((r: any) => r.ip_address);
      setExcludedIps(ipList);

      // Detect own IP
      try {
        const res = await fetch("https://api.ipify.org?format=json");
        const { ip } = await res.json();
        setMyIp(ip);
      } catch { /* ignore */ }
    };
    init();
    fetchData();

    const interval = setInterval(fetchData, 30_000);
    const channel = supabase
      .channel('page-views-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'page_views' }, () => {
        fetchData();
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, []);

  const handleExcludeMyIp = async () => {
    if (!myIp) return;
    setExcludingIp(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("excluded_ips").insert({
      ip_address: myIp,
      label: "My IP (auto-detected)",
      created_by: user?.id,
    } as any);
    if (error) {
      if (error.code === "23505") toast.info("This IP is already excluded");
      else toast.error("Failed to exclude IP");
    } else {
      toast.success(`IP ${myIp} excluded from stats`);
      setExcludedIps((prev) => [...prev, myIp]);
    }
    setExcludingIp(false);
  };

  /* ── derived stats ── */
  const now = new Date();
  const rangeStart = startOfDay(subDays(now, range));
  const prevStart = startOfDay(subDays(now, range * 2));

  const viewsInRange = pageViews.filter((v) => new Date(v.created_at) >= rangeStart);
  const viewsPrev = pageViews.filter((v) => {
    const d = new Date(v.created_at);
    return d >= prevStart && d < rangeStart;
  });

  const totalOrgs = orgs.length;
  const activeOrgs = orgs.filter((o) => o.is_active && o.plan !== "trial").length;
  const trialOrgs = orgs.filter((o) => o.plan === "trial" && (!o.trial_ends_at || new Date(o.trial_ends_at) >= now)).length;
  const expiredTrials = orgs.filter((o) => o.plan === "trial" && o.trial_ends_at && new Date(o.trial_ends_at) < now).length;

  // Revenue estimation from subscribed orgs
  const mrrEstimate = useMemo(() => {
    let mrr = 0;
    for (const org of orgs) {
      if (org.plan === "trial" || !org.is_active) continue;
      // Match plan to tier prices
      for (const tier of Object.values(PLAN_TIERS)) {
        if (org.plan === tier.name || org.stripe_subscription_id) {
          mrr += tier.price;
          break;
        }
      }
    }
    return mrr;
  }, [orgs]);

  // New orgs in range
  const newOrgsInRange = orgs.filter((o) => new Date(o.created_at) >= rangeStart).length;
  const newOrgsPrev = orgs.filter((o) => { const d = new Date(o.created_at); return d >= prevStart && d < rangeStart; }).length;

  /* ── chart data: daily page views ── */
  const days = eachDayOfInterval({ start: rangeStart, end: now });
  const viewChartData = days.map((day) => ({
    date: format(day, "MMM d"),
    views: viewsInRange.filter((v) => isSameDay(new Date(v.created_at), day)).length,
  }));

  /* ── chart data: new orgs per day ── */
  const orgChartData = days.map((day) => ({
    date: format(day, "MMM d"),
    signups: orgs.filter((o) => isSameDay(new Date(o.created_at), day)).length,
  }));

  /* ── top pages ── */
  const topPages = useMemo(() => {
    const counts: Record<string, number> = {};
    viewsInRange.forEach((v) => {
      counts[v.path] = (counts[v.path] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([path, count]) => ({ path, count }));
  }, [viewsInRange]);

  /* ── top referrers ── */
  const topReferrers = useMemo(() => {
    const counts: Record<string, number> = {};
    viewsInRange.forEach((v) => {
      let source = "Direct / None";
      if (v.referrer) {
        try {
          const url = new URL(v.referrer);
          source = url.hostname.replace(/^www\./, "");
        } catch {
          source = v.referrer;
        }
      }
      counts[source] = (counts[source] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([source, count]) => ({ source, count }));
  }, [viewsInRange]);

  /* ── top locations ── */
  const topLocations = useMemo(() => {
    const counts: Record<string, number> = {};
    viewsInRange.forEach((v) => {
      if (!v.country) return;
      const parts = [v.country, v.region, v.city].filter(Boolean);
      const label = parts.join(", ");
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([location, count]) => ({ location, count }));
  }, [viewsInRange]);

  const planDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    orgs.forEach((o) => {
      const label = o.plan === "trial"
        ? (o.trial_ends_at && new Date(o.trial_ends_at) < now ? "Expired Trial" : "Trial")
        : o.plan;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [orgs]);

  /* ── recent signups ── */
  const recentOrgs = useMemo(() =>
    [...orgs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 5),
    [orgs]
  );

  /* ── client type breakdown ── */
  const clientTypes = useMemo(() => {
    const counts: Record<string, number> = {};
    clients.forEach((c) => {
      const label = c.client_type.charAt(0).toUpperCase() + c.client_type.slice(1);
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [clients]);

  /* ── stat cards ── */
  const stats = [
    {
      label: "Total Page Views",
      value: viewsInRange.length,
      change: pct(viewsInRange.length, viewsPrev.length),
      icon: Eye,
      color: blue,
    },
    {
      label: "New Signups",
      value: newOrgsInRange,
      change: pct(newOrgsInRange, newOrgsPrev),
      icon: UserPlus,
      color: green,
    },
    {
      label: "Active Subscriptions",
      value: activeOrgs,
      change: null,
      icon: CreditCard,
      color: purple,
    },
    {
      label: "Est. MRR",
      value: `$${mrrEstimate.toFixed(2)}`,
      change: null,
      icon: DollarSign,
      color: amber,
    },
  ];

  const secondaryStats = [
    { label: "Total Organizations", value: totalOrgs, icon: Building2, color: blue },
    { label: "Active Trials", value: trialOrgs, icon: Calendar, color: amber },
    { label: "Expired Trials", value: expiredTrials, icon: Activity, color: rose },
    { label: "Total Planners", value: adminCount, icon: Users, color: purple },
    { label: "Total Clients", value: clients.length, icon: UserPlus, color: green },
    { label: "Total Events", value: trips.length, icon: MapPin, color: cyan },
  ];

  

  if (loading) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">Platform Overview</h1>
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Platform Overview</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">EventQuo platform analytics & management</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {myIp && !excludedIps.includes(myIp) && (
            <button
              onClick={handleExcludeMyIp}
              disabled={excludingIp}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[hsl(350,70%,55%)]/20 text-[hsl(350,70%,65%)] hover:bg-[hsl(350,70%,55%)]/30 transition-colors"
            >
              {excludingIp ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldOff className="w-3 h-3" />}
              Exclude My IP
            </button>
          )}
          {myIp && excludedIps.includes(myIp) && (
            <span className="text-[10px] text-[hsl(220,10%,40%)]">Your IP excluded ✓</span>
          )}
          <div className="flex gap-1 bg-[hsl(220,15%,15%)] p-1 rounded-lg">
            {([7, 14, 30] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 text-xs rounded font-medium transition-colors ${
                  range === r
                    ? "bg-[hsl(210,100%,55%)] text-white"
                    : "text-[hsl(220,10%,55%)] hover:text-white"
                }`}
              >
                {r}d
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* Primary stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold">
                {s.label}
              </span>
              <s.icon className="w-4 h-4" style={{ color: s.color }} />
            </div>
            <p className="text-3xl font-bold text-white">{s.value}</p>
            {s.change !== null && (
              <div className="flex items-center gap-1 mt-2">
                {s.change >= 0 ? (
                  <ArrowUpRight className="w-3 h-3 text-green-400" />
                ) : (
                  <ArrowDownRight className="w-3 h-3 text-red-400" />
                )}
                <span className={`text-xs font-semibold ${s.change >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {Math.abs(s.change)}%
                </span>
                <span className="text-[hsl(220,10%,40%)] text-xs">vs prev {range}d</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Page views chart */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <Eye className="w-3.5 h-3.5" style={{ color: blue }} /> Daily Page Views
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={viewChartData}>
                <defs>
                  <linearGradient id="viewGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={blue} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={blue} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(220,15%,18%)", border: "1px solid hsl(220,15%,25%)", borderRadius: 8, fontSize: 12, color: "#fff" }}
                  labelStyle={{ color: "hsl(220,10%,60%)" }}
                />
                <Area type="monotone" dataKey="views" stroke={blue} fill="url(#viewGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Signups chart */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <UserPlus className="w-3.5 h-3.5" style={{ color: green }} /> New Signups
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orgChartData}>
                <XAxis dataKey="date" tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "hsl(220,15%,18%)", border: "1px solid hsl(220,15%,25%)", borderRadius: 8, fontSize: 12, color: "#fff" }}
                  labelStyle={{ color: "hsl(220,10%,60%)" }}
                />
                <Bar dataKey="signups" fill={green} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {secondaryStats.map((s) => (
          <div key={s.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-4 text-center">
            <s.icon className="w-4 h-4 mx-auto mb-2" style={{ color: s.color }} />
            <p className="text-2xl font-bold text-white">{s.value}</p>
            <p className="text-[10px] uppercase tracking-[0.12em] text-[hsl(220,10%,45%)] font-semibold mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Top Pages */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5 overflow-hidden">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <Globe className="w-3.5 h-3.5" style={{ color: cyan }} /> Top Pages
          </h3>
          {topPages.length === 0 ? (
            <p className="text-[hsl(220,10%,45%)] text-sm">No page views yet.</p>
          ) : (
            <div className="space-y-2">
              {topPages.map((p, i) => {
                const maxCount = topPages[0]?.count || 1;
                return (
                  <div key={p.path} className="flex items-center gap-3">
                    <span className="text-[hsl(220,10%,40%)] text-xs w-4 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-white truncate">{p.path}</span>
                        <span className="text-xs text-[hsl(220,10%,50%)] ml-2 shrink-0">{p.count}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[hsl(220,15%,20%)]">
                        <div
                          className="h-1 rounded-full transition-all"
                          style={{ width: `${(p.count / maxCount) * 100}%`, background: cyan }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Plan Distribution */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5 overflow-hidden">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" style={{ color: purple }} /> Plan Distribution
          </h3>
          {planDistribution.length === 0 ? (
            <p className="text-[hsl(220,10%,45%)] text-sm">No organizations yet.</p>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-24 h-24 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={planDistribution} dataKey="value" cx="50%" cy="50%" innerRadius={24} outerRadius={45} paddingAngle={2}>
                      {planDistribution.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 w-full">
                {planDistribution.map((p, i) => (
                  <div key={p.name} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-sm text-[hsl(220,10%,70%)] flex-1">{p.name}</span>
                    <span className="text-sm text-white font-semibold">{p.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Recent Signups */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5 overflow-hidden">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5" style={{ color: green }} /> Recent Signups
          </h3>
          {recentOrgs.length === 0 ? (
            <p className="text-[hsl(220,10%,45%)] text-sm">No organizations yet.</p>
          ) : (
            <div className="space-y-3">
              {recentOrgs.map((org) => {
                const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < now;
                return (
                  <div key={org.id} className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-sm text-white font-medium truncate">{org.name}</p>
                      <p className="text-[10px] text-[hsl(220,10%,45%)]">{format(new Date(org.created_at), "MMM d, yyyy")}</p>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-semibold shrink-0 ${
                      trialExpired
                        ? "bg-red-500/20 text-red-400"
                        : org.plan === "trial"
                        ? "bg-yellow-500/20 text-yellow-400"
                        : "bg-green-500/20 text-green-400"
                    }`}>
                      {trialExpired ? "Expired" : org.plan}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Referrers */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5 overflow-hidden">
          <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
            <ArrowUpRight className="w-3.5 h-3.5" style={{ color: amber }} /> Top Referrers
          </h3>
          {topReferrers.length === 0 ? (
            <p className="text-[hsl(220,10%,45%)] text-sm">No referrer data yet.</p>
          ) : (
            <div className="space-y-2">
              {topReferrers.map((r, i) => {
                const maxCount = topReferrers[0]?.count || 1;
                return (
                  <div key={r.source} className="flex items-center gap-3">
                    <span className="text-[hsl(220,10%,40%)] text-xs w-4 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-white truncate">{r.source}</span>
                        <span className="text-xs text-[hsl(220,10%,50%)] ml-2 shrink-0">{r.count}</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-[hsl(220,15%,20%)]">
                        <div
                          className="h-1 rounded-full transition-all"
                          style={{ width: `${(r.count / maxCount) * 100}%`, background: amber }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Visitor Locations */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
        <h3 className="text-xs uppercase tracking-[0.15em] text-[hsl(220,10%,50%)] font-semibold mb-4 flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5" style={{ color: rose }} /> Visitor Locations
        </h3>
        {topLocations.length === 0 ? (
          <p className="text-[hsl(220,10%,45%)] text-sm">No location data yet. New visits will include geo data.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {topLocations.map((loc, i) => (
              <div key={loc.location} className="flex items-center gap-3 bg-[hsl(220,15%,12%)] rounded-lg px-4 py-3">
                <span className="text-lg font-bold text-[hsl(220,10%,30%)]">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{loc.location}</p>
                  <p className="text-xs text-[hsl(220,10%,45%)]">{loc.count} view{loc.count !== 1 ? "s" : ""}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SuperAdminOverview;
