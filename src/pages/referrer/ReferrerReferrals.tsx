import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, Users } from "lucide-react";
import { format } from "date-fns";

const ReferrerReferrals = () => {
  const { user } = useAuth();
  const [referrals, setReferrals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: refs } = await supabase.from("referrers").select("id").eq("user_id", user.id).limit(1);
      if (!refs?.[0]) { setLoading(false); return; }
      const { data } = await supabase.from("referrals").select("*").eq("referrer_id", refs[0].id).order("created_at", { ascending: false });
      setReferrals(data || []);
      setLoading(false);
    })();
  }, [user]);

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">My Referrals</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm">All signups attributed to your referral link.</p>
      </div>

      {referrals.length === 0 ? (
        <div className="text-center py-16 text-[hsl(220,10%,50%)]">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No referrals yet. Share your link to get started!</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)] text-left text-xs text-[hsl(220,10%,45%)] uppercase tracking-wider">
                <th className="pb-3 pr-4">Email</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 pr-4">Plan</th>
                <th className="pb-3 pr-4">Commission</th>
                <th className="pb-3">Date</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((r: any) => (
                <tr key={r.id} className="border-b border-[hsl(220,15%,18%)]">
                  <td className="py-3 pr-4 text-white">{r.referred_email || "—"}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      r.status === "active" ? "bg-emerald-500/20 text-emerald-400" :
                      r.status === "churned" ? "bg-red-500/20 text-red-400" :
                      "bg-amber-500/20 text-amber-400"
                    }`}>{r.status}</span>
                  </td>
                  <td className="py-3 pr-4 text-[hsl(220,10%,60%)]">{r.subscription_plan || "—"}</td>
                  <td className="py-3 pr-4 text-white font-medium">${(r.commission_earned || 0).toFixed(2)}</td>
                  <td className="py-3 text-[hsl(220,10%,50%)]">{format(new Date(r.created_at), "MMM d, yyyy")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ReferrerReferrals;
