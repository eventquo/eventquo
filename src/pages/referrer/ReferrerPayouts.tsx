import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, DollarSign } from "lucide-react";
import { format } from "date-fns";

const ReferrerPayouts = () => {
  const { user } = useAuth();
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: refs } = await supabase.from("referrers").select("id").eq("user_id", user.id).limit(1);
      if (!refs?.[0]) { setLoading(false); return; }
      const { data } = await supabase.from("referrer_payouts").select("*").eq("referrer_id", refs[0].id).order("created_at", { ascending: false });
      setPayouts(data || []);
      setLoading(false);
    })();
  }, [user]);

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>;

  const totalPaid = payouts.filter((p: any) => p.status === "paid").reduce((s: number, p: any) => s + (p.amount || 0), 0);
  const totalPending = payouts.filter((p: any) => p.status === "pending").reduce((s: number, p: any) => s + (p.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">Payouts</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm">Track your commission payouts.</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-4">
          <p className="text-xs text-[hsl(220,10%,50%)] mb-1">Total Paid</p>
          <p className="text-xl font-bold text-emerald-400">${totalPaid.toFixed(2)}</p>
        </div>
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-4">
          <p className="text-xs text-[hsl(220,10%,50%)] mb-1">Pending</p>
          <p className="text-xl font-bold text-amber-400">${totalPending.toFixed(2)}</p>
        </div>
      </div>

      {payouts.length === 0 ? (
        <div className="text-center py-16 text-[hsl(220,10%,50%)]">
          <DollarSign className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No payouts yet.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(220,15%,20%)] text-left text-xs text-[hsl(220,10%,45%)] uppercase tracking-wider">
                <th className="pb-3 pr-4">Period</th>
                <th className="pb-3 pr-4">Amount</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3">Paid On</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((p: any) => (
                <tr key={p.id} className="border-b border-[hsl(220,15%,18%)]">
                  <td className="py-3 pr-4 text-white">
                    {format(new Date(p.period_start), "MMM d")} – {format(new Date(p.period_end), "MMM d, yyyy")}
                  </td>
                  <td className="py-3 pr-4 text-white font-medium">${(p.amount || 0).toFixed(2)}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      p.status === "paid" ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
                    }`}>{p.status}</span>
                  </td>
                  <td className="py-3 text-[hsl(220,10%,50%)]">{p.paid_at ? format(new Date(p.paid_at), "MMM d, yyyy") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ReferrerPayouts;
