import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ExternalLink } from "lucide-react";

interface OrgSub {
  id: string;
  name: string;
  plan: string;
  is_active: boolean;
  trial_ends_at: string | null;
  stripe_subscription_id: string | null;
  stripe_customer_id: string | null;
  created_at: string;
}

const SuperAdminSubscriptions = () => {
  const [orgs, setOrgs] = useState<OrgSub[]>([]);
  const [filter, setFilter] = useState<"all" | "trial" | "active" | "expired">("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrgs = async () => {
      const { data } = await supabase
        .from("organizations")
        .select("id, name, plan, is_active, trial_ends_at, stripe_subscription_id, stripe_customer_id, created_at")
        .order("created_at", { ascending: false });
      setOrgs(data || []);
      setLoading(false);
    };
    fetchOrgs();
  }, []);

  const now = new Date();
  const filtered = orgs.filter((o) => {
    if (filter === "all") return true;
    if (filter === "trial") return o.plan === "trial" && (!o.trial_ends_at || new Date(o.trial_ends_at) >= now);
    if (filter === "expired") return o.plan === "trial" && o.trial_ends_at && new Date(o.trial_ends_at) < now;
    if (filter === "active") return o.plan !== "trial" && o.is_active;
    return true;
  });

  const tabs = [
    { key: "all" as const, label: "All" },
    { key: "trial" as const, label: "On Trial" },
    { key: "active" as const, label: "Subscribed" },
    { key: "expired" as const, label: "Expired" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-white mb-1">Subscriptions</h1>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-6">Manage planner subscriptions and billing</p>

      <div className="flex gap-1 mb-6 bg-[hsl(220,15%,15%)] p-1 rounded-lg w-fit">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-4 py-2 text-sm rounded font-medium transition-colors ${
              filter === tab.key
                ? "bg-[hsl(210,100%,55%)] text-white"
                : "text-[hsl(220,10%,55%)] hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-8 text-center">
          <p className="text-[hsl(220,10%,50%)]">No subscriptions found.</p>
        </div>
      ) : (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)]">
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Organization</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Plan</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Trial Ends</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Stripe ID</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((org) => {
                const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < now;
                return (
                  <tr key={org.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)]">
                    <td className="px-4 py-3 text-white font-medium">{org.name}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                        trialExpired ? "bg-red-500/20 text-red-400" : org.plan === "trial" ? "bg-yellow-500/20 text-yellow-400" : "bg-green-500/20 text-green-400"
                      }`}>
                        {trialExpired ? "Expired" : org.plan}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[hsl(220,10%,55%)]">
                      {org.trial_ends_at ? format(new Date(org.trial_ends_at), "MMM d, yyyy") : "—"}
                    </td>
                    <td className="px-4 py-3 text-[hsl(220,10%,45%)] text-xs font-mono">
                      {org.stripe_subscription_id || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                        {org.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/super-admin/planners/${org.id}`} className="text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,70%)]">
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default SuperAdminSubscriptions;
