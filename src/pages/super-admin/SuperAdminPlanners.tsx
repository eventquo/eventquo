import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Search, ExternalLink } from "lucide-react";
import { format } from "date-fns";

interface Org {
  id: string;
  name: string;
  plan: string;
  is_active: boolean;
  trial_ends_at: string | null;
  created_at: string;
  owner_id: string;
  stripe_subscription_id: string | null;
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
}

const SuperAdminPlanners = () => {
  const [orgs, setOrgs] = useState<(Org & { owner?: Profile })[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const { data: orgsData } = await supabase
        .from("organizations")
        .select("*")
        .order("created_at", { ascending: false });

      if (orgsData && orgsData.length > 0) {
        const ownerIds = [...new Set(orgsData.map((o) => o.owner_id))];
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ownerIds);

        const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
        setOrgs(orgsData.map((o) => ({ ...o, owner: profileMap.get(o.owner_id) })));
      } else {
        setOrgs([]);
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  const filtered = orgs.filter((o) => {
    const q = search.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      o.owner?.full_name?.toLowerCase().includes(q) ||
      o.owner?.email?.toLowerCase().includes(q)
    );
  });

  const planBadge = (plan: string, trialEnd: string | null) => {
    if (plan === "trial") {
      const expired = trialEnd && new Date(trialEnd) < new Date();
      return (
        <span className={`text-xs px-2 py-0.5 rounded font-semibold ${expired ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>
          {expired ? "Trial Expired" : "Trial"}
        </span>
      );
    }
    return (
      <span className="text-xs px-2 py-0.5 rounded font-semibold bg-green-500/20 text-green-400">
        {plan}
      </span>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white">Planners</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">Manage registered event planners</p>
        </div>
      </div>

      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
        <input
          type="text"
          placeholder="Search planners…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
        />
      </div>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-8 text-center">
          <p className="text-[hsl(220,10%,50%)]">No planners found.</p>
        </div>
      ) : (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)]">
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Organization</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Owner</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Plan</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Joined</th>
                <th className="text-left px-4 py-3 text-[hsl(220,10%,50%)] font-semibold text-xs uppercase tracking-wider">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((org) => (
                <tr key={org.id} className="border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)] transition-colors">
                  <td className="px-4 py-3 text-white font-medium">{org.name}</td>
                  <td className="px-4 py-3">
                    <div className="text-[hsl(220,10%,75%)]">{org.owner?.full_name || "—"}</div>
                    <div className="text-[hsl(220,10%,45%)] text-xs">{org.owner?.email || ""}</div>
                  </td>
                  <td className="px-4 py-3">{planBadge(org.plan, org.trial_ends_at)}</td>
                  <td className="px-4 py-3 text-[hsl(220,10%,55%)]">
                    {format(new Date(org.created_at), "MMM d, yyyy")}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                      {org.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/super-admin/planners/${org.id}`}
                      className="text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,70%)] transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default SuperAdminPlanners;
