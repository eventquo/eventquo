import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { clearOrgIdCache } from "@/hooks/useOrgId";
import {
  Building2, Users, CalendarCheck, CreditCard, LogIn, Loader2, Save, RotateCcw,
  Mail, Phone, MessageSquare, FileText, Plus, Send, Trash2, Pencil, Search, Globe, ListChecks, Zap, Gift
} from "lucide-react";
import OrgOverridesCard from "@/components/super-admin/OrgOverridesCard";
import WhiteGloveToggleCard from "@/components/super-admin/WhiteGloveToggleCard";
import OrgModulesCard from "@/components/super-admin/OrgModulesCard";
import OrgPartnersCard from "@/components/super-admin/OrgPartnersCard";
import { format } from "date-fns";
import { toast } from "sonner";
import { PLAN_TIERS } from "@/hooks/useAuth";
import { useAuth } from "@/hooks/useAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent as AlertContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle as AlertTitle } from "@/components/ui/alert-dialog";

const COMM_TYPES = [
  { value: "call", label: "Phone Call", icon: Phone },
  { value: "email", label: "Email", icon: Mail },
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "other", label: "Note", icon: FileText },
] as const;

interface OrgNote {
  id: string;
  content: string;
  created_at: string;
  comm_type: string;
  subject: string | null;
}

const SuperAdminPlannerDetail = () => {
  const { orgId } = useParams<{ orgId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [org, setOrg] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);
  const [counts, setCounts] = useState({ clients: 0, trips: 0, vendors: 0 });
  const [loading, setLoading] = useState(true);
  const [impersonating, setImpersonating] = useState(false);

  // Subscription editing
  const [editPlan, setEditPlan] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editTrialEnd, setEditTrialEnd] = useState("");
  const [saving, setSaving] = useState(false);

  // Notes
  const [notes, setNotes] = useState<OrgNote[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");

  // Edit org
  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Delete
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Manual charge
  const [showCharge, setShowCharge] = useState(false);
  const [chargeType, setChargeType] = useState<"subscribe" | "one_time">("subscribe");
  const [chargePlan, setChargePlan] = useState("package_two");
  const [chargeCurrency, setChargeCurrency] = useState("usd");
  const [chargeAmount, setChargeAmount] = useState("");
  const [chargeDesc, setChargeDesc] = useState("");
  const [charging, setCharging] = useState(false);

  // Quos grant
  const [quoBalance, setQuoBalance] = useState<{ monthly_quos: number; top_up_quos: number } | null>(null);
  const [grantAmount, setGrantAmount] = useState("");
  const [grantReason, setGrantReason] = useState("");
  const [granting, setGranting] = useState(false);

  const fetchData = async () => {
    if (!orgId) return;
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

      const [profileRes, clientsRes, tripsRes, vendorsRes, notesRes] = await Promise.all([
        supabase.from("profiles").select("full_name, email, phone").eq("id", orgData.owner_id).single(),
        supabase.from("clients").select("id", { count: "exact", head: true }).eq("org_id", orgId),
        supabase.from("trips").select("id", { count: "exact", head: true }).eq("org_id", orgId),
        supabase.from("vendors").select("id", { count: "exact", head: true }).eq("org_id", orgId),
        supabase.from("org_notes" as any).select("*").eq("org_id", orgId).order("created_at", { ascending: false }),
      ]);
      setOwner(profileRes.data);
      setCounts({
        clients: clientsRes.count || 0,
        trips: tripsRes.count || 0,
        vendors: vendorsRes.count || 0,
      });
      setNotes((notesRes.data as unknown as OrgNote[]) || []);

      // Fetch quo balance
      const { data: quoData } = await supabase
        .from("quo_balances")
        .select("monthly_quos, top_up_quos")
        .eq("org_id", orgId)
        .maybeSingle();
      setQuoBalance(quoData ? { monthly_quos: (quoData as any).monthly_quos ?? 0, top_up_quos: (quoData as any).top_up_quos ?? 0 } : { monthly_quos: 50, top_up_quos: 0 });
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [orgId]);

  const handleGrantQuos = async () => {
    const amt = parseInt(grantAmount);
    if (!orgId || !amt || amt < 1) { toast.error("Enter a valid amount"); return; }
    setGranting(true);
    try {
      const { data, error } = await supabase.functions.invoke("grant-free-quos", {
        body: { org_id: orgId, amount: amt, reason: grantReason },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setQuoBalance({ monthly_quos: data.monthly_quos, top_up_quos: data.top_up_quos });
      setGrantAmount("");
      setGrantReason("");
      toast.success(`Granted ${amt} free Quos`);
    } catch (e: any) {
      toast.error("Failed: " + (e.message || "Unknown error"));
    }
    setGranting(false);
  };

  const handleSaveSubscription = async () => {
    if (!orgId) return;
    setSaving(true);
    try {
      const updates: any = {
        plan: editPlan,
        is_active: editActive,
        trial_ends_at: editTrialEnd ? new Date(editTrialEnd + "T23:59:59Z").toISOString() : null,
      };
      const { error } = await supabase.from("organizations").update(updates).eq("id", orgId);
      if (error) throw error;
      setOrg((prev: any) => prev ? { ...prev, ...updates } : prev);
      toast.success("Subscription updated");
    } catch (e: any) {
      toast.error("Failed to update: " + (e.message || "Unknown error"));
    }
    setSaving(false);
  };

  const handleImpersonate = async (redirectTo = "/admin") => {
    if (!org) return;
    setImpersonating(true);
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (currentSession) {
        // Only store the short-lived access token. Storing the refresh_token would
        // give any XSS attacker an indefinite super-admin session. On return,
        // if the access token has expired we sign out and redirect to /auth.
        sessionStorage.setItem("superadmin_return_session", JSON.stringify({ access_token: currentSession.access_token }));
      }
      const { data, error } = await supabase.functions.invoke("impersonate-user", {
        body: { target_user_id: org.owner_id },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessionError) throw sessionError;
      clearOrgIdCache();
      sessionStorage.setItem("impersonating_as", data.email);
      window.location.href = redirectTo;
    } catch (e: any) {
      console.error("Impersonation failed:", e);
      toast.error("Impersonation failed: " + (e.message || "Unknown error"));
      sessionStorage.removeItem("superadmin_return_session");
    }
    setImpersonating(false);
  };

  const addNote = async () => {
    if (!noteForm.content.trim() || !orgId || !user) return;
    setPostingNote(true);
    const { error } = await (supabase.from("org_notes" as any) as any).insert({
      org_id: orgId,
      user_id: user.id,
      content: noteForm.content.trim(),
      comm_type: noteForm.comm_type,
      subject: noteForm.subject.trim() || null,
    });
    setPostingNote(false);
    if (error) { toast.error("Failed to add note"); return; }
    setNoteForm({ content: "", comm_type: "other", subject: "" });
    setShowAddNote(false);
    fetchData();
  };

  const deleteNote = async (id: string) => {
    const { error } = await (supabase.from("org_notes" as any) as any).delete().eq("id", id);
    if (error) { toast.error("Failed to delete note"); return; }
    fetchData();
  };

  const openEdit = () => {
    if (!org) return;
    setEditName(org.name || "");
    setEditEmail(owner?.email || org.contact_email || "");
    setEditPhone(owner?.phone || org.contact_phone || "");
    setShowEdit(true);
  };

  const handleSaveEdit = async () => {
    if (!orgId || !org) return;
    setEditSaving(true);
    try {
      const email = editEmail.trim() || null;
      const phone = editPhone.trim() || null;
      const { error } = await supabase
        .from("organizations")
        .update({ name: editName.trim() || org.name, contact_email: email, contact_phone: phone })
        .eq("id", orgId);
      if (error) throw error;
      if (org.owner_id) {
        if (owner) {
          const { error: pErr } = await supabase.from("profiles").update({ email, phone }).eq("id", org.owner_id);
          if (pErr) throw pErr;
        } else {
          const { error: pErr } = await supabase.from("profiles").upsert({ id: org.owner_id, email, phone, full_name: "" });
          if (pErr) throw pErr;
        }
      }
      toast.success("Organization updated");
      setShowEdit(false);
      fetchData();
    } catch (e: any) {
      toast.error("Failed to update: " + (e.message || "Unknown error"));
    }
    setEditSaving(false);
  };

  const handleDelete = async () => {
    if (!orgId) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from("organizations").delete().eq("id", orgId);
      if (error) throw error;
      toast.success("Organization deleted");
      navigate("/super-admin/subscriptions");
    } catch (e: any) {
      toast.error("Failed to delete: " + (e.message || "Unknown error"));
    }
    setDeleting(false);
  };

  const handleManualCharge = async () => {
    if (!orgId) return;
    setCharging(true);
    try {
      const body: any = { action: chargeType, org_id: orgId, currency: chargeCurrency };
      if (chargeType === "subscribe") {
        body.plan = chargePlan;
      } else {
        const dollars = parseFloat(chargeAmount);
        if (isNaN(dollars) || dollars < 0.5) { toast.error("Amount must be at least $0.50"); setCharging(false); return; }
        body.amount_cents = Math.round(dollars * 100);
        body.description = chargeDesc || "Manual Charge";
      }
      const { data, error } = await supabase.functions.invoke("admin-charge", { body });
      if (error) throw error;
      if (data?.url) {
        window.open(data.url, "_blank");
        toast.success("Stripe checkout opened in a new tab");
        setShowCharge(false);
      } else {
        throw new Error("No checkout URL returned");
      }
    } catch (e: any) {
      toast.error("Charge failed: " + (e.message || "Unknown error"));
    }
    setCharging(false);
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-5 h-5 animate-spin text-[hsl(220,10%,50%)]" />
    </div>
  );
  if (!org) return <p className="text-red-400">Organization not found.</p>;

  const trialExpired = org.plan === "trial" && org.trial_ends_at && new Date(org.trial_ends_at) < new Date();

  const planLabel = (() => {
    if (trialExpired) return "Trial Expired";
    if (org.plan === "beta_tester") return "Beta Tester";
    if (org.plan === "complimentary") return "Complimentary";
    if (org.plan === "trial") return "Trial";
    const tier = PLAN_TIERS[org.plan as keyof typeof PLAN_TIERS];
    return tier ? tier.name : org.plan;
  })();

  const planColor = trialExpired
    ? "bg-red-500/20 text-red-400"
    : org.plan === "trial"
    ? "bg-yellow-500/20 text-yellow-400"
    : org.plan === "beta_tester"
    ? "bg-purple-500/20 text-purple-400"
    : "bg-green-500/20 text-green-400";

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <Link
          to="/super-admin/subscriptions"
          className="text-xs font-medium text-[hsl(220,10%,50%)] hover:text-white inline-flex items-center gap-1 mb-3 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          Subscriptions
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h1 className="text-xl font-semibold text-white break-words">{org.name}</h1>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={async () => {
                // Find this subscriber as a contact in the super admin's own CRM
                const ownerEmail = owner?.email || org?.contact_email;
                if (!ownerEmail) {
                  toast.error("No email found for this subscriber");
                  return;
                }
                const { data: myOrgId } = await supabase.rpc("get_user_org_id");
                if (!myOrgId) {
                  toast.error("Could not determine your organization");
                  return;
                }
                const { data: match } = await supabase
                  .from("clients")
                  .select("id")
                  .eq("org_id", myOrgId)
                  .eq("email", ownerEmail)
                  .limit(1);
                if (match && match.length > 0) {
                  navigate(`/admin/clients/${match[0].id}`);
                } else {
                  toast.error("No matching contact found in your CRM for " + ownerEmail);
                }
              }}
              size="sm"
              variant="outline"
              className="gap-1.5 border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,18%)] hover:text-white"
            >
              <Users className="w-3.5 h-3.5" />
              View Contact
            </Button>
            <Button
              onClick={() => handleImpersonate()}
              disabled={impersonating}
              size="sm"
              className="gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
            >
              {impersonating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
              Log In As User
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-6">

          {/* Identity Card */}
          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[hsl(210,100%,55%,0.15)] flex items-center justify-center">
                    <Building2 className="w-6 h-6 text-[hsl(210,100%,55%)]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">{org.name}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${planColor}`}>{planLabel}</span>
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                        {org.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[hsl(220,10%,55%)]">
                  {owner?.full_name && (
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> {owner.full_name}
                    </span>
                  )}
                  {owner?.email && (
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 shrink-0" /> <span className="break-all">{owner.email}</span>
                    </span>
                  )}
                  {owner?.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" /> {owner.phone}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[hsl(220,10%,45%)]">
                  Joined {format(new Date(org.created_at), "MMMM d, yyyy")}
                  {org.stripe_subscription_id && <span className="ml-3 font-mono">{org.stripe_subscription_id}</span>}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-3 border-t border-[hsl(220,15%,20%)]">
              {owner?.email && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(`mailto:${owner.email}`, "_blank")}
                  className="gap-1.5 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:text-white hover:bg-[hsl(220,15%,22%)]"
                >
                  <Mail className="w-3.5 h-3.5" /> Email
                </Button>
              )}
              {owner?.phone && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const smsUrl = `sms:${owner.phone}`;
                      window.open(smsUrl, "_blank");
                    }}
                    className="gap-1.5 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:text-white hover:bg-[hsl(220,15%,22%)]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Text
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      window.open(`tel:${owner.phone}`, "_blank");
                      if (user && orgId && window.confirm("Log this call to notes?")) {
                        (supabase.from("org_notes" as any) as any).insert({
                          org_id: orgId,
                          user_id: user.id,
                          content: `Called ${owner.phone}`,
                          comm_type: "call",
                          subject: null,
                        }).then(() => fetchData());
                      }
                    }}
                    className="gap-1.5 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:text-white hover:bg-[hsl(220,15%,22%)]"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </Button>
                </>
              )}
              <div className="flex-1" />
              <Button
                variant="ghost"
                size="sm"
                onClick={openEdit}
                className="gap-1.5 text-[hsl(220,10%,55%)] hover:text-white hover:bg-[hsl(220,15%,18%)]"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDelete(true)}
                className="gap-1.5 text-[hsl(220,10%,45%)] hover:text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Manage Subscription — front and center */}
          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-4 sm:p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[hsl(210,100%,55%,0.15)] flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-[hsl(210,100%,55%)]" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Manage Subscription</p>
                <p className="text-xs text-[hsl(220,10%,50%)]">Change plan, status, and trial settings</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Plan</label>
                <select
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value)}
                  className="w-full bg-[hsl(220,15%,10%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
                >
                  <option value="trial">Trial</option>
                  <option value="package_one">Starter ($29/mo)</option>
                  <option value="package_two">Professional ($49/mo)</option>
                  <option value="package_three">Business ($99/mo)</option>
                  <option value="beta_tester">Beta Tester (Business Access)</option>
                  <option value="complimentary">Complimentary (Free)</option>
                </select>
              </div>
              <div>
                <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Status</label>
                <select
                  value={editActive ? "active" : "inactive"}
                  onChange={(e) => setEditActive(e.target.value === "active")}
                  className="w-full bg-[hsl(220,15%,10%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div>
                <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Trial End Date</label>
                <input
                  type="date"
                  value={editTrialEnd}
                  onChange={(e) => setEditTrialEnd(e.target.value)}
                  className="w-full bg-[hsl(220,15%,10%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button
                  onClick={handleSaveSubscription}
                  disabled={saving}
                  size="sm"
                  className="gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditPlan(org.plan);
                    setEditActive(org.is_active);
                    setEditTrialEnd(org.trial_ends_at ? org.trial_ends_at.split("T")[0] : "");
                  }}
                  className="gap-1.5 border-[hsl(220,15%,22%)] text-[hsl(220,10%,60%)] hover:text-white hover:bg-[hsl(220,15%,18%)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="pt-4 border-t border-[hsl(220,15%,20%)] flex flex-wrap gap-2">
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
                  +{days}d Trial
                </button>
              ))}
              <button
                onClick={() => { setEditPlan("complimentary"); setEditActive(true); setEditTrialEnd(""); }}
                className="text-xs px-3 py-1.5 bg-green-500/10 text-green-400 hover:bg-green-500/20 rounded-md transition-colors"
              >
                Complimentary
              </button>
              <button
                onClick={() => { setEditPlan("package_three"); setEditActive(true); setEditTrialEnd(""); }}
                className="text-xs px-3 py-1.5 bg-[hsl(210,100%,55%,0.1)] text-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,55%,0.2)] rounded-md transition-colors"
              >
                Business Tier
              </button>
              <button
                onClick={() => { setEditPlan("beta_tester"); setEditActive(true); setEditTrialEnd(""); }}
                className="text-xs px-3 py-1.5 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 rounded-md transition-colors"
              >
                Beta Tester
              </button>
            </div>
          </div>



          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                  <FileText className="w-3.5 h-3.5 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Notes</p>
                  <p className="text-xs text-[hsl(220,10%,50%)]">{notes.length} note{notes.length !== 1 ? "s" : ""}</p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => setShowAddNote(true)}
                variant="outline"
                className="gap-1.5 border-[hsl(220,15%,22%)] text-[hsl(220,10%,65%)] hover:text-white hover:bg-[hsl(220,15%,18%)]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Note
              </Button>
            </div>

            {/* Search */}
            {notes.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,45%)]" />
                <Input
                  placeholder="Search notes…"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  className="pl-9 h-9 bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,40%)]"
                />
              </div>
            )}

            {/* Add note form */}
            {showAddNote && (
              <div className="rounded-lg border border-[hsl(220,15%,22%)] p-4 space-y-3 bg-[hsl(220,15%,10%)]">
                <div className="flex flex-col sm:flex-row gap-3">
                  <Select value={noteForm.comm_type} onValueChange={(v) => setNoteForm({ ...noteForm, comm_type: v })}>
                    <SelectTrigger className="w-full sm:w-[140px] h-9 bg-[hsl(220,15%,12%)] border-[hsl(220,15%,22%)] text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COMM_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder="Subject (optional)"
                    value={noteForm.subject}
                    onChange={(e) => setNoteForm({ ...noteForm, subject: e.target.value })}
                    className="flex-1 h-9 bg-[hsl(220,15%,12%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,40%)]"
                  />
                </div>
                <Textarea
                  placeholder="Note details…"
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  rows={3}
                  className="resize-none bg-[hsl(220,15%,12%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,40%)]"
                />
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" size="sm" onClick={() => setShowAddNote(false)} className="border-[hsl(220,15%,22%)] text-[hsl(220,10%,60%)]">Cancel</Button>
                  <Button size="sm" onClick={addNote} disabled={postingNote || !noteForm.content.trim()} className="gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white">
                    {postingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Save Note
                  </Button>
                </div>
              </div>
            )}

            {(() => {
              const q = noteSearch.toLowerCase().trim();
              const filtered = q ? notes.filter(n =>
                n.content.toLowerCase().includes(q) ||
                (n.subject && n.subject.toLowerCase().includes(q)) ||
                n.comm_type.toLowerCase().includes(q)
              ) : notes;

              if (filtered.length === 0 && !showAddNote) {
                return <p className="text-[hsl(220,10%,45%)] text-sm text-center py-6">{q ? "No notes match your search." : "No notes yet."}</p>;
              }
              return (
                <div className="space-y-2">
                  {filtered.map((n) => {
                    const typeInfo = COMM_TYPES.find(t => t.value === n.comm_type) || COMM_TYPES[3];
                    const Icon = typeInfo.icon;
                    return (
                      <div key={n.id} className="rounded-lg bg-[hsl(220,15%,10%)] px-4 py-3 group hover:bg-[hsl(220,15%,12%)] transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-3 min-w-0">
                            <Icon className="w-4 h-4 text-[hsl(220,10%,50%)] mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold tracking-wide uppercase text-[hsl(220,10%,50%)]">{typeInfo.label}</span>
                                {n.subject && <span className="text-sm font-medium text-white">— {n.subject}</span>}
                              </div>
                              <p className="text-sm text-[hsl(220,10%,70%)] mt-1 whitespace-pre-wrap">{n.content}</p>
                              <p className="text-xs text-[hsl(220,10%,40%)] mt-1">
                                {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                              </p>
                            </div>
                          </div>
                          <button onClick={() => deleteNote(n.id)} className="opacity-0 group-hover:opacity-100 text-[hsl(220,10%,45%)] hover:text-red-400 transition-all">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {orgId && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <OrgOverridesCard orgId={orgId} />
              <OrgModulesCard orgId={orgId} />
              <OrgPartnersCard orgId={orgId} />
              <WhiteGloveToggleCard orgId={orgId} />
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="hidden lg:block w-80 space-y-4 shrink-0">
          {/* Monthly Value */}
          {(() => {
            const tier = PLAN_TIERS[org.plan as keyof typeof PLAN_TIERS];
            const basePlanPrice = tier ? tier.price : 0;
            const isComplimentary = org.plan === "complimentary" || org.plan === "beta_tester";
            const subtotal = basePlanPrice;
            const discount = isComplimentary ? subtotal : 0;
            const monthlyValue = subtotal - discount;

            return (
              <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
                <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold">Monthly Value</h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[hsl(220,10%,55%)] text-xs">Plan ({tier ? tier.name : org.plan})</span>
                    <span className="text-white text-xs font-medium">${basePlanPrice.toFixed(2)}</span>
                  </div>
                  {isComplimentary && (
                    <div className="flex items-center justify-between">
                      <span className="text-green-400 text-xs">Discount (100%)</span>
                      <span className="text-green-400 text-xs font-medium">-${discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t border-[hsl(220,15%,20%)] pt-2 mt-2 flex items-center justify-between">
                    <span className="text-[hsl(220,10%,70%)] text-sm font-semibold">Total</span>
                    <span className={`text-lg font-bold ${monthlyValue === 0 ? "text-green-400" : "text-white"}`}>
                      ${monthlyValue.toFixed(2)}
                      <span className="text-[hsl(220,10%,45%)] text-xs font-normal">/mo</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Usage Stats */}
          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold">Usage</h3>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><Users className="w-3.5 h-3.5" /> Contacts</span>
                <span className="text-white font-semibold">{counts.clients}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><CalendarCheck className="w-3.5 h-3.5" /> Events</span>
                <span className="text-white font-semibold">{counts.trips}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,60%)] text-sm flex items-center gap-2"><Globe className="w-3.5 h-3.5" /> Companies</span>
                <span className="text-white font-semibold">{counts.vendors}</span>
              </div>
            </div>
          </div>

          {/* AI Quos */}
          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-purple-400" /> AI Quos
            </h3>
            {quoBalance && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[hsl(220,10%,55%)] text-xs">Monthly</span>
                  <span className="text-white text-xs font-semibold">{quoBalance.monthly_quos}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[hsl(220,10%,55%)] text-xs">Top-Up</span>
                  <span className="text-purple-400 text-xs font-semibold">{quoBalance.top_up_quos}</span>
                </div>
                <div className="border-t border-[hsl(220,15%,20%)] pt-2 flex items-center justify-between">
                  <span className="text-[hsl(220,10%,70%)] text-sm font-semibold">Total</span>
                  <span className="text-white text-sm font-bold">{quoBalance.monthly_quos + quoBalance.top_up_quos}</span>
                </div>
              </div>
            )}
            <div className="space-y-2 pt-1">
              <Input
                type="number"
                min="1"
                placeholder="Amount"
                value={grantAmount}
                onChange={(e) => setGrantAmount(e.target.value)}
                className="h-8 text-xs bg-[hsl(220,15%,10%)] border-[hsl(220,15%,20%)] text-white"
              />
              <Input
                placeholder="Reason (optional)"
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                className="h-8 text-xs bg-[hsl(220,15%,10%)] border-[hsl(220,15%,20%)] text-white"
              />
              <Button
                size="sm"
                onClick={handleGrantQuos}
                disabled={granting || !grantAmount}
                className="w-full gap-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs"
              >
                {granting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gift className="w-3.5 h-3.5" />}
                Grant Free Quos
              </Button>
            </div>
          </div>


          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold">Subscription</h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,55%)] text-xs">Plan</span>
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${planColor}`}>{planLabel}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,55%)] text-xs">Status</span>
                <span className={`text-xs px-2 py-0.5 rounded font-semibold ${org.is_active ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                  {org.is_active ? "Active" : "Inactive"}
                </span>
              </div>
              {org.trial_ends_at && (
                <div className="flex items-center justify-between">
                  <span className="text-[hsl(220,10%,55%)] text-xs">Trial Ends</span>
                  <span className="text-white text-xs">{format(new Date(org.trial_ends_at), "MMM d, yyyy")}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[hsl(220,10%,55%)] text-xs">Joined</span>
                <span className="text-white text-xs">{format(new Date(org.created_at), "MMM d, yyyy")}</span>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => setShowCharge(true)}
              className="w-full mt-2 gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white text-xs"
            >
              <CreditCard className="w-3.5 h-3.5" /> Charge Card
            </Button>
          </div>

          {/* Owner Info */}
          <div className="rounded-xl border border-[hsl(220,15%,20%)] bg-[hsl(220,15%,13%)] p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-wider text-[hsl(220,10%,50%)] font-semibold">Owner</h3>
            <p className="text-white text-sm font-medium">{owner?.full_name || "—"}</p>
            <p className="text-[hsl(220,10%,50%)] text-xs break-all">{owner?.email || "—"}</p>
            {owner?.phone && <p className="text-[hsl(220,10%,50%)] text-xs">{owner.phone}</p>}
          </div>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,20%)] text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Edit Organization</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); handleSaveEdit(); }} className="space-y-4">
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Organization Name</label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white"
              />
            </div>
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Owner Email</label>
              <Input
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white"
              />
            </div>
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Owner Phone</label>
              <Input
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="+1 555 123 4567"
                className="bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,35%)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowEdit(false)} className="border-[hsl(220,15%,22%)] text-[hsl(220,10%,60%)]">
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={editSaving} className="gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white">
                {editSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertContent className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,20%)]">
          <AlertDialogHeader>
            <AlertTitle className="text-white">Delete Organization</AlertTitle>
            <AlertDialogDescription className="text-[hsl(220,10%,55%)]">
              This will permanently delete <strong className="text-white">{org.name}</strong> and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[hsl(220,15%,22%)] text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertContent>
      </AlertDialog>

      {/* Manual Charge Dialog */}
      <Dialog open={showCharge} onOpenChange={setShowCharge}>
        <DialogContent className="bg-[hsl(220,15%,13%)] border-[hsl(220,15%,20%)] text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Charge Card — {org.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Charge Type Toggle */}
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Charge Type</label>
              <div className="flex gap-1 bg-[hsl(220,15%,10%)] p-1 rounded-lg">
                <button
                  onClick={() => setChargeType("subscribe")}
                  className={`flex-1 px-3 py-2 text-xs rounded font-medium transition-colors ${chargeType === "subscribe" ? "bg-[hsl(210,100%,55%)] text-white" : "text-[hsl(220,10%,55%)] hover:text-white"}`}
                >
                  New Subscription
                </button>
                <button
                  onClick={() => setChargeType("one_time")}
                  className={`flex-1 px-3 py-2 text-xs rounded font-medium transition-colors ${chargeType === "one_time" ? "bg-[hsl(210,100%,55%)] text-white" : "text-[hsl(220,10%,55%)] hover:text-white"}`}
                >
                  One-Time Charge
                </button>
              </div>
            </div>

            {/* Currency */}
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Currency</label>
              <select
                value={chargeCurrency}
                onChange={(e) => setChargeCurrency(e.target.value)}
                className="w-full bg-[hsl(220,15%,10%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
              >
                <option value="usd">USD ($)</option>
                <option value="cad">CAD (C$)</option>
              </select>
            </div>

            {chargeType === "subscribe" ? (
              <div>
                <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Plan</label>
                <select
                  value={chargePlan}
                  onChange={(e) => setChargePlan(e.target.value)}
                  className="w-full bg-[hsl(220,15%,10%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
                >
                  <option value="package_one">Starter ($29/mo)</option>
                  <option value="package_two">Professional ($49/mo)</option>
                  <option value="package_three">Business ($99/mo)</option>
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Amount ({chargeCurrency === "cad" ? "C$" : "$"})</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.50"
                    placeholder="49.00"
                    value={chargeAmount}
                    onChange={(e) => setChargeAmount(e.target.value)}
                    className="bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white"
                  />
                </div>
                <div>
                  <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Description</label>
                  <Input
                    placeholder="e.g. Setup fee, custom add-on"
                    value={chargeDesc}
                    onChange={(e) => setChargeDesc(e.target.value)}
                    className="bg-[hsl(220,15%,10%)] border-[hsl(220,15%,22%)] text-white placeholder:text-[hsl(220,10%,35%)]"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCharge(false)} className="border-[hsl(220,15%,22%)] text-[hsl(220,10%,60%)]">
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={charging}
                onClick={handleManualCharge}
                className="gap-1.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
              >
                {charging ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CreditCard className="w-3.5 h-3.5" />}
                {chargeType === "subscribe" ? "Open Checkout" : "Charge Now"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminPlannerDetail;
