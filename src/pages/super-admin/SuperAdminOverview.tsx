import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Users, Building2, TrendingUp, DollarSign } from "lucide-react";

interface Stats {
  totalOrgs: number;
  activeOrgs: number;
  trialOrgs: number;
  totalPlanners: number;
}

const SuperAdminOverview = () => {
  const [stats, setStats] = useState<Stats>({ totalOrgs: 0, activeOrgs: 0, trialOrgs: 0, totalPlanners: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      const [orgsRes, rolesRes] = await Promise.all([
        supabase.from("organizations").select("id, plan, is_active, trial_ends_at"),
        supabase.from("user_roles").select("id").eq("role", "admin"),
      ]);

      const orgs = orgsRes.data || [];
      setStats({
        totalOrgs: orgs.length,
        activeOrgs: orgs.filter((o) => o.is_active).length,
        trialOrgs: orgs.filter((o) => o.plan === "trial").length,
        totalPlanners: rolesRes.data?.length || 0,
      });
      setLoading(false);
    };
    fetchStats();
  }, []);

  const cards = [
    { label: "Total Organizations", value: stats.totalOrgs, icon: Building2, color: "hsl(210,100%,55%)" },
    { label: "Active Organizations", value: stats.activeOrgs, icon: TrendingUp, color: "hsl(150,60%,50%)" },
    { label: "On Trial", value: stats.trialOrgs, icon: DollarSign, color: "hsl(40,80%,55%)" },
    { label: "Total Planners", value: stats.totalPlanners, icon: Users, color: "hsl(280,60%,60%)" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-white mb-1">Platform Overview</h1>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-8">Itinerary Assistant platform management</p>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {cards.map((card) => (
            <div
              key={card.label}
              className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold">
                  {card.label}
                </span>
                <card.icon className="w-4 h-4" style={{ color: card.color }} />
              </div>
              <p className="text-3xl font-bold text-white">{card.value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SuperAdminOverview;
