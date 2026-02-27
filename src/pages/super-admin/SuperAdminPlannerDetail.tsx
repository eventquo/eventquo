import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Building2, Users, CalendarCheck, CreditCard } from "lucide-react";
import { format } from "date-fns";

const SuperAdminPlannerDetail = () => {
  const { orgId } = useParams<{ orgId: string }>();
  const [org, setOrg] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);
  const [counts, setCounts] = useState({ clients: 0, trips: 0, vendors: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    const fetch = async () => {
      const { data: orgData } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", orgId)
        .single();
      setOrg(orgData);

      if (orgData) {
        const [profileRes, clientsRes, tripsRes, vendorsRes] = await Promise.all([
          supabase.from("profiles").select("full_name, email, phone").eq("id", orgData.owner_id).single(),
          supabase.from("clients").select("id", { count: "exact", head: true }).eq("org_id", orgId),
          supabase.from("trips").select("id", { count: "exact", head: true }).eq("org_id", orgId),
          supabase.from("vendors").select("id", { count: "exact", head: true }).eq("org_id", orgId),
        ]);
        setOwner(profileRes.data);
        setCounts({
          clients: clientsRes.count || 0,
          trips: tripsRes.count || 0,
          vendors: vendorsRes.count || 0,
        });
      }
      setLoading(false);
    };
    fetch();
  }, [orgId]);

  if (loading) return <p className="text-[hsl(220,10%,50%)]">Loading…</p>;
  if (!org) return <p className="text-red-400">Organization not found.</p>;

  const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < new Date();

  return (
    <div>
      <Link to="/super-admin/planners" className="text-[hsl(210,100%,55%)] text-sm flex items-center gap-1 mb-6 hover:text-[hsl(210,100%,70%)]">
        <ArrowLeft className="w-4 h-4" /> Back to Planners
      </Link>

      <div className="flex items-start gap-4 mb-8">
        <div className="w-12 h-12 rounded-lg bg-[hsl(210,100%,55%,0.15)] flex items-center justify-center">
          <Building2 className="w-6 h-6 text-[hsl(210,100%,55%)]" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-white">{org.name}</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">
            Joined {format(new Date(org.created_at), "MMMM d, yyyy")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Owner Info */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
          <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold mb-3">Owner</h3>
          <p className="text-white font-medium">{owner?.full_name || "—"}</p>
          <p className="text-[hsl(220,10%,50%)] text-sm">{owner?.email || "—"}</p>
          {owner?.phone && <p className="text-[hsl(220,10%,50%)] text-sm">{owner.phone}</p>}
        </div>

        {/* Subscription */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
          <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold mb-3">Subscription</h3>
          <div className="flex items-center gap-2 mb-2">
            <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
              trialExpired ? "bg-red-500/20 text-red-400" : org.plan === "trial" ? "bg-yellow-500/20 text-yellow-400" : "bg-green-500/20 text-green-400"
            }`}>
              {trialExpired ? "Trial Expired" : org.plan}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
              {org.is_active ? "Active" : "Inactive"}
            </span>
          </div>
          {org.trial_ends_at && (
            <p className="text-[hsl(220,10%,50%)] text-sm">
              Trial ends: {format(new Date(org.trial_ends_at), "MMM d, yyyy")}
            </p>
          )}
          {org.stripe_subscription_id && (
            <p className="text-[hsl(220,10%,45%)] text-xs mt-1 font-mono">
              {org.stripe_subscription_id}
            </p>
          )}
        </div>

        {/* Usage */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5">
          <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold mb-3">Usage</h3>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><Users className="w-3.5 h-3.5" /> Contacts</span>
              <span className="text-white font-semibold">{counts.clients}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><CalendarCheck className="w-3.5 h-3.5" /> Events</span>
              <span className="text-white font-semibold">{counts.trips}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><CreditCard className="w-3.5 h-3.5" /> Vendors</span>
              <span className="text-white font-semibold">{counts.vendors}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminPlannerDetail;
