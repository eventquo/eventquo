import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Building2, Users, CalendarCheck, CreditCard, LogIn, Loader2, Save, RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { PLAN_TIERS } from "@/hooks/useAuth";

const SuperAdminPlannerDetail = () => {
  const { orgId } = useParams<{ orgId: string }>();
  const [org, setOrg] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);
  const [counts, setCounts] = useState({ clients: 0, trips: 0, vendors: 0 });
  const [loading, setLoading] = useState(true);
  const [impersonating, setImpersonating] = useState(false);
  const [editPlan, setEditPlan] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editTrialEnd, setEditTrialEnd] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!orgId) return;
    const fetchData = async () => {
      const { data: orgData } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", orgId)
        .single();
      setOrg(orgData);
      if (orgData) {
        setEditPlan(orgData.plan || "trial");
        setEditActive(orgData.is_active);
        setEditTrialEnd(orgData.trial_ends_at ? orgData.trial_ends_at.split("T")[0] : "");
      }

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
    fetchData();
  }, [orgId]);

  const handleSaveSubscription = async () => {
    if (!orgId) return;
    setSaving(true);
    try {
      const updates: any = {
        plan: editPlan,
        is_active: editActive,
        trial_ends_at: editTrialEnd ? new Date(editTrialEnd + "T23:59:59Z").toISOString() : null,
      };
      const { error } = await supabase
        .from("organizations")
        .update(updates)
        .eq("id", orgId);
      if (error) throw error;
      setOrg((prev: any) => prev ? { ...prev, ...updates } : prev);
      toast.success("Subscription updated successfully");
    } catch (e: any) {
      toast.error("Failed to update: " + (e.message || "Unknown error"));
    }
    setSaving(false);
  };

  const handleImpersonate = async () => {
    if (!org) return;
    setImpersonating(true);
    try {
      // Save current super admin session for return
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (currentSession) {
        // Only store the short-lived access_token; never persist the refresh_token
        sessionStorage.setItem(
          "superadmin_return_session",
          JSON.stringify({
            access_token: currentSession.access_token,
          })
        );
      }

      const { data, error } = await supabase.functions.invoke("impersonate-user", {
        body: { target_user_id: org.owner_id },
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error);

      // Set the session returned by the edge function
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });

      if (sessionError) throw sessionError;

      // Mark that we're impersonating
      sessionStorage.setItem("impersonating_as", data.email);

      // Redirect to admin panel
      window.location.href = "/admin";
    } catch (e: any) {
      console.error("Impersonation failed:", e);
      toast.error("Impersonation failed: " + (e.message || "Unknown error"));
      sessionStorage.removeItem("superadmin_return_session");
    }
    setImpersonating(false);
  };

  if (loading) return <p className="text-[hsl(220,10%,50%)]">Loading…</p>;
  if (!org) return <p className="text-red-400">Organization not found.</p>;

  const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < new Date();

  return (
    <div>
      <Link to="/super-admin/subscriptions" className="text-[hsl(210,100%,55%)] text-sm flex items-center gap-1 mb-6 hover:text-[hsl(210,100%,70%)]">
        <ArrowLeft className="w-4 h-4" /> Back to Subscriptions
      </Link>

      <div className="flex items-start justify-between mb-8">
        <div className="flex items-start gap-4">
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
        <button
          onClick={handleImpersonate}
          disabled={impersonating}
          className="flex items-center gap-2 px-4 py-2.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
        >
          {impersonating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          Log In As User
        </button>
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
              trialExpired ? "bg-red-500/20 text-red-400" : org.plan === "trial" ? "bg-yellow-500/20 text-yellow-400" : org.plan === "beta_tester" ? "bg-purple-500/20 text-purple-400" : "bg-green-500/20 text-green-400"
            }`}>
              {trialExpired ? "Trial Expired" : org.plan === "beta_tester" ? "Beta Tester" : org.plan}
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

      {/* Manage Subscription */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-6 mb-8">
        <h3 className="text-sm uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold mb-5">Manage Subscription</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Plan Select */}
          <div>
            <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Plan</label>
            <select
              value={editPlan}
              onChange={(e) => setEditPlan(e.target.value)}
              className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
            >
              <option value="trial">Trial</option>
              <option value="package_one">Starter ($15.95/mo)</option>
              <option value="package_two">Professional ($34.95/mo)</option>
              <option value="package_three">Business ($49.95/mo)</option>
              <option value="beta_tester">Beta Tester (Business Access)</option>
              <option value="complimentary">Complimentary (Free)</option>
            </select>
          </div>

          {/* Active Toggle */}
          <div>
            <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Status</label>
            <select
              value={editActive ? "active" : "inactive"}
              onChange={(e) => setEditActive(e.target.value === "active")}
              className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Trial End Date */}
          <div>
            <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Trial End Date</label>
            <input
              type="date"
              value={editTrialEnd}
              onChange={(e) => setEditTrialEnd(e.target.value)}
              className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
            />
          </div>

          {/* Actions */}
          <div className="flex items-end gap-2">
            <button
              onClick={handleSaveSubscription}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save
            </button>
            <button
              onClick={() => {
                setEditPlan(org.plan);
                setEditActive(org.is_active);
                setEditTrialEnd(org.trial_ends_at ? org.trial_ends_at.split("T")[0] : "");
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-[hsl(220,15%,20%)] hover:bg-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] text-sm rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="mt-4 pt-4 border-t border-[hsl(220,15%,20%)] flex flex-wrap gap-2">
          {/* Add days to trial */}
          {[7, 14, 30, 60, 90].map((days) => (
            <button
              key={days}
              onClick={() => {
                const base = editTrialEnd ? new Date(editTrialEnd) : new Date();
                const target = base < new Date() ? new Date() : base;
                target.setDate(target.getDate() + days);
                setEditTrialEnd(target.toISOString().split("T")[0]);
                if (editPlan !== "trial") setEditPlan("trial");
              }}
              className="text-xs px-3 py-1.5 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 rounded-md transition-colors"
            >
              +{days} Days Trial
            </button>
          ))}
          <button
            onClick={() => {
              setEditPlan("complimentary");
              setEditActive(true);
              setEditTrialEnd("");
            }}
            className="text-xs px-3 py-1.5 bg-green-500/10 text-green-400 hover:bg-green-500/20 rounded-md transition-colors"
          >
            Grant Complimentary Access
          </button>
          <button
            onClick={() => {
              setEditPlan("package_three");
              setEditActive(true);
              setEditTrialEnd("");
            }}
            className="text-xs px-3 py-1.5 bg-[hsl(210,100%,55%,0.1)] text-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,55%,0.2)] rounded-md transition-colors"
          >
            Grant Business Tier
          </button>
          <button
            onClick={() => {
              setEditPlan("beta_tester");
              setEditActive(true);
              setEditTrialEnd("");
            }}
            className="text-xs px-3 py-1.5 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 rounded-md transition-colors"
          >
            Set as Beta Tester
          </button>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminPlannerDetail;
