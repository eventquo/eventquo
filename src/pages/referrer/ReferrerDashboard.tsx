import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Link2, DollarSign, Users, MousePointerClick, Loader2, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { format, subDays } from "date-fns";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const ReferrerDashboard = () => {
  const { user } = useAuth();
  const [referrer, setReferrer] = useState<any>(null);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [clicks, setClicks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const fetchData = useCallback(async () => {
    if (!user) return;
    const { data: refs } = await supabase
      .from("referrers")
      .select("*")
      .eq("user_id", user.id)
      .limit(1);

    if (!refs?.[0]) { setLoading(false); return; }
    const ref = refs[0] as any;
    setReferrer(ref);

    const [{ data: refData }, { data: clickData }] = await Promise.all([
      supabase.from("referrals").select("*").eq("referrer_id", ref.id).order("created_at", { ascending: false }),
      supabase.from("referral_link_clicks").select("*").eq("referrer_id", ref.id).order("created_at", { ascending: false }),
    ]);

    setReferrals(refData || []);
    setClicks(clickData || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>;
  if (!referrer) return <div className="text-center py-24 text-[hsl(220,10%,50%)]"><p>No referrer account found.</p></div>;

  const shareUrl = `${window.location.origin}/?ref=${referrer.referral_code}`;
  const totalEarned = referrals.reduce((s: number, r: any) => s + (r.commission_earned || 0), 0);
  const activeReferrals = referrals.filter((r: any) => r.status === "active").length;

  // Chart data — last 30 days clicks
  const last30 = Array.from({ length: 30 }, (_, i) => {
    const date = subDays(new Date(), 29 - i);
    const key = format(date, "yyyy-MM-dd");
    const dayClicks = clicks.filter((c: any) => c.created_at?.startsWith(key)).length;
    return { date: format(date, "MMM d"), clicks: dayClicks };
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success("Link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">Dashboard</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm">Track your referral activity and earnings.</p>
      </div>

      {/* Share link */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-5">
        <p className="text-xs text-[hsl(220,10%,50%)] mb-2 uppercase tracking-wider">Your Referral Link</p>
        <div className="flex items-center gap-3">
          <code className="flex-1 px-4 py-2.5 bg-[hsl(220,15%,12%)] rounded-lg text-emerald-400 text-sm select-all overflow-x-auto">
            {shareUrl}
          </code>
          <button onClick={handleCopy}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 text-white text-sm font-semibold rounded-lg hover:bg-emerald-600 transition-colors shrink-0">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Link Clicks", value: clicks.length, icon: MousePointerClick, color: "text-blue-400" },
          { label: "Total Referrals", value: referrals.length, icon: Users, color: "text-purple-400" },
          { label: "Active Referrals", value: activeReferrals, icon: Link2, color: "text-emerald-400" },
          { label: "Total Earned", value: `$${totalEarned.toFixed(2)}`, icon: DollarSign, color: "text-amber-400" },
        ].map((stat) => (
          <div key={stat.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <stat.icon className={`w-4 h-4 ${stat.color}`} />
              <span className="text-xs text-[hsl(220,10%,50%)]">{stat.label}</span>
            </div>
            <p className="text-xl font-bold text-white">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Click chart */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Clicks — Last 30 Days</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={last30}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,15%,20%)" />
              <XAxis dataKey="date" tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} interval={6} />
              <YAxis tick={{ fill: "hsl(220,10%,45%)", fontSize: 10 }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "hsl(220,15%,18%)", border: "1px solid hsl(220,15%,25%)", borderRadius: 8, color: "#fff", fontSize: 12 }}
              />
              <Bar dataKey="clicks" fill="hsl(160,70%,45%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Commission info */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-2">Your Commission Rate</h2>
        <p className="text-[hsl(220,10%,60%)] text-sm">
          {referrer.commission_type === "percentage"
            ? `${referrer.commission_value}% of each sale`
            : `$${referrer.commission_value} per signup`}
          {" · "}
          <span className="capitalize">{referrer.commission_term.replace("_", " ")}</span> term
        </p>
      </div>
    </div>
  );
};

export default ReferrerDashboard;
