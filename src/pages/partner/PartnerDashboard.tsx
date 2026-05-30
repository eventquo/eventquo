import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, Users, GraduationCap, Loader2, DollarSign, TrendingUp, Clock, Link2 } from "lucide-react";

interface Stats { members: number; activeMembers: number; students: number; orgs: number; }
interface Partner { name: string; badge_label: string; badge_color: string; referrer_id: string | null; }
interface Referrer { name: string | null; email: string | null; referral_code: string; }
interface ReferralStats {
  linked: boolean;
  total_referrals?: number;
  paid_referrals?: number;
  pending_referrals?: number;
  total_commission?: number;
  pending_commission?: number;
  paid_commission?: number;
  last_referral_at?: string | null;
}

const fmtCurrency = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);

const PartnerDashboard = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [referrer, setReferrer] = useState<Referrer | null>(null);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);

  useEffect(() => {
    (async () => {
      const { data: pid } = await supabase.rpc("get_user_partner_id" as any);
      if (!pid) return;
      const id = pid as string;
      const [{ data: p }, { count: members }, { count: activeMembers }, { count: students }, { count: orgs }] = await Promise.all([
        supabase.from("partners" as any).select("name,badge_label,badge_color,referrer_id").eq("id", id).maybeSingle(),
        supabase.from("partner_members" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
        supabase.from("partner_members" as any).select("id", { count: "exact", head: true }).eq("partner_id", id).eq("status", "active"),
        supabase.from("partner_students" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
        supabase.from("org_partners" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
      ]);
      const part = (p as unknown) as Partner | null;
      setPartner(part);
      setStats({ members: members || 0, activeMembers: activeMembers || 0, students: students || 0, orgs: orgs || 0 });

      const { data: rs } = await supabase.rpc("get_partner_referral_stats" as any, { _partner_id: id });
      const parsed = (rs as ReferralStats) || { linked: false };
      setReferralStats(parsed);

      if (parsed.linked && part?.referrer_id) {
        const { data: r } = await supabase
          .from("referrers")
          .select("name,email,referral_code")
          .eq("id", part.referrer_id)
          .maybeSingle();
        setReferrer((r as Referrer) || null);
      }
    })();
  }, []);

  if (!stats) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 text-white/40 animate-spin" /></div>;

  const partnerCards = [
    { label: "Active Members", value: stats.activeMembers, icon: Users, sub: `${stats.members} total` },
    { label: "Students", value: stats.students, icon: GraduationCap },
    { label: "Linked Orgs", value: stats.orgs, icon: Sparkles },
  ];

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          {partner && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider text-white" style={{ backgroundColor: partner.badge_color }}>
              {partner.badge_label}
            </span>
          )}
          Welcome back
        </h1>
        <p className="text-sm text-white/60 mt-1">Manage your members and students. Anyone you mark as active here unlocks your partner discount when they sign up to EventQuo.</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.2em] text-white/40 font-semibold">Portal</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {partnerCards.map((c) => (
            <div key={c.label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-white/50">{c.label}</span>
                <c.icon className="w-4 h-4 text-white/30" />
              </div>
              <div className="text-3xl font-bold text-white">{c.value}</div>
              {c.sub && <div className="text-xs text-white/40 mt-1">{c.sub}</div>}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xs uppercase tracking-[0.2em] text-white/40 font-semibold">Referral Program</h2>
          {referrer && (
            <div className="text-xs text-white/50">
              Linked to <span className="text-white/80 font-semibold">{referrer.name || referrer.email}</span>
              <span className="ml-2 px-2 py-0.5 rounded bg-white/[0.06] text-white/70 font-mono text-[10px]">{referrer.referral_code}</span>
            </div>
          )}
        </div>

        {!referralStats?.linked ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/40 flex flex-col items-center gap-2">
            <Link2 className="w-5 h-5 text-white/30" />
            No Referral Partner is linked yet. Ask your EventQuo admin to connect a referrer code to your partner profile.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-emerald-500/10 to-emerald-500/[0.02] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-emerald-300/80">Total Earned</span>
                <DollarSign className="w-4 h-4 text-emerald-300/60" />
              </div>
              <div className="text-3xl font-bold text-white">{fmtCurrency(referralStats.total_commission || 0)}</div>
              <div className="text-xs text-white/40 mt-1">
                {fmtCurrency(referralStats.paid_commission || 0)} paid out
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-white/50">Pending Payout</span>
                <Clock className="w-4 h-4 text-white/30" />
              </div>
              <div className="text-3xl font-bold text-white">{fmtCurrency(referralStats.pending_commission || 0)}</div>
              <div className="text-xs text-white/40 mt-1">{referralStats.pending_referrals || 0} pending referrals</div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-white/50">Total Referrals</span>
                <TrendingUp className="w-4 h-4 text-white/30" />
              </div>
              <div className="text-3xl font-bold text-white">{referralStats.total_referrals || 0}</div>
              <div className="text-xs text-white/40 mt-1">{referralStats.paid_referrals || 0} converted</div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-white/50">Last Referral</span>
                <Sparkles className="w-4 h-4 text-white/30" />
              </div>
              <div className="text-base font-semibold text-white">
                {referralStats.last_referral_at
                  ? new Date(referralStats.last_referral_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                  : "—"}
              </div>
              <div className="text-xs text-white/40 mt-1">
                {referralStats.last_referral_at
                  ? new Date(referralStats.last_referral_at).toLocaleDateString("en-US", { weekday: "long" })
                  : "No referrals yet"}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default PartnerDashboard;
