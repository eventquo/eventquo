import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, Users, GraduationCap, Loader2 } from "lucide-react";

interface Stats { members: number; activeMembers: number; students: number; orgs: number; }

const PartnerDashboard = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [partner, setPartner] = useState<{ name: string; badge_label: string; badge_color: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: pid } = await supabase.rpc("get_user_partner_id" as any);
      if (!pid) return;
      const id = pid as string;
      const [{ data: p }, { count: members }, { count: activeMembers }, { count: students }, { count: orgs }] = await Promise.all([
        supabase.from("partners" as any).select("name,badge_label,badge_color").eq("id", id).maybeSingle(),
        supabase.from("partner_members" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
        supabase.from("partner_members" as any).select("id", { count: "exact", head: true }).eq("partner_id", id).eq("status", "active"),
        supabase.from("partner_students" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
        supabase.from("org_partners" as any).select("id", { count: "exact", head: true }).eq("partner_id", id),
      ]);
      setPartner(p as any);
      setStats({ members: members || 0, activeMembers: activeMembers || 0, students: students || 0, orgs: orgs || 0 });
    })();
  }, []);

  if (!stats) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 text-white/40 animate-spin" /></div>;

  const cards = [
    { label: "Active Members", value: stats.activeMembers, icon: Users, sub: `${stats.members} total` },
    { label: "Students", value: stats.students, icon: GraduationCap },
    { label: "Linked Orgs", value: stats.orgs, icon: Sparkles },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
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

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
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
    </div>
  );
};

export default PartnerDashboard;
