import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link2, Plus, Loader2, Globe, Users, DollarSign, MousePointerClick } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface Referrer {
  id: string;
  user_id: string;
  referral_code: string;
  commission_type: string;
  commission_value: number;
  commission_term: string;
  is_super_referrer: boolean;
  assigned_country: string | null;
  status: string;
  created_at: string;
  profile?: { full_name: string | null; email: string | null };
  total_referrals: number;
  total_earned: number;
  total_clicks: number;
}

const SuperAdminReferrals = () => {
  const [referrers, setReferrers] = useState<Referrer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addCode, setAddCode] = useState("");
  const [addSuperRef, setAddSuperRef] = useState(false);
  const [addCountry, setAddCountry] = useState("");
  const [adding, setAdding] = useState(false);

  const fetchReferrers = useCallback(async () => {
    const { data: refs } = await supabase
      .from("referrers")
      .select("*")
      .order("created_at", { ascending: false });

    if (!refs) { setReferrers([]); setLoading(false); return; }

    const userIds = refs.map((r: any) => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);

    // Get referral counts and earnings
    const { data: referralStats } = await supabase
      .from("referrals")
      .select("referrer_id, commission_earned");

    const { data: clickStats } = await supabase
      .from("referral_link_clicks")
      .select("referrer_id");

    const list: Referrer[] = refs.map((r: any) => {
      const profile = profiles?.find((p: any) => p.id === r.user_id);
      const myReferrals = referralStats?.filter((s: any) => s.referrer_id === r.id) || [];
      const myClicks = clickStats?.filter((c: any) => c.referrer_id === r.id) || [];
      return {
        ...r,
        profile: profile ? { full_name: profile.full_name, email: profile.email } : undefined,
        total_referrals: myReferrals.length,
        total_earned: myReferrals.reduce((sum: number, s: any) => sum + (s.commission_earned || 0), 0),
        total_clicks: myClicks.length,
      };
    });

    setReferrers(list);
    setLoading(false);
  }, []);

  useEffect(() => { fetchReferrers(); }, [fetchReferrers]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = addName.trim();
    const trimmedEmail = addEmail.trim().toLowerCase();
    const trimmedCode = addCode.trim().toLowerCase().replace(/\s+/g, "-");
    if (!trimmedName || !trimmedCode) return;

    setAdding(true);

    // Optionally find existing user by email
    let userId: string | null = null;
    if (trimmedEmail) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", trimmedEmail)
        .maybeSingle();
      userId = profile?.id || null;
    }

    // Check if code already exists
    const existingCode = referrers.find((r) => r.referral_code === trimmedCode);
    if (existingCode) {
      toast.error("This referral code is already in use.");
      setAdding(false);
      return;
    }

    // Get default settings
    const { data: settings } = await supabase
      .from("referral_settings")
      .select("*")
      .limit(1);

    const s = settings?.[0];

    // Insert referrer (user_id is optional now)
    const { error: refError } = await supabase.from("referrers").insert({
      user_id: userId,
      name: trimmedName,
      email: trimmedEmail || null,
      referral_code: trimmedCode,
      commission_type: s?.default_commission_type || "percentage",
      commission_value: s?.default_commission_value || 10,
      commission_term: s?.default_commission_term || "lifetime",
      is_super_referrer: addSuperRef,
      assigned_country: addSuperRef ? addCountry || null : null,
    } as any);

    if (refError) {
      toast.error("Failed to add referrer: " + refError.message);
      setAdding(false);
      return;
    }

    // Add referrer role if user exists
    if (userId) {
      const { error: roleError } = await supabase.from("user_roles").insert({
        user_id: userId,
        role: "referrer" as any,
      });
      if (roleError && !roleError.message.includes("duplicate")) {
        console.error("Role assignment error:", roleError);
      }
    }

    toast.success("Referrer added successfully.");
    setAddName("");
    setAddEmail("");
    setAddCode("");
    setAddSuperRef(false);
    setAddCountry("");
    setShowAdd(false);
    setAdding(false);
    await fetchReferrers();
  };

  const appUrl = window.location.origin;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Referral Program</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">Manage referrers, track commissions, and view analytics.</p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 px-4 py-2.5 bg-[hsl(210,100%,55%)] text-white text-sm font-semibold rounded-lg hover:bg-[hsl(210,100%,50%)] transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Referrer
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <form onSubmit={handleAdd} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[hsl(220,10%,50%)] mb-1.5">Full Name *</label>
              <input
                type="text" value={addName} onChange={(e) => setAddName(e.target.value)} required
                placeholder="John Doe"
                className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 placeholder:text-[hsl(220,10%,35%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[hsl(220,10%,50%)] mb-1.5">Email Address</label>
              <input
                type="email" value={addEmail} onChange={(e) => setAddEmail(e.target.value)}
                placeholder="referrer@example.com (optional)"
                className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 placeholder:text-[hsl(220,10%,35%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[hsl(220,10%,50%)] mb-1.5">Referral Code *</label>
              <input
                type="text" value={addCode} onChange={(e) => setAddCode(e.target.value)} required
                placeholder="john-doe"
                className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 placeholder:text-[hsl(220,10%,35%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
              />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-[hsl(220,10%,70%)] cursor-pointer">
              <input type="checkbox" checked={addSuperRef} onChange={(e) => setAddSuperRef(e.target.checked)}
                className="w-4 h-4 rounded border-[hsl(220,15%,25%)] bg-[hsl(220,15%,12%)]" />
              Super Referrer
            </label>
            {addSuperRef && (
              <input
                type="text" value={addCountry} onChange={(e) => setAddCountry(e.target.value)}
                placeholder="Country (e.g. Canada)"
                className="flex-1 bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 placeholder:text-[hsl(220,10%,35%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
              />
            )}
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={adding}
              className="flex items-center gap-2 px-5 py-2.5 bg-[hsl(210,100%,55%)] text-white text-sm font-semibold rounded-lg hover:bg-[hsl(210,100%,50%)] disabled:opacity-50 transition-colors">
              {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add
            </button>
            <button type="button" onClick={() => setShowAdd(false)}
              className="px-4 py-2.5 text-sm text-[hsl(220,10%,50%)] hover:text-white transition-colors">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Referrers", value: referrers.length, icon: Users, color: "bg-blue-500" },
          { label: "Super Referrers", value: referrers.filter(r => r.is_super_referrer).length, icon: Globe, color: "bg-purple-500" },
          { label: "Total Referrals", value: referrers.reduce((s, r) => s + r.total_referrals, 0), icon: Link2, color: "bg-emerald-500" },
          { label: "Total Earned", value: `$${referrers.reduce((s, r) => s + r.total_earned, 0).toFixed(2)}`, icon: DollarSign, color: "bg-amber-500" },
        ].map((stat) => (
          <div key={stat.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <div className={`w-8 h-8 rounded-full ${stat.color} flex items-center justify-center`}>
                <stat.icon className="w-4 h-4 text-white" />
              </div>
              <span className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider">{stat.label}</span>
            </div>
            <p className="text-xl font-bold text-white">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Referrers list */}
      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[hsl(210,100%,55%)]" /></div>
      ) : referrers.length === 0 ? (
        <div className="text-center py-12 text-[hsl(220,10%,50%)]">
          <Link2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm font-medium">No referrers yet</p>
          <p className="text-xs opacity-60">Click "Add Referrer" to get started</p>
        </div>
      ) : (
        <div className="space-y-3">
          {referrers.map((r) => (
            <div key={r.id} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full ${r.is_super_referrer ? "bg-purple-500/20" : "bg-blue-500/20"} flex items-center justify-center`}>
                    {r.is_super_referrer ? <Globe className="w-5 h-5 text-purple-400" /> : <Link2 className="w-5 h-5 text-blue-400" />}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {(r as any).name || r.profile?.full_name || "Unnamed"}
                      {r.is_super_referrer && (
                        <span className="ml-2 text-[10px] uppercase tracking-widest text-purple-400 font-semibold">
                          Super · {r.assigned_country}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[hsl(220,10%,50%)]">{(r as any).email || r.profile?.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-6 text-xs text-[hsl(220,10%,50%)]">
                  <div className="flex items-center gap-1.5"><MousePointerClick className="w-3.5 h-3.5" /> {r.total_clicks} clicks</div>
                  <div className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {r.total_referrals} referrals</div>
                  <div className="flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5" /> ${r.total_earned.toFixed(2)} earned</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                <span className={`px-2.5 py-1 rounded-full font-medium ${r.status === "active" ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
                  {r.status}
                </span>
                <span className="text-[hsl(220,10%,40%)]">
                  {r.commission_type === "percentage" ? `${r.commission_value}%` : `$${r.commission_value}`} · {r.commission_term.replace("_", " ")}
                </span>
                <code className="px-2 py-0.5 bg-[hsl(220,15%,12%)] rounded text-[hsl(210,100%,65%)] select-all">
                  {appUrl}/?ref={r.referral_code}
                </code>
                <span className="text-[hsl(220,10%,35%)]">Since {format(new Date(r.created_at), "MMM d, yyyy")}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SuperAdminReferrals;
