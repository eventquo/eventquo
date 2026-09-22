import { useEffect, useState } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Workflow, Users, Building2, Calendar, UserPlus, ArrowRight, Zap, CheckCircle2, Clock, CircleDot, Trash2, CreditCard, FileText, Pencil, Loader2, PenLine } from "lucide-react";
import SectionTabBar, { type SectionTab } from "@/components/admin/SectionTabBar";
import FlowsAnalytics from "@/components/admin/analytics/FlowsAnalytics";
import FlowsActivity from "@/components/admin/activity/FlowsActivity";
import SectionSettingsPlaceholder from "@/components/admin/SectionSettingsPlaceholder";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Flow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_entity: string;
  trigger_event: string;
  contact_count: number;
  created_at: string;
  updated_at: string;
}

const TRIGGER_LABELS: Record<string, string> = {
  created: "Created",
  tag_added: "Tag Added",
  event_date: "Event Date",
  type_changed: "Type Changed",
  payment_created: "Payment Created",
  payment_paid: "Payment Paid",
  form_submitted: "Form Submitted",
  date_reached: "Date Reached",
  call_missed: "Call Missed",
};

const ENTITY_CONFIG: Record<string, { icon: React.ElementType; label: string; color: string; bg: string }> = {
  contact: { icon: Users, label: "Contacts", color: "text-blue-500", bg: "bg-blue-500/10" },
  vendor: { icon: Building2, label: "Companies", color: "text-purple-500", bg: "bg-purple-500/10" },
  event: { icon: Calendar, label: "Events", color: "text-green-500", bg: "bg-green-500/10" },
  staff: { icon: UserPlus, label: "Staff", color: "text-orange-500", bg: "bg-orange-500/10" },
  payment: { icon: CreditCard, label: "Payments", color: "text-emerald-500", bg: "bg-emerald-500/10" },
  form_submission: { icon: FileText, label: "Forms", color: "text-pink-500", bg: "bg-pink-500/10" },
};

const AdminFlows = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sectionTab, setSectionTab] = useState<SectionTab>("main");
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  const [deleteFlowId, setDeleteFlowId] = useState<string | null>(null);

  // Edit name/description dialog state
  const [editingFlow, setEditingFlow] = useState<Flow | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchFlows = async () => {
    if (!orgId) { setLoading(false); return; }
    const { data, error } = await (supabase.from("flows") as any)
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false });
    if (error) { toast.error("Failed to load flows"); setLoading(false); return; }
    const flowList = (data as Flow[]) || [];

    // Count active enrollments per flow using individual count queries to avoid 1000-row limit
    if (flowList.length > 0) {
      const countPromises = flowList.map(async (f) => {
        const { count } = await (supabase.from("flow_enrollments") as any)
          .select("id", { count: "exact", head: true })
          .eq("flow_id", f.id)
          .eq("status", "active");
        f.contact_count = count || 0;
      });
      await Promise.all(countPromises);
    }

    setFlows(flowList);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchFlows(); }, [orgId]);

  const handleDeleteFlow = async () => {
    if (!deleteFlowId) return;
    // Delete related data first, then the flow
    await (supabase.from("flow_step_runs") as any)
      .delete()
      .in("enrollment_id",
        (await (supabase.from("flow_enrollments") as any).select("id").eq("flow_id", deleteFlowId)).data?.map((e: any) => e.id) || []
      );
    await (supabase.from("flow_enrollments") as any).delete().eq("flow_id", deleteFlowId);
    await (supabase.from("flow_steps") as any).delete().eq("flow_id", deleteFlowId);
    const { error } = await (supabase.from("flows") as any).delete().eq("id", deleteFlowId);
    if (error) { toast.error("Failed to delete flow"); }
    else { toast.success("Flow deleted"); fetchFlows(); }
    setDeleteFlowId(null);
  };

  const handleCreateFlow = async () => {
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user!.id)
      .eq("role", "admin" as any)
      .limit(1);
    const orgId = roleData && roleData.length > 0 ? roleData[0].org_id : null;

    const { data, error } = await (supabase.from("flows") as any).insert({
      name: "Untitled Flow",
      description: "",
      status: "draft",
      trigger_entity: "contact",
      trigger_event: "created",
      org_id: orgId,
    }).select("id").single();

    if (error) { toast.error("Failed to create flow"); return; }
    if (data?.id) navigate(`/admin/flows/${data.id}`);
  };

  const liveFlows = flows.filter(f => f.status === "live");
  const draftFlows = flows.filter(f => f.status === "draft");
  const totalEnrolled = flows.reduce((sum, f) => sum + (f.contact_count || 0), 0);

  const stats = [
    { label: "Total Flows", value: flows.length, icon: Workflow, filterKey: null, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
    { label: "Live", value: liveFlows.length, icon: CheckCircle2, filterKey: "live", iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "Drafts", value: draftFlows.length, icon: Clock, filterKey: "draft", iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { label: "Active Enrolled", value: totalEnrolled, icon: CircleDot, filterKey: null, iconBg: "bg-icon-lavender", iconColor: "text-primary" },
  ];

  const filtered = activeFilter
    ? flows.filter(f => f.status === activeFilter)
    : flows;

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="text-muted-foreground text-sm">Loading…</div>
    </div>
  );

  return (
    <UpgradeGate
      minTier="package_three"
      featureName="Task Flow Automations"
      upgradeMessage="Unlock Business Tier to put your agency on autopilot — Triggers, conditional logic, and auto-reminders that close more bookings while you sleep."
    >
    <div>
      <AdminPageHeader
        title="Your Task Flows List"
        icon={Workflow}
        subtitle="Automate follow-ups and reminders"
        tabs={<SectionTabBar activeTab={sectionTab} onTabChange={setSectionTab} mainLabel="Flows" mainIcon={Workflow} />}
      >
        {sectionTab === "main" && (
          <Button onClick={handleCreateFlow} className="gap-2 shrink-0">
            <Plus className="w-4 h-4" /> New Flow
          </Button>
        )}
      </AdminPageHeader>
      {sectionTab === "analytics" && <FlowsAnalytics />}
      {sectionTab === "activity" && <FlowsActivity />}
      {sectionTab === "settings" && <SectionSettingsPlaceholder section="Task Flows" />}
      {sectionTab === "main" && <>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const isActive = activeFilter === stat.filterKey;
          const isClickable = stat.filterKey !== null;
          return (
            <div
              key={stat.label}
              onClick={() => {
                if (!isClickable) return;
                setActiveFilter(isActive ? null : stat.filterKey);
              }}
              className={cn(
                "rounded-xl border bg-card p-5 transition-all",
                isClickable && "cursor-pointer hover:shadow-md",
                isActive && "border-primary/40 bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${stat.iconColor}`} />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
              <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
            </div>
          );
        })}
      </div>

      {/* Active filter pill */}
      {activeFilter && (
        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs text-muted-foreground">Showing:</span>
          <span className="px-2 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase bg-accent/10 text-accent border border-accent/20 rounded-full capitalize">
            {activeFilter}
          </span>
          <button
            onClick={() => setActiveFilter(null)}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
          >
            Clear
          </button>
        </div>
      )}

      {/* Flows list */}
      {filtered.length === 0 ? (
        <div className="bg-background border border-border rounded-xl p-12 text-center">
          <Workflow className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm mb-4">
            {activeFilter ? `No ${activeFilter} flows` : "No flows created yet"}
          </p>
          {!activeFilter && (
            <Button onClick={handleCreateFlow} variant="outline" className="gap-2">
              <Plus className="w-4 h-4" /> Create your first flow
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map(flow => {
            const entityConfig = ENTITY_CONFIG[flow.trigger_entity] ?? ENTITY_CONFIG.contact;
            const EntityIcon = entityConfig.icon;
            const isLive = flow.status === "live";

            return (
              <div
                key={flow.id}
                className="group border border-border bg-card rounded-xl p-5 cursor-pointer hover:border-primary/40 hover:shadow-sm transition-all"
                onClick={() => navigate(`/admin/flows/${flow.id}`)}
              >
                <div className="flex items-start gap-4">
                  {/* Entity icon */}
                  <div className={cn("p-3 rounded-xl shrink-0", entityConfig.bg)}>
                    <EntityIcon className={cn("w-5 h-5", entityConfig.color)} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-2 mb-1.5">
                      <h3 className="text-sm font-semibold text-foreground flex-1 leading-snug">{flow.name}</h3>
                      <Badge
                        variant={isLive ? "default" : "outline"}
                        className={cn(
                          "shrink-0 text-[10px] px-2 py-0.5 h-auto",
                          isLive && "bg-green-500/15 text-green-700 border-green-300 hover:bg-green-500/20"
                        )}
                      >
                        {isLive ? (
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                            Live
                          </span>
                        ) : "Draft"}
                      </Badge>
                    </div>

                    {flow.description && (
                      <p className="text-xs text-muted-foreground mb-2.5 line-clamp-1">{flow.description}</p>
                    )}

                    {/* Trigger info */}
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Zap className="w-3 h-3 shrink-0" />
                      <span>When</span>
                      <span className="font-medium text-foreground">{entityConfig.label}</span>
                      <span className="text-muted-foreground">→</span>
                      <span>{TRIGGER_LABELS[flow.trigger_event] ?? flow.trigger_event}</span>
                    </div>

                    {(flow.contact_count ?? 0) > 0 && (
                      <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {flow.contact_count} active
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFlow(flow);
                        setEditName(flow.name || "");
                        setEditDescription(flow.description || "");
                      }}
                      title="Edit name & description"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => { e.stopPropagation(); setDeleteFlowId(flow.id); }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors mt-0.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!deleteFlowId} onOpenChange={(open) => !open && setDeleteFlowId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Flow</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this flow, all its steps, enrollments, and run history. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteFlow} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editingFlow} onOpenChange={(open) => { if (!open && !savingEdit) setEditingFlow(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <PenLine className="w-5 h-5 text-primary" />
              </div>
              <DialogTitle className="text-lg">Edit Flow Details</DialogTitle>
            </div>
            <DialogDescription className="text-sm text-muted-foreground">
              Update the name and description for this flow.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Name</label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="e.g. New Trial Onboarding"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Description</label>
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="What does this flow do?"
                rows={4}
              />
            </div>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setEditingFlow(null)} disabled={savingEdit} className="flex-1">
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!editingFlow) return;
                const trimmedName = editName.trim();
                if (!trimmedName) { toast.error("Name is required"); return; }
                setSavingEdit(true);
                const { error } = await (supabase.from("flows") as any)
                  .update({ name: trimmedName, description: editDescription.trim() || null })
                  .eq("id", editingFlow.id);
                setSavingEdit(false);
                if (error) { toast.error("Failed to save: " + (error.message || error.code)); return; }
                setFlows(prev => prev.map(f => f.id === editingFlow.id ? { ...f, name: trimmedName, description: editDescription.trim() || null } : f));
                toast.success("Flow updated");
                setEditingFlow(null);
              }}
              disabled={savingEdit}
              className="flex-1 gap-1.5"
            >
              {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>}
    </div>
    </UpgradeGate>
  );
};

export default AdminFlows;
