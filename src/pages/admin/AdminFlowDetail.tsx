import { useEffect, useState, useRef, useCallback } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, Plus, Trash2, Mail, Phone, MessageSquare, CheckSquare, Loader2,
  Tag, X, ChevronDown, ZapOff, LayoutTemplate, PenLine, Users, Zap,
  AlertCircle, ListTodo, Layers, Lock, GitBranch, Filter, Webhook, UserCog, TagIcon,
  Clock, CalendarIcon, Send, Eye, MousePointerClick, AlertTriangle, MailX, UserX
} from "lucide-react";
import FlowTriggerPicker from "@/components/admin/FlowTriggerPicker";
import { getTriggerDef } from "@/lib/flow-triggers";
import { ArrowUp, ArrowDown } from "lucide-react";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import StepFilterEditor, { StepConditions } from "@/components/admin/StepFilterEditor";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import RichTextEditor from "@/components/admin/RichTextEditor";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import FlowAnalyticsPanel from "@/components/admin/FlowAnalyticsPanel";
import FlowContactsDrilldown from "@/components/admin/FlowContactsDrilldown";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

interface Flow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_entity: string;
  trigger_event: string;
  trigger_type?: string;
  conditions: any;
  contact_count: number;
  org_id: string;
}

interface FlowStep {
  id: string;
  flow_id: string;
  sort_order: number;
  name: string;
  action_type: string;
  delay_days: number;
  delay_time: string;
  schedule_type: string;
  scheduled_date: string | null;
  status: string;
  subject: string | null;
  body: string | null;
  is_batch: boolean;
  conditions: StepConditions | null;
}

interface TagRow {
  id: string;
  name: string;
  color: string;
  group_id?: string | null;
}

interface TagGroupRow {
  id: string;
  name: string;
  color: string;
}

interface MessageTemplate {
  id: string;
  name: string;
  body: string;
}

// Custom icon: envelope with lightning bolt
const AutoEmailIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <polyline points="2,4 12,13 22,4" />
    <path d="M13 12l-2 4h3l-2 4" strokeWidth="2.5" />
  </svg>
);

const ACTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  auto_email: AutoEmailIcon,
  email: Mail,
  sms: MessageSquare,
  auto_sms: Send,
  phone: Phone,
  todo: CheckSquare,
  webhook: Webhook,
  update_contact: UserCog,
  add_tag: TagIcon,
};

const ACTION_LABELS: Record<string, string> = {
  auto_email: "Automated Email",
  email: "Email Task",
  sms: "SMS Task",
  auto_sms: "Automated SMS",
  phone: "Phone Call",
  todo: "To Do",
  webhook: "Webhook",
  update_contact: "Update Contact",
  add_tag: "Add Tag",
};

const ACTION_COLORS: Record<string, string> = {
  auto_email: "bg-amber-500/10 text-amber-600",
  email: "bg-blue-500/10 text-blue-600",
  sms: "bg-purple-500/10 text-purple-600",
  auto_sms: "bg-fuchsia-500/10 text-fuchsia-600",
  phone: "bg-green-500/10 text-green-600",
  todo: "bg-orange-500/10 text-orange-600",
  webhook: "bg-cyan-500/10 text-cyan-600",
  update_contact: "bg-indigo-500/10 text-indigo-600",
  add_tag: "bg-teal-500/10 text-teal-600",
};

const TODO_PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const AdminFlowDetail = () => {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const { orgId } = useOrgId();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [tagGroups, setTagGroups] = useState<TagGroupRow[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [orgForms, setOrgForms] = useState<{ id: string; name: string }[]>([]);
  const [orgClientTypes, setOrgClientTypes] = useState<{ value: string; label: string }[]>([]);
  const [customDateFields, setCustomDateFields] = useState<{ id: string; field_name: string; entity_type: string }[]>([]);
  const [pipelineStages, setPipelineStages] = useState<{ id: string; name: string; color: string; client_type_key: string }[]>([]);
  const [staffMembers, setStaffMembers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const [emailMode, setEmailMode] = useState<Record<string, "template" | "custom">>({});
  const [stepCounts, setStepCounts] = useState<Record<string, { completed: number; scheduled: number; failed: number; skipped: number }>>({});
  
  
  const [activeTab, setActiveTab] = useState<"flow" | "analytics">("flow");

  // Backfill dialog state
  const [showBackfillDialog, setShowBackfillDialog] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [eligibleCount, setEligibleCount] = useState<number>(0);
  const [drilldown, setDrilldown] = useState<{ open: boolean; title: string; contactIds: string[] }>({ open: false, title: "", contactIds: [] });
  const { hasConnectedInbox } = useConnectedInbox();

  const fetchData = async () => {
    if (!flowId || !orgId) return;
    const [{ data: flowData }, { data: stepsData }, { data: tagsData }, { data: templatesData }, { data: runCounts }, { data: formsData }, { data: tagGroupsData }, { data: dateFieldsData }, { data: clientTypesData }, { data: stagesData }, { data: staffData }] = await Promise.all([
      (supabase.from("flows") as any).select("*").eq("id", flowId).single(),
      (supabase.from("flow_steps") as any).select("*").eq("flow_id", flowId).order("sort_order"),
      (supabase.from("tags") as any).select("id, name, color, group_id").eq("org_id", orgId).order("name"),
      (supabase.from("message_templates") as any).select("id, name, body").eq("org_id", orgId).order("name"),
      (supabase.from("flow_step_runs") as any).select("step_id, status, enrollment_id, flow_enrollments!inner(status, flow_id)").eq("flow_enrollments.flow_id", flowId).in("flow_enrollments.status", ["active", "completed"]),
      (supabase.from("forms") as any).select("id, name").eq("org_id", orgId).eq("is_active", true).order("name"),
      (supabase.from("tag_groups") as any).select("id, name, color").eq("org_id", orgId).order("name"),
      (supabase.from("custom_fields") as any).select("id, field_name, entity_type").eq("org_id", orgId).in("field_type", ["date", "datetime"]).order("field_name"),
      (supabase.from("client_types") as any).select("key, label").eq("org_id", orgId).order("sort_order"),
      (supabase.from("pipeline_stages") as any).select("id, name, color, client_type_key").eq("org_id", orgId).order("sort_order"),
      (supabase.from("user_roles") as any).select("user_id, profiles!inner(full_name)").eq("org_id", orgId).in("role", ["admin", "staff"]),
    ]);
    if (flowData) setFlow(flowData as Flow);
    if (stepsData) setSteps(stepsData as FlowStep[]);
    if (tagsData) setTags((tagsData as TagRow[]) || []);
    if (tagGroupsData) setTagGroups((tagGroupsData as TagGroupRow[]) || []);
    if (templatesData) setTemplates((templatesData as MessageTemplate[]) || []);
    if (formsData) setOrgForms(formsData as { id: string; name: string }[]);
    if (dateFieldsData) setCustomDateFields(dateFieldsData as { id: string; field_name: string; entity_type: string }[]);
    if (clientTypesData && clientTypesData.length > 0) {
      setOrgClientTypes((clientTypesData as { key: string; label: string }[]).map(ct => ({ value: ct.key, label: ct.label })));
    } else {
      setOrgClientTypes([
        { value: "lead", label: "Lead" },
        { value: "booked", label: "Booked" },
        { value: "current", label: "Current Contact" },
        { value: "past", label: "Past Contact" },
      ]);
    }
    if (stagesData) setPipelineStages(stagesData as { id: string; name: string; color: string; client_type_key: string }[]);
    if (staffData) {
      const members = (staffData as any[]).map((r: any) => ({
        id: r.user_id,
        name: r.profiles?.full_name || "Unknown",
      }));
      // Deduplicate by user_id
      const seen = new Set<string>();
      setStaffMembers(members.filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; }));
    }
    // Build step counts from run data
    const counts: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }> = {};
    const stepIds = new Set((stepsData || []).map((s: any) => s.id));
    for (const run of (runCounts || [])) {
      if (!stepIds.has(run.step_id)) continue;
      if (!counts[run.step_id]) counts[run.step_id] = { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
      const status = run.status as string;
      if (status === "completed") counts[run.step_id].completed++;
      else if (status === "scheduled") counts[run.step_id].scheduled++;
      else if (status === "failed") counts[run.step_id].failed++;
      else if (status === "skipped") counts[run.step_id].skipped++;
    }
    setStepCounts(counts);


    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [flowId, orgId]);

  const handleSaveFlow = async () => {
    if (!flow) return;
    setSaving(true);
    const { error } = await (supabase.from("flows") as any).update({
      name: flow.name,
      description: flow.description,
      status: flow.status,
      trigger_entity: flow.trigger_entity,
      trigger_event: flow.trigger_event,
      conditions: flow.conditions,
    }).eq("id", flow.id);
    if (error) { toast.error("Failed to save"); setSaving(false); return; }
    toast.success("Flow saved");
    setSaving(false);
  };

  // Estimate eligible count for backfill dialog — returns the count
  const estimateEligible = async (currentFlow: Flow): Promise<number> => {
    // First, get contacts already enrolled in this flow
    const { data: existingEnrollments } = await (supabase.from("flow_enrollments") as any)
      .select("entity_id")
      .eq("flow_id", currentFlow.id);
    const enrolledIds = new Set((existingEnrollments || []).map((e: any) => e.entity_id));

    let count = 0;
    if (currentFlow.trigger_entity === "contact") {
      if (currentFlow.trigger_event === "created" || currentFlow.trigger_event === "type_changed") {
        const { data: clients } = await (supabase.from("clients") as any)
          .select("id")
          .eq("org_id", currentFlow.org_id);
        count = (clients || []).filter((c: any) => !enrolledIds.has(c.id)).length;
      } else if (currentFlow.trigger_event === "tag_added") {
        const tagId = currentFlow.conditions?.trigger_tag_id;
        const tagType = currentFlow.conditions?.trigger_tag_type || "tag";
        if (tagId) {
          let tagIdsToMatch: string[] = [];
          if (tagType === "tag_group") {
            // Get all tags in this group
            const { data: groupTags } = await (supabase.from("tags") as any)
              .select("id")
              .eq("group_id", tagId);
            tagIdsToMatch = (groupTags || []).map((t: any) => t.id);
          } else {
            tagIdsToMatch = [tagId];
          }
          if (tagIdsToMatch.length > 0) {
            const { data: contactTags } = await (supabase.from("contact_tags") as any)
              .select("client_id")
              .in("tag_id", tagIdsToMatch);
            const uniqueClients = new Set((contactTags || []).map((ct: any) => ct.client_id));
            count = [...uniqueClients].filter(id => !enrolledIds.has(id)).length;
          }
        }
      }
    } else if (currentFlow.trigger_entity === "payment") {
      let query = (supabase.from("payments") as any)
        .select("client_id, clients!inner(org_id)")
        .eq("clients.org_id", currentFlow.org_id);
      if (currentFlow.trigger_event === "payment_paid") {
        query = query.eq("status", "paid");
      }
      const { data } = await query;
      const uniqueClients = new Set((data || []).map((p: any) => p.client_id));
      count = [...uniqueClients].filter(id => !enrolledIds.has(id)).length;
    } else if (currentFlow.trigger_entity === "form_submission") {
      let query = (supabase.from("form_submissions") as any)
        .select("client_id, forms!inner(org_id)")
        .eq("forms.org_id", currentFlow.org_id)
        .not("client_id", "is", null);
      const formId = currentFlow.conditions?.trigger_form_id;
      if (formId) query = query.eq("form_id", formId);
      const { data } = await query;
      const uniqueClients = new Set((data || []).map((fs: any) => fs.client_id));
      count = [...uniqueClients].filter(id => !enrolledIds.has(id)).length;
    }
    setEligibleCount(count);
    return count;
  };

  // Handle flow status toggle — show backfill prompt when going live
   const handleStatusToggle = async (checked: boolean) => {
    if (!flow) return;
    const newStatus = checked ? "live" : "draft";
    if (newStatus === "live" && flow.status === "draft") {
      const count = await estimateEligible(flow);
      if (count > 0) {
        setPendingStatus(newStatus);
        setShowBackfillDialog(true);
      } else {
        const updatedFlow = { ...flow, status: newStatus };
        setFlow(updatedFlow);
        await (supabase.from("flows") as any).update({ status: newStatus }).eq("id", flow.id);
        toast.success("Flow is now live. New contacts will be enrolled going forward.");
      }
    } else {
      // Going from live → draft: stop the flow, preserve enrollment state
      const updatedFlow = { ...flow, status: newStatus };
      setFlow(updatedFlow);
      await (supabase.from("flows") as any).update({ status: newStatus }).eq("id", flow.id);
      toast.success("Flow stopped — scheduled steps are paused and will resume when you go Live again.");
    }
  };


  // Confirm going live (optionally with backfill)
  const confirmGoLive = async (withBackfill: boolean) => {
    if (!flow || !pendingStatus) return;
    setBackfillLoading(true);
    try {
      const updatedFlow = { ...flow, status: pendingStatus };
      await (supabase.from("flows") as any).update({ status: pendingStatus }).eq("id", flow.id);
      setFlow(updatedFlow);

      if (withBackfill) {
        // Trigger the process-flows function to run immediately for backfill
        const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
        const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        await fetch(`https://${projectId}.supabase.co/functions/v1/process-flows`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${anonKey}`,
          },
          body: JSON.stringify({ backfill_flow_id: flow.id }),
        });
        toast.success("Flow is live — backfill enrollment started!");
      } else {
        toast.success("Flow is now live. New contacts will be enrolled going forward.");
      }
    } catch (e) {
      toast.error("Something went wrong.");
    } finally {
      setBackfillLoading(false);
      setShowBackfillDialog(false);
      setPendingStatus(null);
    }
  };

  const handleAddStep = async () => {
    if (!flowId || !flow) return;
    const newSortOrder = steps.length > 0 ? Math.max(...steps.map(s => s.sort_order)) + 1 : 0;
    const { data, error } = await (supabase.from("flow_steps") as any).insert({
      flow_id: flowId,
      sort_order: newSortOrder,
      name: "Untitled Step",
      action_type: "email",
      delay_days: 0,
      delay_time: "09:00:00",
      status: "live",
      is_batch: true,
    }).select().single();
    if (error) { toast.error("Failed to add step"); return; }
    const newStep = data as FlowStep;
    setSteps([...steps, newStep]);
    setExpandedStep(newStep.id);

    // Reactivate completed enrollments and schedule this new step for them
    const { data: completedEnrollments } = await (supabase.from("flow_enrollments") as any)
      .select("id")
      .eq("flow_id", flowId)
      .eq("status", "completed");

    if (completedEnrollments && completedEnrollments.length > 0) {
      // Reactivate enrollments
      await (supabase.from("flow_enrollments") as any)
        .update({ status: "active" })
        .eq("flow_id", flowId)
        .eq("status", "completed");

      // Schedule the new step for each reactivated enrollment
      const scheduledAt = new Date().toISOString();
      const stepRuns = completedEnrollments.map((e: any) => ({
        enrollment_id: e.id,
        step_id: newStep.id,
        scheduled_at: scheduledAt,
        status: "scheduled",
      }));
      await (supabase.from("flow_step_runs") as any).insert(stepRuns);

      toast.success(`${completedEnrollments.length} completed enrollment${completedEnrollments.length !== 1 ? "s" : ""} reactivated for the new step`);
    }
  };

  const handleDeleteStep = async (stepId: string) => {
    const { error } = await (supabase.from("flow_steps") as any).delete().eq("id", stepId);
    if (error) { toast.error("Failed to delete step"); return; }
    setSteps(steps.filter(s => s.id !== stepId));
  };

  const handleMoveStep = async (stepIndex: number, direction: "up" | "down") => {
    const swapIndex = direction === "up" ? stepIndex - 1 : stepIndex + 1;
    if (swapIndex < 0 || swapIndex >= steps.length) return;
    const newSteps = [...steps];
    [newSteps[stepIndex], newSteps[swapIndex]] = [newSteps[swapIndex], newSteps[stepIndex]];
    // Reassign sort_order based on new positions
    const updated = newSteps.map((s, i) => ({ ...s, sort_order: i }));
    setSteps(updated);
    // Persist both swapped steps
    await Promise.all([
      (supabase.from("flow_steps") as any).update({ sort_order: updated[stepIndex].sort_order }).eq("id", updated[stepIndex].id),
      (supabase.from("flow_steps") as any).update({ sort_order: updated[swapIndex].sort_order }).eq("id", updated[swapIndex].id),
    ]);
  };

  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const handleUpdateStep = useCallback((stepId: string, updates: Partial<FlowStep>) => {
    // Update local state immediately for responsive UI
    setSteps(prev => prev.map(s => s.id === stepId ? { ...s, ...updates } : s));

    // Debounce the database save
    if (debounceTimers.current[stepId]) {
      clearTimeout(debounceTimers.current[stepId]);
    }
    debounceTimers.current[stepId] = setTimeout(async () => {
      const { error } = await (supabase.from("flow_steps") as any).update(updates).eq("id", stepId);
      if (error) toast.error("Failed to save step");
      delete debounceTimers.current[stepId];
    }, 500);
  }, []);

  // Conditions helpers
  const triggerTagId: string = flow?.conditions?.trigger_tag_id || "";
  const triggerTagType: string = flow?.conditions?.trigger_tag_type || "tag"; // "tag" | "tag_group"
  const stopTagIds: string[] = flow?.conditions?.stop_tag_ids || [];
  const stopClientTypes: string[] = flow?.conditions?.stop_client_types || [];

  const setTriggerTagType = (type: string) => {
    if (!flow) return;
    setFlow({ ...flow, conditions: { ...(flow.conditions || {}), trigger_tag_type: type, trigger_tag_id: "" } });
  };


  const setTriggerTag = (tagId: string) => {
    if (!flow) return;
    setFlow({ ...flow, conditions: { ...(flow.conditions || {}), trigger_tag_id: tagId } });
  };

  const toggleStopTag = (tagId: string) => {
    if (!flow) return;
    const current: string[] = flow.conditions?.stop_tag_ids || [];
    const updated = current.includes(tagId) ? current.filter((id: string) => id !== tagId) : [...current, tagId];
    setFlow({ ...flow, conditions: { ...(flow.conditions || {}), stop_tag_ids: updated } });
  };

  const toggleStopClientType = (type: string) => {
    if (!flow) return;
    const current: string[] = flow.conditions?.stop_client_types || [];
    const updated = current.includes(type) ? current.filter((t: string) => t !== type) : [...current, type];
    setFlow({ ...flow, conditions: { ...(flow.conditions || {}), stop_client_types: updated } });
  };

  const getEmailMode = (stepId: string) => emailMode[stepId] || "template";

  const applyTemplate = (stepId: string, template: MessageTemplate) => {
    handleUpdateStep(stepId, { body: template.body });
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );
  if (!flow) return null;

  const triggerTagName = tags.find(t => t.id === triggerTagId)?.name;
  const totalEnrolled = flow?.contact_count || 0;
  const activeSteps = steps.filter(s => s.status === "live").length;
  const emailSteps = steps.filter(s => s.action_type === "email" || s.action_type === "auto_email").length;
  const todoSteps = steps.filter(s => s.action_type === "todo").length;
  const isLive = flow.status === "live";

  return (
    <>
      {/* ── Backfill Dialog ── */}
      <Dialog open={showBackfillDialog} onOpenChange={(open) => { if (!open && !backfillLoading) { setShowBackfillDialog(false); setPendingStatus(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Zap className="w-5 h-5 text-primary" />
              </div>
              <DialogTitle className="text-lg">Go Live — Backfill Existing Records?</DialogTitle>
            </div>
            <DialogDescription className="text-sm text-muted-foreground leading-relaxed">
              This flow will now run for new matching {flow.trigger_entity === "contact" ? "contacts" : "records"} automatically.
              {eligibleCount > 0 && (
                <span className="block mt-2 p-3 rounded-lg bg-primary/5 border border-primary/20 text-foreground">
                  <strong>{eligibleCount}</strong> existing {eligibleCount === 1 ? "record" : "records"} match this trigger.
                  Do you want to enroll them now?
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => confirmGoLive(false)}
              disabled={backfillLoading}
              className="flex-1"
            >
              {backfillLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : null}
              Go Live, Skip Backfill
            </Button>
            {eligibleCount > 0 && (
              <Button
                onClick={() => confirmGoLive(true)}
                disabled={backfillLoading}
                className="flex-1 gap-1.5"
              >
                {backfillLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Users className="w-3.5 h-3.5" />}
                Enroll {eligibleCount} Now
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminPageHeader
        title={flow.name || "Task Flow"}
        backTo="/admin/flows"
        backLabel="Task Flows"
        tabs={
          <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-1 shadow-sm backdrop-blur-sm">
            <button
              onClick={() => setActiveTab("flow")}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                activeTab === "flow"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Flow
            </button>
            <button
              onClick={() => setActiveTab("analytics")}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                activeTab === "analytics"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Eye className="w-3.5 h-3.5" />
              Analytics
            </button>
          </div>
        }
      >
        <div className="hidden sm:flex items-center gap-4">
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">Flow Status</p>
            <Switch
              checked={flow.status === "live"}
              onCheckedChange={handleStatusToggle}
            />
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">Email Throttle</p>
            <Switch
              checked={!!flow.conditions?.email_throttle_24h}
              onCheckedChange={async (checked) => {
                const updatedConditions = { ...flow.conditions, email_throttle_24h: checked };
                setFlow({ ...flow, conditions: updatedConditions });
                const { error } = await (supabase.from("flows") as any).update({ conditions: updatedConditions }).eq("id", flow.id);
                if (error) toast.error("Failed to save throttle setting");
              }}
            />
          </div>
        </div>
      </AdminPageHeader>

      <div className="w-full">
        {/* ══════ FLOW TAB ══════ */}
        {activeTab === "flow" && (
        <div className="space-y-6">

          {isLive && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-500/10 p-4">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-800">This flow is live and locked for editing</p>
                <p className="text-xs text-amber-700 mt-0.5">Set the flow back to Draft to make changes.</p>
              </div>
            </div>
          )}

          <div className={cn(isLive && "opacity-60 pointer-events-none select-none")}>
            {/* Two-column grid: Start Trigger + Stop Conditions */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Flow Identity / Start Trigger Card */}
              <div className="rounded-xl border bg-card p-5 space-y-4">
                <div className="space-y-1">
                  <input
                    value={flow.name}
                    onChange={(e) => setFlow({ ...flow, name: e.target.value })}
                    placeholder="Flow name…"
                    className="w-full text-lg font-semibold bg-transparent border-none outline-none focus:ring-0 placeholder:text-muted-foreground/40"
                  />
                  <input
                    value={flow.description || ""}
                    onChange={(e) => setFlow({ ...flow, description: e.target.value })}
                    placeholder="Add a description…"
                    className="w-full text-sm text-muted-foreground bg-transparent border-none outline-none focus:ring-0 placeholder:text-muted-foreground/30"
                  />
                </div>

                {/* Trigger Row */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Trigger</span>
                  <Select value={flow.trigger_entity} onValueChange={(v) => setFlow({ ...flow, trigger_entity: v })}>
                    <SelectTrigger className="h-8 w-auto text-sm border-dashed gap-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="contact">Contacts</SelectItem>
                      <SelectItem value="vendor">Vendors</SelectItem>
                      <SelectItem value="event">Events</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="payment">Payments</SelectItem>
                      <SelectItem value="form_submission">Forms</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-muted-foreground text-xs">when</span>
                  <Select value={flow.trigger_event} onValueChange={(v) => setFlow({ ...flow, trigger_event: v })}>
                    <SelectTrigger className="h-8 w-auto text-sm border-dashed gap-1.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="created">is created</SelectItem>
                      <SelectItem value="tag_added">has a tag added</SelectItem>
                      <SelectItem value="event_date">reaches event date</SelectItem>
                      <SelectItem value="type_changed">type is changed</SelectItem>
                      <SelectItem value="date_reached">date is reached</SelectItem>
                      <SelectItem value="call_missed">call is missed</SelectItem>
                      {flow.trigger_entity === "payment" && (
                        <>
                          <SelectItem value="payment_created">payment is created</SelectItem>
                          <SelectItem value="payment_paid">payment is marked paid</SelectItem>
                        </>
                      )}
                      {flow.trigger_entity === "form_submission" && (
                        <SelectItem value="form_submitted">form is submitted</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  {flow.trigger_event === "tag_added" && (
                    <>
                      <span className="text-muted-foreground text-xs">—</span>
                      <Select value={triggerTagType} onValueChange={setTriggerTagType}>
                        <SelectTrigger className="h-8 w-auto text-sm border-dashed gap-1.5">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="tag">Specific Tag</SelectItem>
                          <SelectItem value="tag_group">Tag Group</SelectItem>
                        </SelectContent>
                      </Select>
                      <span className="text-muted-foreground text-xs">→</span>
                      {triggerTagType === "tag_group" ? (
                        <Select value={triggerTagId} onValueChange={setTriggerTag}>
                          <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", triggerTagId ? "border-solid" : "border-dashed border-destructive/60")}>
                            <Layers className="w-3 h-3" />
                            <SelectValue placeholder="Select group…" />
                          </SelectTrigger>
                          <SelectContent>
                            {tagGroups.map(group => (
                              <SelectItem key={group.id} value={group.id}>
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 rounded-full" style={{ background: group.color }} />
                                  {group.name}
                                  <span className="text-[10px] text-muted-foreground ml-1">
                                    ({tags.filter(t => t.group_id === group.id).length} tags)
                                  </span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Select value={triggerTagId} onValueChange={setTriggerTag}>
                          <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", triggerTagId ? "border-solid" : "border-dashed border-destructive/60")}>
                            <Tag className="w-3 h-3" />
                            <SelectValue placeholder="Select tag…" />
                          </SelectTrigger>
                          <SelectContent>
                            {tags.map(tag => (
                              <SelectItem key={tag.id} value={tag.id}>
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 rounded-full" style={{ background: tag.color || "#6b7280" }} />
                                  {tag.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </>
                  )}
                  {flow.trigger_event === "form_submitted" && (
                    <>
                      <span className="text-muted-foreground text-xs">—</span>
                      <Select
                        value={flow.conditions?.trigger_form_id || ""}
                        onValueChange={(v) => setFlow({ ...flow, conditions: { ...flow.conditions, trigger_form_id: v || null } })}
                      >
                        <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", flow.conditions?.trigger_form_id ? "border-solid" : "border-dashed")}>
                          <SelectValue placeholder="Any form (or pick one)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">Any Form</SelectItem>
                          {orgForms.map(f => (
                            <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </>
                  )}
                  {flow.trigger_event === "date_reached" && (() => {
                    // System date fields per entity
                    const SYSTEM_DATE_FIELDS: Record<string, { value: string; label: string }[]> = {
                      contact: [{ value: "created_at", label: "Created Date" }],
                      vendor: [{ value: "created_at", label: "Created Date" }],
                      event: [
                        { value: "event_date", label: "Event Date" },
                        { value: "end_date", label: "End Date" },
                        { value: "created_at", label: "Created Date" },
                      ],
                      staff: [{ value: "created_at", label: "Created Date" }],
                      payment: [
                        { value: "due_date", label: "Due Date" },
                        { value: "created_at", label: "Created Date" },
                      ],
                      form_submission: [{ value: "created_at", label: "Submitted Date" }],
                    };
                    // Map trigger entity to custom field entity_type
                    const entityTypeMap: Record<string, string> = {
                      contact: "client", vendor: "vendor", event: "trip",
                      staff: "staff", payment: "payment", form_submission: "form_submission",
                    };
                    const systemFields = SYSTEM_DATE_FIELDS[flow.trigger_entity] || [];
                    const cfEntity = entityTypeMap[flow.trigger_entity] || flow.trigger_entity;
                    const entityCustomDateFields = customDateFields.filter(cf => cf.entity_type === cfEntity);

                    return (
                      <>
                        <span className="text-muted-foreground text-xs">—</span>
                        <Select
                          value={flow.conditions?.trigger_date_field || ""}
                          onValueChange={(v) => setFlow({ ...flow, conditions: { ...flow.conditions, trigger_date_field: v } })}
                        >
                          <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", flow.conditions?.trigger_date_field ? "border-solid" : "border-dashed border-destructive/60")}>
                            <CalendarIcon className="w-3 h-3" />
                            <SelectValue placeholder="Select date field…" />
                          </SelectTrigger>
                          <SelectContent>
                            {systemFields.map(sf => (
                              <SelectItem key={sf.value} value={sf.value}>{sf.label}</SelectItem>
                            ))}
                            {entityCustomDateFields.length > 0 && (
                              <>
                                <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Custom Fields</div>
                                {entityCustomDateFields.map(cf => (
                                  <SelectItem key={`custom:${cf.id}`} value={`custom:${cf.id}`}>{cf.field_name}</SelectItem>
                                ))}
                              </>
                            )}
                          </SelectContent>
                        </Select>
                        <span className="text-muted-foreground text-xs">offset</span>
                        <Input
                          type="number"
                          className="h-8 w-20 text-sm"
                          value={flow.conditions?.trigger_date_offset ?? 0}
                          onChange={(e) => setFlow({ ...flow, conditions: { ...flow.conditions, trigger_date_offset: parseInt(e.target.value) || 0 } })}
                        />
                        <span className="text-muted-foreground text-xs">days {(flow.conditions?.trigger_date_offset ?? 0) < 0 ? "before" : (flow.conditions?.trigger_date_offset ?? 0) > 0 ? "after" : "(on the day)"}</span>
                      </>
                    );
                  })()}
                </div>

              </div>

              {/* Stop Flow Conditions Card */}
              <div className="rounded-xl border bg-card p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-destructive/10 flex items-center justify-center">
                    <ZapOff className="w-3.5 h-3.5 text-destructive" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Stop Conditions</p>
                    <p className="text-xs text-muted-foreground">Exit when any condition is met</p>
                  </div>
                </div>

                {/* Stop by Tag */}
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Tag is added</p>
                  <div className="flex flex-wrap gap-1.5 min-h-[32px] p-2 rounded-lg border border-dashed bg-muted/30 items-center">
                    {stopTagIds.length === 0 && (
                      <span className="text-xs text-muted-foreground">No tags — click below to add</span>
                    )}
                    {stopTagIds.map(id => {
                      const tag = tags.find(t => t.id === id);
                      if (!tag) return null;
                      return (
                        <Badge key={id} variant="secondary" className="gap-1.5 pr-1 text-[11px]">
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                          {tag.name}
                          <button onClick={() => toggleStopTag(id)} className="hover:text-destructive transition-colors ml-0.5">
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                    {tags.filter(t => !stopTagIds.includes(t.id)).map(tag => (
                      <button
                        key={tag.id}
                        onClick={() => toggleStopTag(tag.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border border-border bg-background hover:border-destructive/60 hover:bg-destructive/5 transition-all"
                      >
                        <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                        {tag.name}
                        <Plus className="w-2.5 h-2.5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stop by Lead Status */}
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Lead status changes to</p>
                  <div className="flex flex-wrap gap-1">
                    {orgClientTypes.map(status => {
                      const isSelected = stopClientTypes.includes(status.value);
                      return (
                        <button
                          key={status.value}
                          onClick={() => toggleStopClientType(status.value)}
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-all",
                            isSelected
                              ? "border-destructive/60 bg-destructive/10 text-destructive font-medium"
                              : "border-border bg-background hover:border-destructive/60 hover:bg-destructive/5"
                          )}
                        >
                          {isSelected && <X className="w-2.5 h-2.5" />}
                          {status.label}
                          {!isSelected && <Plus className="w-2.5 h-2.5 text-muted-foreground" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <Button onClick={handleSaveFlow} disabled={saving} size="sm" className="w-full sm:w-auto mt-2">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Save Settings
            </Button>

            {/* Steps */}
            <div className="space-y-3 mt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">Steps</p>
                  <p className="text-xs text-muted-foreground">{steps.length} step{steps.length !== 1 ? "s" : ""} in this flow</p>
                </div>
                <Button onClick={handleAddStep} variant="outline" size="sm" className="gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Add Step
                </Button>
              </div>

              {steps.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed p-12 text-center space-y-3">
                  <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mx-auto">
                    <Plus className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <p className="text-sm text-muted-foreground">No steps yet. Add your first step to get started.</p>
                  <Button onClick={handleAddStep} variant="outline" size="sm" className="gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> Add Step
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {steps.map((step, index) => {
                    const ActionIcon = ACTION_ICONS[step.action_type as keyof typeof ACTION_ICONS] ?? CheckSquare;
                    const actionColor = ACTION_COLORS[step.action_type as keyof typeof ACTION_COLORS] ?? "bg-muted text-muted-foreground";
                    const isExpanded = expandedStep === step.id;
                    const mode = getEmailMode(step.id);

                    return (
                      <div key={step.id} className="relative flex gap-3">
                        {/* Timeline */}
                        <div className="flex flex-col items-center">
                          <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-4", actionColor)}>
                            <ActionIcon className="w-3.5 h-3.5" />
                          </div>
                          {index < steps.length - 1 && (
                            <div className="w-px flex-1 bg-border mt-1 min-h-[8px]" />
                          )}
                        </div>

                        {/* Card */}
                        <div className={cn("flex-1 rounded-xl border bg-card overflow-hidden transition-all", isExpanded ? "shadow-sm" : "")}>
                          {/* Collapsed header */}
                          <button
                            className="w-full flex items-center gap-3 p-4 text-left hover:bg-muted/30 transition-colors"
                            onClick={() => setExpandedStep(isExpanded ? null : step.id)}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm truncate">{step.name || "Untitled Step"}</span>
                                <Badge variant="outline" className="text-xs shrink-0">
                                  {ACTION_LABELS[step.action_type as keyof typeof ACTION_LABELS] ?? step.action_type}
                                </Badge>
                                {step.action_type === "todo" && !step.is_batch && (
                                  <Badge variant="secondary" className="text-xs shrink-0 gap-1 bg-orange-500/10 text-orange-600 border-orange-200">
                                    <Layers className="w-2.5 h-2.5" /> Exploded
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {step.schedule_type === "specific_date"
                                  ? step.scheduled_date
                                    ? `On ${new Date(step.scheduled_date).toLocaleDateString()} at ${new Date(step.scheduled_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                    : "Specific date (not set)"
                                  : step.delay_days === 0
                                    ? "Immediately"
                                    : `After ${step.delay_days} day${step.delay_days !== 1 ? "s" : ""} at ${step.delay_time?.slice(0, 5) || "09:00"}`}
                                {(() => {
                                  const idx = steps.findIndex((s: FlowStep) => s.id === step.id);
                                  const cumulative = steps.slice(0, idx + 1).reduce((sum: number, s: FlowStep) => sum + (s.schedule_type === "specific_date" ? 0 : s.delay_days), 0);
                                  return cumulative > 0 ? (
                                    <span className="ml-1.5 text-primary font-medium">(Day {cumulative})</span>
                                  ) : null;
                                })()}
                                {step.conditions?.filters?.length ? (
                                  <span className="inline-flex items-center gap-1 ml-2 text-primary">
                                    <GitBranch className="w-3 h-3 inline" />
                                    {step.conditions.filters.length} condition{step.conditions.filters.length !== 1 ? "s" : ""}
                                  </span>
                                ) : null}
                              </p>
                              {/* Step run counts */}
                              {(() => {
                                const sc = stepCounts[step.id];
                                if (!sc) return null;
                                const total = sc.completed + sc.scheduled + sc.failed + sc.skipped;
                                if (total === 0) return null;
                                return (
                                  <div className="flex items-center gap-2 mt-1">
                                    <Users className="w-3 h-3 text-muted-foreground" />
                                    {sc.completed > 0 && (
                                      <span className="text-xs text-emerald-600 font-medium">{sc.completed} completed</span>
                                    )}
                                    {sc.scheduled > 0 && (
                                      <span className="text-xs text-blue-600 font-medium">{sc.scheduled} scheduled</span>
                                    )}
                                    {sc.failed > 0 && (
                                      <span className="text-xs text-destructive font-medium">{sc.failed} failed</span>
                                    )}
                                    {sc.skipped > 0 && (
                                      <span className="text-xs text-muted-foreground font-medium">{sc.skipped} skipped</span>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex flex-col gap-0.5 mr-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                  disabled={index === 0}
                                  onClick={() => handleMoveStep(index, "up")}
                                  className="p-0.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed text-muted-foreground hover:text-foreground transition-colors"
                                  title="Move step up"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  disabled={index === steps.length - 1}
                                  onClick={() => handleMoveStep(index, "down")}
                                  className="p-0.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed text-muted-foreground hover:text-foreground transition-colors"
                                  title="Move step down"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                              <span className={cn("text-xs font-medium", step.status === "live" ? "text-emerald-600" : "text-muted-foreground")}>
                                {step.status === "live" ? "Live" : "Draft"}
                              </span>
                              <Switch
                                checked={step.status === "live"}
                                onCheckedChange={async (checked) => {
                                  const newStatus = checked ? "live" : "draft";
                                  handleUpdateStep(step.id, { status: newStatus });
                                  // When toggling a step to live, backfill runs for enrollments that missed it
                                  if (checked && flow?.id && flow.status === "live") {
                                    try {
                                      await supabase.functions.invoke("process-flows", {
                                        body: { backfill_step_id: step.id, flow_id: flow.id },
                                      });
                                    } catch (e) {
                                      console.error("Backfill failed:", e);
                                    }
                                  }
                                }}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                                onClick={(e) => { e.stopPropagation(); handleDeleteStep(step.id); }}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                              <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", isExpanded && "rotate-180")} />
                            </div>
                          </button>

                          {/* Expanded content */}
                          {isExpanded && (
                            <div className="px-4 pb-4 pt-0 space-y-4 border-t border-border bg-muted/10">
                              {/* Basic fields */}
                              <div className="grid grid-cols-2 gap-3 pt-3">
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Step Name</label>
                                  <Input
                                    value={step.name}
                                    onChange={(e) => handleUpdateStep(step.id, { name: e.target.value })}
                                    placeholder="Step name"
                                    className="h-9 text-sm"
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Action Type</label>
                                  <Select value={step.action_type} onValueChange={(v) => handleUpdateStep(step.id, { action_type: v })}>
                                    <SelectTrigger className="h-9 text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {Object.entries(ACTION_LABELS)
                                        .filter(([value]) => value !== "auto_email" || hasConnectedInbox)
                                        .map(([value, label]) => (
                                          <SelectItem key={value} value={value}>{label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>

                              {/* Schedule Type Toggle */}
                              <div className="space-y-3">
                                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">When to Run</label>
                                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border w-fit">
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStep(step.id, { schedule_type: "delay" })}
                                    className={cn(
                                      "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                                      (step.schedule_type || "delay") === "delay"
                                        ? "bg-background shadow-sm text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                    )}
                                  >
                                    <Clock className="w-3 h-3" /> Delay
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStep(step.id, { schedule_type: "specific_date" })}
                                    className={cn(
                                      "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                                      step.schedule_type === "specific_date"
                                        ? "bg-background shadow-sm text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                    )}
                                  >
                                    <CalendarIcon className="w-3 h-3" /> Specific Date & Time
                                  </button>
                                </div>

                                {(step.schedule_type || "delay") === "delay" ? (
                                  <div className="space-y-1.5">
                                    <div className="flex items-end gap-3">
                                      <div className="space-y-1.5">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Delay (days from previous step)</label>
                                        <Input
                                          type="number"
                                          min={0}
                                          value={step.delay_days}
                                          onChange={(e) => handleUpdateStep(step.id, { delay_days: parseInt(e.target.value) || 0 })}
                                          className="h-9 w-24 text-sm"
                                          placeholder="0 = instant"
                                        />
                                      </div>
                                      {step.delay_days > 0 && (
                                        <div className="space-y-1.5">
                                          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Send At</label>
                                          <Input
                                            type="time"
                                            value={step.delay_time}
                                            onChange={(e) => handleUpdateStep(step.id, { delay_time: e.target.value })}
                                            className="h-9 w-32 text-sm"
                                          />
                                        </div>
                                      )}
                                    </div>
                                    {step.delay_days === 0 && (
                                      <p className="text-[10px] text-primary font-medium">⚡ Runs immediately</p>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Run on Date & Time</label>
                                    <Input
                                      type="datetime-local"
                                      value={step.scheduled_date ? new Date(step.scheduled_date).toISOString().slice(0, 16) : ""}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        handleUpdateStep(step.id, { scheduled_date: val ? new Date(val).toISOString() : null });
                                      }}
                                      className="h-9 w-64 text-sm"
                                    />
                                    {step.scheduled_date && new Date(step.scheduled_date) < new Date() && (
                                      <p className="text-[10px] text-destructive font-medium">⚠ This date is in the past — step will run immediately</p>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* ── Step Conditions/Filters ── */}
                              <StepFilterEditor
                                conditions={step.conditions as StepConditions | null}
                                onChange={(c) => handleUpdateStep(step.id, { conditions: c })}
                                tags={tags}
                                contactTypes={orgClientTypes}
                                forms={orgForms}
                              />

                              {/* ── EMAIL / AUTO_EMAIL step ── */}
                              {(step.action_type === "email" || step.action_type === "auto_email") && (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subject</label>
                                    <Input
                                      value={step.subject || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { subject: e.target.value })}
                                      placeholder="Subject line…"
                                      className="h-9 text-sm"
                                    />
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Message Body</label>
                                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border">
                                      <button
                                        type="button"
                                        onClick={() => setEmailMode(prev => ({ ...prev, [step.id]: "template" }))}
                                        className={cn(
                                          "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                                          mode === "template"
                                            ? "bg-background shadow-sm text-foreground"
                                            : "text-muted-foreground hover:text-foreground"
                                        )}
                                      >
                                        <LayoutTemplate className="w-3 h-3" /> Template
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEmailMode(prev => ({ ...prev, [step.id]: "custom" }))}
                                        className={cn(
                                          "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all",
                                          mode === "custom"
                                            ? "bg-background shadow-sm text-foreground"
                                            : "text-muted-foreground hover:text-foreground"
                                        )}
                                      >
                                        <PenLine className="w-3 h-3" /> Custom
                                      </button>
                                    </div>
                                  </div>

                                  {mode === "template" ? (
                                    <div className="space-y-2">
                                      {templates.length === 0 ? (
                                        <p className="text-xs text-muted-foreground italic p-3 border border-dashed rounded-lg text-center">
                                          No email templates found. Go to Settings → Email Templates to create one.
                                        </p>
                                      ) : (
                                        <div className="space-y-2">
                                          <Select
                                            onValueChange={(templateId) => {
                                              const t = templates.find(t => t.id === templateId);
                                              if (t) applyTemplate(step.id, t);
                                            }}
                                          >
                                            <SelectTrigger className="h-9 text-sm">
                                              <SelectValue placeholder="Choose a template…" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {templates.map(t => (
                                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          {step.body && (
                                            <div
                                              className="rounded-lg border bg-background p-3 text-sm text-muted-foreground prose prose-sm max-w-none line-clamp-4"
                                              dangerouslySetInnerHTML={{ __html: step.body }}
                                            />
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <RichTextEditor
                                      content={step.body || ""}
                                      onChange={(html) => handleUpdateStep(step.id, { body: html })}
                                      placeholder="Write your email body… Use {{first_name}}, {{last_name}}, etc."
                                      tokens={EMAIL_TOKENS}
                                      onInsertToken={(token) => {
                                        const current = step.body || "";
                                        handleUpdateStep(step.id, { body: current + token });
                                      }}
                                      compact
                                    />
                                  )}
                                {step.action_type === "auto_email" && (
                                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-200">
                                    <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-amber-700">
                                      This email will be <strong>automatically sent</strong> through your connected inbox when the scheduled date is reached. No manual action required.
                                    </p>
                                  </div>
                                )}
                                {step.action_type === "email" && (
                                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-blue-500/10 border border-blue-200">
                                    <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-blue-700">
                                      A task will be created for you to manually send this email when the scheduled date is reached.
                                    </p>
                                  </div>
                                )}
                                </div>
                              )}

                              {/* ── SMS / AUTO_SMS step ── */}
                              {(step.action_type === "sms" || step.action_type === "auto_sms") && (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subject</label>
                                    <Input
                                      value={step.subject || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { subject: e.target.value })}
                                      placeholder="Subject line…"
                                      className="h-9 text-sm"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Message</label>
                                    <Textarea
                                      value={step.body || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                                      placeholder="Message body… Use {{first_name}}, {{last_name}}, {{email}}, etc."
                                      rows={4}
                                      className="text-sm resize-none"
                                    />
                                  </div>
                                  {step.action_type === "auto_sms" && (
                                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-fuchsia-500/10 border border-fuchsia-200">
                                      <Zap className="w-3.5 h-3.5 text-fuchsia-600 shrink-0 mt-0.5" />
                                      <p className="text-xs text-fuchsia-700">
                                        This SMS will be <strong>automatically sent</strong> via your connected Twilio number when the scheduled date is reached.
                                      </p>
                                    </div>
                                  )}
                                  {step.action_type === "sms" && (
                                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-purple-500/10 border border-purple-200">
                                      <MessageSquare className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                                      <p className="text-xs text-purple-700">
                                        A task will be created for you to manually send this SMS when the scheduled date is reached.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* ── PHONE step ── */}
                              {step.action_type === "phone" && (
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Call Script / Notes</label>
                                  <Textarea
                                    value={step.body || ""}
                                    onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                                    placeholder="What to say or notes for the call…"
                                    rows={3}
                                    className="text-sm resize-none"
                                  />
                                </div>
                              )}

                              {/* ── TO DO step ── */}
                              {step.action_type === "todo" && (
                                <div className="space-y-4">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Task Title</label>
                                    <Input
                                      value={step.subject || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { subject: e.target.value })}
                                      placeholder="e.g. Follow up with {{first_name}}…"
                                      className="h-9 text-sm"
                                    />
                                    <p className="text-xs text-muted-foreground">Supports tokens: <code className="bg-muted px-1 py-0.5 rounded text-[10px]">{"{{first_name}}"}</code>, <code className="bg-muted px-1 py-0.5 rounded text-[10px]">{"{{last_name}}"}</code>, <code className="bg-muted px-1 py-0.5 rounded text-[10px]">{"{{full_name}}"}</code></p>
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Priority</label>
                                    <Select
                                      value={flow.conditions?.[`step_${step.id}_priority`] || "medium"}
                                      onValueChange={(v) => setFlow({ ...flow, conditions: { ...flow.conditions, [`step_${step.id}_priority`]: v } })}
                                    >
                                      <SelectTrigger className="h-9 text-sm w-40">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {TODO_PRIORITIES.map(p => (
                                          <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Description / Instructions</label>
                                    <Textarea
                                      value={step.body || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                                      placeholder="Detailed instructions for this task…"
                                      rows={3}
                                      className="text-sm resize-none"
                                    />
                                  </div>

                                  <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/30">
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <Switch
                                        id={`batch-${step.id}`}
                                        checked={!step.is_batch}
                                        onCheckedChange={(checked) => handleUpdateStep(step.id, { is_batch: !checked })}
                                      />
                                    </div>
                                    <div className="flex-1">
                                      <label htmlFor={`batch-${step.id}`} className="text-sm font-medium cursor-pointer flex items-center gap-1.5">
                                        <Layers className="w-3.5 h-3.5 text-orange-500" />
                                        Explode Batch
                                      </label>
                                      <p className="text-xs text-muted-foreground mt-0.5">
                                        {step.is_batch
                                          ? "Currently running as a single batch step. Enable to create one individual To Do per enrolled contact."
                                          : "Each enrolled contact gets their own individual To Do task with their name in the title."}
                                      </p>
                                    </div>
                                  </div>

                                  {!step.is_batch && (
                                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-500/10 border border-orange-200">
                                      <AlertCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                      <p className="text-xs text-orange-700">
                                        One To Do will be created <strong>per contact</strong> enrolled in this flow. High-volume flows may generate many tasks.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* ── WEBHOOK step ── */}
                              {step.action_type === "webhook" && (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Webhook URL</label>
                                    <Input
                                      value={step.subject || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { subject: e.target.value })}
                                      placeholder="https://your-service.com/webhook"
                                      className="h-9 text-sm font-mono"
                                    />
                                    <p className="text-xs text-muted-foreground">
                                      Contact data will be POST'd as JSON to this URL when the step runs.
                                    </p>
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Custom Headers (optional, JSON)</label>
                                    <Textarea
                                      value={step.body || ""}
                                      onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                                      placeholder='{"Authorization": "Bearer xxx"}'
                                      rows={2}
                                      className="text-sm resize-none font-mono"
                                    />
                                  </div>
                                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-200">
                                    <Webhook className="w-3.5 h-3.5 text-cyan-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-cyan-700">
                                      Payload includes: <code className="bg-cyan-100 px-1 py-0.5 rounded text-[10px]">contact</code>, <code className="bg-cyan-100 px-1 py-0.5 rounded text-[10px]">flow</code>, <code className="bg-cyan-100 px-1 py-0.5 rounded text-[10px]">step</code>, <code className="bg-cyan-100 px-1 py-0.5 rounded text-[10px]">enrollment</code> data.
                                    </p>
                                  </div>
                                </div>
                              )}

                              {/* ── UPDATE CONTACT step ── */}
                              {step.action_type === "update_contact" && (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Field to Update</label>
                                    <Select
                                      value={step.subject || "client_type"}
                                      onValueChange={(v) => handleUpdateStep(step.id, { subject: v })}
                                    >
                                      <SelectTrigger className="h-9 text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="client_type">Lead Status</SelectItem>
                                        <SelectItem value="source">Source</SelectItem>
                                        <SelectItem value="location">Location</SelectItem>
                                        <SelectItem value="company_name">Company Name</SelectItem>
                                        <SelectItem value="notes">Notes (append)</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                      {step.subject === "client_type" ? "New Status" : step.subject === "notes" ? "Text to Append" : "New Value"}
                                    </label>
                                    {step.subject === "client_type" ? (
                                      <Select
                                        value={step.body || ""}
                                        onValueChange={(v) => handleUpdateStep(step.id, { body: v })}
                                      >
                                        <SelectTrigger className="h-9 text-sm">
                                          <SelectValue placeholder="Select status…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {orgClientTypes.map(s => (
                                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <Input
                                        value={step.body || ""}
                                        onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                                        placeholder={step.subject === "notes" ? "Note text to append…" : "New value…"}
                                        className="h-9 text-sm"
                                      />
                                    )}
                                  </div>
                                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-indigo-500/10 border border-indigo-200">
                                    <UserCog className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-indigo-700">
                                      {step.subject === "notes"
                                        ? "The text will be appended to the contact's existing notes."
                                        : "This will directly update the contact's record when the step runs."}
                                    </p>
                                  </div>
                                </div>
                              )}

                              {/* ── ADD TAG step ── */}
                              {step.action_type === "add_tag" && (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Tag to Add</label>
                                    <Select
                                      value={step.subject || ""}
                                      onValueChange={(v) => handleUpdateStep(step.id, { subject: v })}
                                    >
                                      <SelectTrigger className="h-9 text-sm">
                                        <SelectValue placeholder="Select a tag…" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {tags.map(tag => (
                                          <SelectItem key={tag.id} value={tag.id}>
                                            <div className="flex items-center gap-2">
                                              <div className="w-2 h-2 rounded-full" style={{ background: tag.color }} />
                                              {tag.name}
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    {step.subject && (
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <span className="text-xs text-muted-foreground">Selected:</span>
                                        {(() => {
                                          const tag = tags.find(t => t.id === step.subject);
                                          if (!tag) return <span className="text-xs text-destructive">Tag not found</span>;
                                          return (
                                            <Badge variant="secondary" className="text-xs gap-1.5">
                                              <div className="w-2 h-2 rounded-full" style={{ background: tag.color }} />
                                              {tag.name}
                                            </Badge>
                                          );
                                        })()}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-teal-500/10 border border-teal-200">
                                    <TagIcon className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-teal-700">
                                      The selected tag will be automatically added to the contact when this step runs. If already tagged, it will be skipped.
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* ══════ ANALYTICS TAB ══════ */}
        {activeTab === "analytics" && (
        <div className="space-y-6">
            <FlowAnalyticsPanel
              flowId={flow.id}
              steps={steps}
              onStatClick={(filter, contactIds) => {
                if (contactIds.length > 0) {
                  setDrilldown({ open: true, title: filter, contactIds });
                }
              }}
              triggerTagName={flow.trigger_event === "tag_added" ? triggerTagName : undefined}
              stopTags={stopTagIds.length > 0 ? stopTagIds.map(id => tags.find(t => t.id === id)).filter(Boolean) as { id: string; name: string; color: string }[] : undefined}
              hasExplodedSteps={steps.some(s => s.action_type === "todo" && !s.is_batch)}
              explodedStepCount={steps.filter(s => s.action_type === "todo" && !s.is_batch).length}
            />
        </div>
        )}
      </div>

      <FlowContactsDrilldown
        open={drilldown.open}
        onOpenChange={(open) => setDrilldown(prev => ({ ...prev, open }))}
        title={drilldown.title}
        contactIds={drilldown.contactIds}
      />
    </>
  );
};

export default AdminFlowDetail;
