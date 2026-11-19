import { useEffect, useState, useRef, useCallback, useMemo } from "react";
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
  Clock, CalendarIcon, Send, Eye, MousePointerClick, AlertTriangle, MailX, UserX, AlignHorizontalSpaceAround,
  Sparkles, Pencil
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
import AiFlowBuilderDialog from "@/components/admin/AiFlowBuilderDialog";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  type OnConnect,
  type Node,
  type Edge,
  addEdge,
  BackgroundVariant,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import TriggerNode from "@/components/admin/flow-canvas/TriggerNode";
import TriggerNodeV2 from "@/components/admin/flow-canvas/TriggerNodeV2";
import ActionNode from "@/components/admin/flow-canvas/ActionNode";
import RouterNode from "@/components/admin/flow-canvas/RouterNode";
import ModuleFolderNode from "@/components/admin/flow-canvas/ModuleFolderNode";
import CustomFilterEdge from "@/components/admin/flow-canvas/CustomFilterEdge";
import TriggerSidebar from "@/components/admin/flow-canvas/TriggerSidebar";

import ConfigPanel from "@/components/admin/flow-canvas/ConfigPanel";
import TriggerConfigPanel from "@/components/admin/flow-canvas/TriggerConfigPanel";
import FolderConfigPanel from "@/components/admin/flow-canvas/FolderConfigPanel";
import { type FolderAction } from "@/components/admin/flow-canvas/FolderExpandedDialog";
import FolderCanvasView from "@/components/admin/flow-canvas/FolderCanvasView";
import { flowToReactFlow } from "@/components/admin/flow-canvas/flowToReactFlow";
import { materializeFlowToSteps } from "@/components/admin/flow-canvas/materializeFlow";
import type { TriggerBehavior } from "@/lib/flow-triggers-v2";

/** Aggregate step counts across all steps into a single stats object for folder display */
function aggregateFlowStats(stepCounts: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }>) {
  const result = { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
  for (const counts of Object.values(stepCounts)) {
    result.completed += counts.completed;
    result.scheduled += counts.scheduled;
    result.failed += counts.failed;
    result.skipped += counts.skipped;
  }
  return result;
}

/** Aggregate stats only for the steps that belong to a specific folder. */
function aggregateFolderStats(
  stepCounts: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }>,
  folderStepIds: string[] | undefined,
) {
  const result = { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
  if (!folderStepIds) return result;
  for (const id of folderStepIds) {
    const c = stepCounts[id];
    if (!c) continue;
    result.completed += c.completed;
    result.scheduled += c.scheduled;
    result.failed += c.failed;
    result.skipped += c.skipped;
  }
  return result;
}

/** Extract tag IDs from canvas trigger nodes, separated by behavior */
function extractTriggerTagIds(canvasTriggers: Record<string, { tagId?: string; tagIds?: string[]; triggerValue?: string; behavior?: string }>) {
  const startTagIds = new Set<string>();
  const stopTagIds = new Set<string>();
  const pullTagIds = new Set<string>();
  for (const t of Object.values(canvasTriggers)) {
    const ids = t.tagIds?.length ? t.tagIds : (t.tagId ? [t.tagId] : []);
    if (t.behavior === "stop") {
      ids.forEach(id => stopTagIds.add(id));
    } else if (t.behavior === "pull") {
      ids.forEach(id => pullTagIds.add(id));
    } else {
      ids.forEach(id => startTagIds.add(id));
    }
  }
  const startArray = [...startTagIds];
  return {
    trigger_tag_ids: startArray,
    trigger_tag_id: startArray[0] || "",
    stop_trigger_tag_ids: [...stopTagIds],
    pull_trigger_tag_ids: [...pullTagIds],
  };
}

function getConnectedStartTriggerConfig(conditions: any): { tagIds: string[]; tagGroupId: string | null } {
  const canvasTriggers = conditions?.canvas_triggers || {};
  const customEdges = Array.isArray(conditions?.custom_edges) ? conditions.custom_edges : [];
  const triggerEntries = Object.entries(canvasTriggers) as [string, { tagId?: string; tagIds?: string[]; behavior?: string }][];

  if (triggerEntries.length > 0) {
    const connectedSourceIds = new Set(
      customEdges
        .map((edge: any) => edge?.source)
        .filter(Boolean)
    );
    const connectedStartTagIds = new Set<string>();

    for (const [nodeId, trigger] of triggerEntries) {
      if ((trigger?.behavior || "start") !== "start") continue;
      if (!connectedSourceIds.has(nodeId)) continue;
      const ids = trigger?.tagIds?.length ? trigger.tagIds : (trigger?.tagId ? [trigger.tagId] : []);
      ids.filter(Boolean).forEach((id) => connectedStartTagIds.add(id));
    }

    return { tagIds: [...connectedStartTagIds], tagGroupId: null };
  }

  const legacyTagId = conditions?.trigger_tag_id || null;
  if (!legacyTagId) return { tagIds: [], tagGroupId: null };

  if ((conditions?.trigger_tag_type || "tag") === "tag_group") {
    return { tagIds: [], tagGroupId: legacyTagId };
  }

  const legacyTagIds = conditions?.trigger_tag_ids?.length
    ? conditions.trigger_tag_ids
    : [legacyTagId];

  return { tagIds: legacyTagIds.filter(Boolean), tagGroupId: null };
}

/**
 * Returns the set of distinct trigger events declared by CONNECTED Start
 * triggers on the canvas. Falls back to the flow row's trigger_event when no
 * canvas triggers are present (legacy flows).
 *
 * Backfill must enroll only contacts matching what the Start trigger actually
 * listens for — not whatever stale value sits on the flows row.
 */
function getConnectedStartTriggerEvents(flow: { trigger_event?: string; conditions?: any }): string[] {
  const conditions = flow?.conditions || {};
  const canvasTriggers = conditions.canvas_triggers || {};
  const customEdges = Array.isArray(conditions.custom_edges) ? conditions.custom_edges : [];
  const entries = Object.entries(canvasTriggers) as [string, { triggerValue?: string; behavior?: string }][];

  if (entries.length === 0) {
    return flow?.trigger_event ? [flow.trigger_event] : [];
  }

  const connectedSourceIds = new Set(customEdges.map((e: any) => e?.source).filter(Boolean));
  const events = new Set<string>();
  for (const [nodeId, t] of entries) {
    if ((t?.behavior || "start") !== "start") continue;
    if (!connectedSourceIds.has(nodeId)) continue;
    if (t?.triggerValue) events.add(t.triggerValue);
  }
  return [...events];
}

async function fetchAllRows<T>(fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error?: { message?: string } | null }>, pageSize = 1000): Promise<T[]> {
  const rows: T[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message || "Failed to fetch rows");
    const page = data || [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}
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
  sms: "Message Task",
  auto_sms: "Automated Message",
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
  const [orgEventTypes, setOrgEventTypes] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!orgId) return;
    supabase.from("event_types").select("id, name").eq("org_id", orgId).order("sort_order").then(({ data }) => setOrgEventTypes(data || []));
  }, [orgId]);
  const [orgForms, setOrgForms] = useState<{ id: string; name: string; form_type?: string }[]>([]);
  const [bookingPages, setBookingPages] = useState<{ id: string; title: string }[]>([]);
  const [orgClientTypes, setOrgClientTypes] = useState<{ value: string; label: string }[]>([]);
  const [customDateFields, setCustomDateFields] = useState<{ id: string; field_name: string; entity_type: string }[]>([]);
  const [pipelineStages, setPipelineStages] = useState<{ id: string; name: string; color: string; client_type_key: string }[]>([]);
  const [staffMembers, setStaffMembers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const [emailMode, setEmailMode] = useState<Record<string, "template" | "custom">>({});
  const [stepCounts, setStepCounts] = useState<Record<string, { completed: number; scheduled: number; failed: number; skipped: number }>>({});
  const [stepLastErrors, setStepLastErrors] = useState<Record<string, string | null>>({});
  
  
  const [activeTab, setActiveTab] = useState<"flow" | "analytics">("flow");

  // Backfill dialog state
  const [showBackfillDialog, setShowBackfillDialog] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [eligibleCount, setEligibleCount] = useState<number>(0);
  const [drilldown, setDrilldown] = useState<{ open: boolean; title: string; contactIds: string[] }>({ open: false, title: "", contactIds: [] });

  // Edit title/description dialog state
  const [showEditMetaDialog, setShowEditMetaDialog] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [showAiBuilder, setShowAiBuilder] = useState(false);
  const { hasConnectedInbox } = useConnectedInbox();

  const fetchData = async () => {
    if (!flowId || !orgId) return;
    const [{ data: flowData }, { data: stepsData }, { data: tagsData }, { data: templatesData }, { data: runCounts }, { data: formsData }, { data: tagGroupsData }, { data: dateFieldsData }, { data: clientTypesData }, { data: stagesData }, { data: staffData }, { data: bookingPagesData }] = await Promise.all([
      (supabase.from("flows") as any).select("*").eq("id", flowId).single(),
      (supabase.from("flow_steps") as any).select("*").eq("flow_id", flowId).order("sort_order"),
      (supabase.from("tags") as any).select("id, name, color, group_id").eq("org_id", orgId).order("name"),
      (supabase.from("message_templates") as any).select("id, name, body").eq("org_id", orgId).order("name"),
      Promise.resolve({ data: null }), // placeholder for runCounts — computed below per-step
      (supabase.from("forms") as any).select("id, name, form_type").eq("org_id", orgId).eq("is_active", true).order("name"),
      (supabase.from("tag_groups") as any).select("id, name, color").eq("org_id", orgId).order("name"),
      (supabase.from("custom_fields") as any).select("id, field_name, entity_type").eq("org_id", orgId).in("field_type", ["date", "datetime"]).order("field_name"),
      (supabase.from("client_types") as any).select("key, label").eq("org_id", orgId).order("sort_order"),
      (supabase.from("pipeline_stages") as any).select("id, name, color, client_type_key").eq("org_id", orgId).order("sort_order"),
      (supabase.from("user_roles") as any).select("user_id, profiles!inner(full_name)").eq("org_id", orgId).in("role", ["admin", "staff"]),
      (supabase.from("booking_pages") as any).select("id, title").eq("org_id", orgId).order("title"),
    ]);
    if (bookingPagesData) setBookingPages(bookingPagesData as { id: string; title: string }[]);
    if (flowData) {
      setFlow(flowData as Flow);
      const conds = (flowData as any).conditions || {};
      // Restore persisted edge filters, node positions, and custom edges
      if (conds.edge_filters) setEdgeFilters(conds.edge_filters);
      if (conds.node_positions) savedPositionsRef.current = conds.node_positions;
      if (conds.custom_edges) savedCustomEdgesRef.current = conds.custom_edges;
    }
    if (stepsData) setSteps(stepsData as FlowStep[]);
    if (tagsData) setTags((tagsData as TagRow[]) || []);
    if (tagGroupsData) setTagGroups((tagGroupsData as TagGroupRow[]) || []);
    if (templatesData) setTemplates((templatesData as MessageTemplate[]) || []);
    if (formsData) setOrgForms(formsData as { id: string; name: string; form_type?: string }[]);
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
    // Build step counts using per-step count queries to avoid 1000-row limit
    const counts: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }> = {};
    const lastErrors: Record<string, string | null> = {};
    if (stepsData && stepsData.length > 0) {
      for (const step of stepsData as any[]) {
        counts[step.id] = { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
      }
      // Single grouped aggregate instead of steps x 4 exact COUNT queries (caused DB timeouts)
      const { data: countRows } = await (supabase.rpc as any)("get_flow_step_run_counts", { _flow_id: flowId });
      for (const row of (countRows as any[]) || []) {
        const bucket = counts[row.step_id];
        if (bucket && row.status in bucket) bucket[row.status as keyof typeof bucket] = Number(row.cnt) || 0;
      }
      // Fetch last error message for steps that have failures
      const failedStepIds = Object.keys(counts).filter(sid => counts[sid].failed > 0);
      await Promise.all(failedStepIds.map(async (sid) => {
        const { data: errRow } = await (supabase.from("flow_step_runs") as any)
          .select("error_message")
          .eq("step_id", sid)
          .eq("status", "failed")
          .order("completed_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        lastErrors[sid] = errRow?.error_message || null;
      }));
    }
    setStepCounts(counts);
    setStepLastErrors(lastErrors);


    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [flowId, orgId]);

  const handleSaveFlow = async () => {
    if (!flow) return;
    setSaving(true);
    // Capture current node positions
    const nodePositions: Record<string, { x: number; y: number }> = {};
    nodes.forEach(n => { nodePositions[n.id] = n.position; });
    // Capture user-created edges (not generated by flowToReactFlow)
    const { edges: generatedEdges } = flowToReactFlow(flow, steps, stepCounts, edgeFilters, handleEdgeFilterClick);
    const generatedEdgeIds = new Set(generatedEdges.map(e => e.id));
    const customEdges = edges
      .filter(e => !generatedEdgeIds.has(e.id))
      .map(e => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle }));
    const { error } = await (supabase.from("flows") as any).update({
      name: flow.name,
      description: flow.description,
      status: flow.status,
      trigger_entity: flow.trigger_entity,
      trigger_event: flow.trigger_event,
      trigger_type: flow.trigger_type || `${flow.trigger_entity}_${flow.trigger_event}`,
      conditions: { ...(flow.conditions || {}), edge_filters: edgeFilters, node_positions: nodePositions, custom_edges: customEdges, canvas_triggers: canvasTriggers, canvas_folders: canvasFolders, folder_actions: folderActions, trigger_counter: triggerIdCounter.current, folder_counter: folderIdCounter.current, ...extractTriggerTagIds(canvasTriggers) },
    }).eq("id", flow.id);
    if (error) { console.error("Flow save error:", error); toast.error("Failed to save: " + (error.message || error.code)); setSaving(false); return; }
    savedPositionsRef.current = nodePositions;
    toast.success("Flow saved");
    setSaving(false);
  };

  // Estimate eligible count for backfill dialog — returns the count
  const estimateEligible = async (currentFlow: Flow): Promise<number> => {
    // First, get contacts already enrolled in this flow
    const existingEnrollments = await fetchAllRows<any>((from, to) =>
      (supabase.from("flow_enrollments") as any)
        .select("entity_id")
        .eq("flow_id", currentFlow.id)
        .range(from, to)
    );
    const enrolledIds = new Set((existingEnrollments || []).map((e: any) => e.entity_id));

    let count = 0;
    // Use the actually connected Start trigger events on the canvas — not the
    // (potentially stale) flow.trigger_event column. Backfill must mirror what
    // the live engine will enroll on.
    const connectedEvents = getConnectedStartTriggerEvents(currentFlow);
    const hasEvent = (e: string) => connectedEvents.includes(e);

    if (currentFlow.trigger_entity === "contact") {
      if (hasEvent("created") || hasEvent("type_changed")) {
        const clients = await fetchAllRows<any>((from, to) =>
          (supabase.from("clients") as any)
            .select("id")
            .eq("org_id", currentFlow.org_id)
            .range(from, to)
        );
        count = (clients || []).filter((c: any) => !enrolledIds.has(c.id)).length;
      } else if (hasEvent("tag_added")) {
        const { tagIds, tagGroupId } = getConnectedStartTriggerConfig(currentFlow.conditions || {});
        if (tagIds.length > 0 || tagGroupId) {
          let tagIdsToMatch: string[] = [];
          if (tagGroupId) {
            const groupTags = await fetchAllRows<any>((from, to) =>
              (supabase.from("tags") as any)
                .select("id")
                .eq("group_id", tagGroupId)
                .range(from, to)
            );
            tagIdsToMatch = (groupTags || []).map((t: any) => t.id);
          } else {
            tagIdsToMatch = tagIds;
          }

          if (tagIdsToMatch.length > 0) {
            const contactTags = await fetchAllRows<any>((from, to) =>
              (supabase.from("contact_tags") as any)
                .select("client_id, clients!inner(org_id)")
                .eq("clients.org_id", currentFlow.org_id)
                .in("tag_id", tagIdsToMatch)
                .range(from, to)
            );
            const uniqueClients = new Set((contactTags || []).map((ct: any) => ct.client_id));
            count = [...uniqueClients].filter(id => !enrolledIds.has(id)).length;
          }
        }
      }
    } else if (currentFlow.trigger_entity === "payment") {
      const data = await fetchAllRows<any>((from, to) => {
        let query = (supabase.from("payments") as any)
          .select("client_id, clients!inner(org_id)")
          .eq("clients.org_id", currentFlow.org_id)
          .range(from, to);
        if (hasEvent("payment_paid")) {
          query = query.eq("status", "paid");
        }
        return query;
      });
      const uniqueClients = new Set((data || []).map((p: any) => p.client_id));
      count = [...uniqueClients].filter(id => !enrolledIds.has(id)).length;
    } else if (currentFlow.trigger_entity === "form_submission") {
      const formId = currentFlow.conditions?.trigger_form_id;
      const data = await fetchAllRows<any>((from, to) => {
        let query = (supabase.from("form_submissions") as any)
          .select("client_id, forms!inner(org_id)")
          .eq("forms.org_id", currentFlow.org_id)
          .not("client_id", "is", null)
          .range(from, to);
        if (formId) query = query.eq("form_id", formId);
        return query;
      });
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
        // Trigger the process-flows function in the background. Backfill for
        // large flows (1000+ contacts) can take longer than the browser/edge
        // request timeout. Fire-and-forget with `keepalive` so the dialog
        // doesn't sit spinning waiting for a response that may never come back
        // in time. Errors are logged server-side; the cron-driven step runner
        // will continue processing whatever the function enqueues.
        const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
        const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        fetch(`https://${projectId}.supabase.co/functions/v1/process-flows`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${anonKey}`,
          },
          body: JSON.stringify({ backfill_flow_id: flow.id }),
          keepalive: true,
        }).catch((err) => {
          console.error("[backfill] request failed to dispatch", err);
        });
        toast.success("Flow is live — backfill enrollment started in the background. Existing contacts will be enrolled over the next few minutes.");
      } else {
        toast.success("Flow is now live. New contacts will be enrolled going forward.");
      }
    } catch (e: any) {
      console.error("[go-live] error", e);
      toast.error(e?.message || "Something went wrong.");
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
  const savedPositionsRef = useRef<Record<string, { x: number; y: number }>>({});
  const savedCustomEdgesRef = useRef<any[]>([]);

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

  // ── Canvas state ──
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [edgeFilters, setEdgeFilters] = useState<Record<string, any>>({});
  const [copiedFilter, setCopiedFilter] = useState<any>(null);

  // ── V2 Canvas trigger & folder state ──
  const [canvasTriggers, setCanvasTriggers] = useState<Record<string, {
    triggerValue: string;
    behavior: TriggerBehavior;
    subOption?: string;
    tagId?: string;
    tagIds?: string[];
    tagGroupId?: string;
    leadType?: string;
    bookingPageIds?: string[];
    eventTypeIds?: string[];
    dateField?: string;
    dateOffsetDays?: number;
    annual?: boolean;
    formType?: string;
    formIds?: string[];
    label?: string;
  }>>({});
  const [canvasFolders, setCanvasFolders] = useState<Record<string, {
    name: string;
    stepCount: number;
  }>>({});
  const [folderActions, setFolderActions] = useState<Record<string, FolderAction[]>>({});
  const [expandedFolderId, setExpandedFolderId] = useState<string | null>(null);
  const triggerIdCounter = useRef(0);
  const folderIdCounter = useRef(0);

  const nodeTypes = useMemo(() => ({
    triggerNode: TriggerNode,
    triggerNodeV2: TriggerNodeV2,
    actionNode: ActionNode,
    routerNode: RouterNode,
    moduleFolderNode: ModuleFolderNode,
  }), []);
  const edgeTypes = useMemo(() => ({ customFilter: CustomFilterEdge }), []);

  const handleEdgeFilterClick = useCallback((edgeId: string) => {
    setSelectedNodeId(null);
    setSelectedEdgeId(edgeId);
  }, []);

  const hasV2CanvasData = useMemo(() => {
    const conds = flow?.conditions || {};
    return Boolean(
      (conds.canvas_triggers && Object.keys(conds.canvas_triggers).length > 0) ||
      (conds.canvas_folders && Object.keys(conds.canvas_folders).length > 0)
    );
  }, [flow]);

  // Convert flow + steps to React Flow format
  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => flow ? flowToReactFlow(flow, steps, stepCounts, edgeFilters, handleEdgeFilterClick) : { nodes: [], edges: [] },
    [flow, steps, stepCounts]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Restore V2 canvas state from flow conditions
  const canvasRestoredRef = useRef(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flowRef = useRef(flow);
  flowRef.current = flow;

  const persistCanvasState = useCallback(async (overrides?: {
    canvasTriggers?: typeof canvasTriggers;
    canvasFolders?: typeof canvasFolders;
    folderActions?: typeof folderActions;
    nodes?: Node[];
    edges?: Edge[];
    edgeFilters?: Record<string, any>;
  }) => {
    const currentFlow = flowRef.current;
    if (!currentFlow?.id) return false;

    const nextCanvasTriggers = overrides?.canvasTriggers ?? canvasTriggers;
    const nextCanvasFolders = overrides?.canvasFolders ?? canvasFolders;
    const nextFolderActions = overrides?.folderActions ?? folderActions;
    const nextNodes = overrides?.nodes ?? nodes;
    const nextEdges = overrides?.edges ?? edges;
    const nextEdgeFilters = overrides?.edgeFilters ?? edgeFilters;

    const nodePositions: Record<string, { x: number; y: number }> = {};
    nextNodes.forEach((node) => {
      nodePositions[node.id] = node.position;
    });

    const { edges: generatedEdges } = flowToReactFlow(currentFlow, steps, stepCounts, nextEdgeFilters, handleEdgeFilterClick);
    const generatedEdgeIds = new Set(generatedEdges.map((edge) => edge.id));
    const customEdges = nextEdges
      .filter((edge) => !generatedEdgeIds.has(edge.id))
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
      }));

    const updatedConditions = {
      ...(currentFlow.conditions || {}),
      edge_filters: nextEdgeFilters,
      node_positions: nodePositions,
      custom_edges: customEdges,
      canvas_triggers: nextCanvasTriggers,
      canvas_folders: nextCanvasFolders,
      folder_actions: nextFolderActions,
      trigger_counter: triggerIdCounter.current,
      folder_counter: folderIdCounter.current,
      ...extractTriggerTagIds(nextCanvasTriggers),
    };

    // ── Materialize folder actions into flow_steps so the engine can run them.
    // Only runs when the flow uses the V2 canvas (has triggers or folders).
    // Legacy step-based flows are untouched.
    let materialization: Awaited<ReturnType<typeof materializeFlowToSteps>> | null = null;
    const usesV2Canvas =
      Object.keys(nextCanvasTriggers).length > 0 ||
      Object.keys(nextCanvasFolders).length > 0;
    if (usesV2Canvas) {
      try {
        materialization = await materializeFlowToSteps({
          flowId: currentFlow.id,
          canvasTriggers: nextCanvasTriggers,
          canvasFolders: nextCanvasFolders,
          folderActions: nextFolderActions,
          edges: customEdges,
        });
      } catch (err: any) {
        console.error("Materialization failed:", err);
        toast.error("Failed to sync flow steps: " + (err?.message || "unknown"));
      }
    }

    if (materialization) {
      updatedConditions.materialization = {
        folderOrder: materialization.folderOrder,
        folderStepIds: materialization.folderStepIds,
        folderFirstStepId: materialization.folderFirstStepId,
        pullRoutes: materialization.pullRoutes,
        stopRoutes: materialization.stopRoutes,
        totalSteps: materialization.totalSteps,
        materializedAt: new Date().toISOString(),
      };
    }

    const { error } = await (supabase.from("flows") as any)
      .update({ conditions: updatedConditions })
      .eq("id", currentFlow.id);

    if (error) {
      console.error("Canvas save error:", error);
      return false;
    }

    savedPositionsRef.current = nodePositions;
    savedCustomEdgesRef.current = customEdges;
    setFlow((prev) => (prev ? { ...prev, conditions: updatedConditions } : prev));

    // Refresh local steps + counts so the canvas reflects the new flow_steps
    // (e.g. folder stats, contact_count). Fire-and-forget; UI will update.
    if (materialization) {
      void fetchData();
    }
    return true;
  }, [canvasTriggers, canvasFolders, folderActions, nodes, edges, edgeFilters, steps, stepCounts, handleEdgeFilterClick]);

  const handleExpandFolder = useCallback((folderId: string) => {
    setExpandedFolderId(folderId);
  }, []);

  useEffect(() => {
    if (!flow) return;

    canvasRestoredRef.current = false;
    const conds = flow.conditions || {};
    const restoredTriggers = conds.canvas_triggers || {};
    const restoredFolders = conds.canvas_folders || {};
    const restoredFolderActions = conds.folder_actions || {};

    setCanvasTriggers(restoredTriggers);
    setCanvasFolders(restoredFolders);
    setFolderActions(restoredFolderActions);
    triggerIdCounter.current = conds.trigger_counter || 0;
    folderIdCounter.current = conds.folder_counter || 0;
    setExpandedFolderId((current) => (current && !restoredFolders[current] ? null : current));

    // Use savedPositionsRef for latest positions (survives re-renders before auto-save)
    const posMap = savedPositionsRef.current || conds.node_positions || {};

    const triggerNodes: Node[] = Object.entries(restoredTriggers).map(([id, t]: [string, any]) => {
      const groupName = t.tagGroupId ? tagGroups.find((g: any) => g.id === t.tagGroupId)?.name : undefined;
      const leadTypeLabel = t.leadType ? orgClientTypes.find((lt: any) => lt.value === t.leadType)?.label : undefined;
      return {
        id,
        type: "triggerNodeV2",
        position: posMap[id] || { x: 100, y: 100 },
        data: {
          triggerValue: t.triggerValue,
          behavior: t.behavior,
          label: t.label,
          subOption: t.subOption,
          tagName: t.tagId ? tags.find((tg: any) => tg.id === t.tagId)?.name : undefined,
          tagNames: t.tagIds?.map((tid: string) => tags.find((tg: any) => tg.id === tid)?.name).filter(Boolean),
          selectedTagIds: t.tagIds,
          selectedTagGroupId: t.tagGroupId,
          tagGroupName: groupName,
          selectedLeadType: t.leadType,
          leadTypeLabel,
          selectedBookingPageIds: t.bookingPageIds,
        },
        draggable: true,
      };
    });

    const folderStepIdsMap: Record<string, string[]> = conds.materialization?.folderStepIds || {};

    const folderNodes: Node[] = Object.entries(restoredFolders).map(([id, f]: [string, any]) => ({
      id,
      type: "moduleFolderNode",
      position: posMap[id] || { x: 300, y: 200 },
      data: {
        folderName: f.name,
        stepCount: (restoredFolderActions[id] || []).length,
        folderId: id,
        onAddAction: handleExpandFolder,
        onExpand: handleExpandFolder,
        stats: aggregateFolderStats(stepCounts, folderStepIdsMap[id]),
      },
      draggable: true,
    }));

    setNodes((prev) => {
      const nonCanvasNodes = prev.filter((node) => !node.id.startsWith("trigger-") && !node.id.startsWith("folder-"));
      return [...nonCanvasNodes, ...triggerNodes, ...folderNodes];
    });

    const restoreTimer = setTimeout(() => {
      canvasRestoredRef.current = true;
    }, 2000);

    return () => clearTimeout(restoreTimer);
  }, [flow?.id, tags, tagGroups, orgClientTypes, handleExpandFolder]);

  const handleFolderActionsChange = useCallback((folderId: string, actions: FolderAction[]) => {
    setFolderActions(prev => ({ ...prev, [folderId]: actions }));
    setCanvasFolders(prev => ({ ...prev, [folderId]: { ...prev[folderId], stepCount: actions.length } }));
    setNodes(prev => prev.map(n => n.id === folderId ? { ...n, data: { ...n.data, stepCount: actions.length } } : n));
  }, [setNodes]);

  // Update isConnected data on nodes whenever edges change
  useEffect(() => {
    setNodes(prev => {
      const connectedNodeIds = new Set<string>();
      edges.forEach(e => { connectedNodeIds.add(e.source); connectedNodeIds.add(e.target); });
      return prev.map(n => {
        if (!n.id.startsWith("trigger-") && !n.id.startsWith("folder-")) return n;
        const isConnected = connectedNodeIds.has(n.id);
        if (n.data.isConnected === isConnected) return n;
        return { ...n, data: { ...n.data, isConnected } };
      });
    });
  }, [edges, setNodes]);

  // Refresh per-folder stats whenever stepCounts or materialization map changes
  useEffect(() => {
    const folderStepIdsMap: Record<string, string[]> =
      (flow?.conditions as any)?.materialization?.folderStepIds || {};
    setNodes(prev => prev.map(n => {
      if (!n.id.startsWith("folder-")) return n;
      return { ...n, data: { ...n.data, stats: aggregateFolderStats(stepCounts, folderStepIdsMap[n.id]) } };
    }));
  }, [stepCounts, flow?.conditions, setNodes]);

  // Auto-save canvas state whenever triggers, folders, folder actions, or nodes change
  useEffect(() => {
    if (!flowRef.current?.id || !canvasRestoredRef.current) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(async () => {
      await persistCanvasState();
    }, 1500);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [canvasTriggers, canvasFolders, folderActions, nodes, edges, edgeFilters, persistCanvasState]);

  // V2 canvas callbacks
  const handleAddCanvasTrigger = useCallback((triggerValue: string) => {
    if (triggerValue === "__folder__") {
      const id = `folder-${folderIdCounter.current++}`;
      setCanvasFolders(prev => ({ ...prev, [id]: { name: "Untitled Folder", stepCount: 0 } }));
      setFolderActions(prev => ({ ...prev, [id]: [] }));
      setNodes(prev => {
        const allNodes = prev;
        const rightmostNode = allNodes.length > 0
          ? allNodes.reduce((max, n) => n.position.x > max.position.x ? n : max, allNodes[0])
          : null;
        const newX = rightmostNode ? rightmostNode.position.x + 400 : 200;
        const newY = rightmostNode ? rightmostNode.position.y : 200;
        return [...prev, {
          id,
          type: "moduleFolderNode",
          position: { x: newX, y: newY },
          data: { folderName: "Untitled Folder", stepCount: 0, folderId: id, onAddAction: handleExpandFolder, onExpand: handleExpandFolder },
          draggable: true,
        }];
      });
      setSelectedNodeId(id);
      return;
    }

    const id = `trigger-${triggerIdCounter.current++}`;
    setCanvasTriggers(prev => ({ ...prev, [id]: { triggerValue, behavior: "start" as TriggerBehavior, label: triggerValue } }));
    setNodes(prev => {
      const existingTriggers = prev.filter(n => n.id.startsWith("trigger-"));
      return [...prev, {
        id,
        type: "triggerNodeV2",
        position: { x: 100 + existingTriggers.length * 200, y: 100 },
        data: { triggerValue, behavior: "start", label: triggerValue },
        draggable: true,
      }];
    });
    setSelectedNodeId(id);
  }, [setNodes]);

  const handleTriggerBehaviorChange = useCallback((nodeId: string, behavior: TriggerBehavior) => {
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], behavior } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, behavior } } : n));
  }, [setNodes]);

  const handleTriggerSubOptionChange = useCallback((nodeId: string, subOption: string) => {
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], subOption } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, subOption } } : n));
  }, [setNodes]);

  const handleTriggerTagChange = useCallback((nodeId: string, tagId: string) => {
    const tagName = tags.find(t => t.id === tagId)?.name || "";
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], tagId, tagIds: tagId ? [tagId] : [], label: tagName || prev[nodeId]?.label } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, selectedTagId: tagId, selectedTagIds: tagId ? [tagId] : [], tagName, tagNames: tagName ? [tagName] : [] } } : n));
  }, [setNodes, tags]);

  const handleTriggerTagsChange = useCallback((nodeId: string, tagIds: string[]) => {
    const tagNames = tagIds.map(id => tags.find(t => t.id === id)?.name || "").filter(Boolean);
    const label = tagNames.length > 0 ? (tagNames.length <= 2 ? tagNames.join(", ") : `${tagNames.length} tags`) : "";
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], tagId: tagIds[0] || "", tagIds, label: label || prev[nodeId]?.label } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, selectedTagId: tagIds[0] || "", selectedTagIds: tagIds, tagName: tagNames[0] || "", tagNames } } : n));
  }, [setNodes, tags]);

  const handleTriggerLabelChange = useCallback((nodeId: string, label: string) => {
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], label } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, label } } : n));
  }, [setNodes]);

  const handleTriggerTagGroupChange = useCallback((nodeId: string, tagGroupId: string) => {
    const group = tagGroups.find(g => g.id === tagGroupId);
    const groupName = group?.name || "";
    const label = tagGroupId ? `Group: ${groupName}` : "";
    setCanvasTriggers(prev => ({
      ...prev,
      [nodeId]: {
        ...prev[nodeId],
        tagGroupId: tagGroupId || undefined,
        tagId: tagGroupId ? "" : prev[nodeId]?.tagId,
        tagIds: tagGroupId ? [] : prev[nodeId]?.tagIds,
        label: label || prev[nodeId]?.label,
      },
    }));
    setNodes(prev => prev.map(n => n.id === nodeId ? {
      ...n,
      data: {
        ...n.data,
        selectedTagGroupId: tagGroupId || undefined,
        tagGroupName: groupName,
        selectedTagId: tagGroupId ? "" : (n.data as any).selectedTagId,
        selectedTagIds: tagGroupId ? [] : (n.data as any).selectedTagIds,
        tagName: tagGroupId ? "" : (n.data as any).tagName,
        tagNames: tagGroupId ? [] : (n.data as any).tagNames,
      },
    } : n));
  }, [setNodes, tagGroups]);

  const handleTriggerLeadTypeChange = useCallback((nodeId: string, leadType: string) => {
    const lt = orgClientTypes.find(t => t.value === leadType);
    const label = leadType ? `→ ${lt?.label || leadType}` : "Any change";
    setCanvasTriggers(prev => ({
      ...prev,
      [nodeId]: {
        ...prev[nodeId],
        leadType: leadType || undefined,
        label,
      },
    }));
    setNodes(prev => prev.map(n => n.id === nodeId ? {
      ...n,
      data: { ...n.data, selectedLeadType: leadType || undefined, leadTypeLabel: lt?.label || (leadType ? leadType : "Any") },
    } : n));
  }, [setNodes, orgClientTypes]);

  const handleTriggerBookingPagesChange = useCallback((nodeId: string, ids: string[]) => {
    const names = ids.map(id => bookingPages.find(b => b.id === id)?.title).filter(Boolean) as string[];
    setCanvasTriggers(prev => ({
      ...prev,
      [nodeId]: { ...prev[nodeId], bookingPageIds: ids.length ? ids : undefined },
    }));
    setNodes(prev => prev.map(n => n.id === nodeId ? {
      ...n,
      data: { ...n.data, selectedBookingPageIds: ids, tagNames: names.length ? names : undefined },
    } : n));
  }, [setNodes, bookingPages]);

  const handleTriggerEventTypesChange = useCallback((nodeId: string, ids: string[]) => {
    const names = ids.map(id => orgEventTypes.find(t => t.id === id)?.name).filter(Boolean) as string[];
    setCanvasTriggers(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], eventTypeIds: ids.length ? ids : undefined } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, tagNames: names.length ? names : undefined } } : n));
  }, [setNodes, orgEventTypes]);

  const handleTriggerDateConfigChange = useCallback((nodeId: string, patch: { dateField?: string; dateOffsetDays?: number; annual?: boolean }) => {
    setCanvasTriggers(prev => {
      const next = { ...prev[nodeId], ...patch };
      const fieldName = next.dateField === "created_at" ? "Contact Created" : customDateFields.find(f => `custom:${f.id}` === next.dateField)?.field_name;
      const off = next.dateOffsetDays || 0;
      const when = off === 0 ? "on the day" : off < 0 ? `${-off}d before` : `${off}d after`;
      const pills = fieldName ? [fieldName, when, ...(next.annual ? ["Every year"] : [])] : undefined;
      setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, tagNames: pills } } : n));
      return { ...prev, [nodeId]: next };
    });
  }, [setNodes, customDateFields]);

  const handleTriggerFormFilterChange = useCallback((nodeId: string, formType: string, ids: string[]) => {
    const names = ids.map(id => orgForms.find(f => f.id === id)?.name).filter(Boolean) as string[];
    setCanvasTriggers(prev => ({
      ...prev,
      [nodeId]: { ...prev[nodeId], formType, formIds: ids.length ? ids : undefined },
    }));
    setNodes(prev => prev.map(n => n.id === nodeId ? {
      ...n,
      data: { ...n.data, tagNames: names.length ? names : undefined },
    } : n));
  }, [setNodes, orgForms]);

  const handleFolderNameChange = useCallback((nodeId: string, name: string) => {
    setCanvasFolders(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], name } }));
    setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, data: { ...n.data, folderName: name } } : n));
  }, [setNodes]);

  const handleDeleteCanvasNode = useCallback(async (nodeId: string) => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);

    const nextCanvasTriggers = { ...canvasTriggers };
    const nextCanvasFolders = { ...canvasFolders };
    const nextFolderActions = { ...folderActions };

    if (nodeId.startsWith("trigger-")) {
      delete nextCanvasTriggers[nodeId];
    } else if (nodeId.startsWith("folder-")) {
      delete nextCanvasFolders[nodeId];
      delete nextFolderActions[nodeId];
    } else {
      return;
    }

    const nextNodes = nodes.filter((node) => node.id !== nodeId);
    const nextEdges = edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId);
    const retainedEdgeIds = new Set(nextEdges.map((edge) => edge.id));
    const nextEdgeFilters = Object.fromEntries(
      Object.entries(edgeFilters).filter(([edgeId]) => retainedEdgeIds.has(edgeId))
    );

    setCanvasTriggers(nextCanvasTriggers);
    setCanvasFolders(nextCanvasFolders);
    setFolderActions(nextFolderActions);
    setEdgeFilters(nextEdgeFilters);
    setNodes(nextNodes);
    setEdges(nextEdges);
    setSelectedNodeId((current) => (current === nodeId ? null : current));
    setSelectedEdgeId((current) => (current && !retainedEdgeIds.has(current) ? null : current));
    setExpandedFolderId((current) => (current === nodeId ? null : current));

    const saved = await persistCanvasState({
      canvasTriggers: nextCanvasTriggers,
      canvasFolders: nextCanvasFolders,
      folderActions: nextFolderActions,
      nodes: nextNodes,
      edges: nextEdges,
      edgeFilters: nextEdgeFilters,
    });

    if (!saved) {
      toast.error("Failed to delete module");
    }
  }, [canvasTriggers, canvasFolders, folderActions, nodes, edges, edgeFilters, persistCanvasState, setNodes, setEdges]);

  const handleDeleteCanvasNodes = useCallback(async (deletedNodes: Node[]) => {
    const canvasNodeIds = deletedNodes
      .map((node) => node.id)
      .filter((id) => id.startsWith("trigger-") || id.startsWith("folder-"));

    if (canvasNodeIds.length === 0) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);

    const deletedIdSet = new Set(canvasNodeIds);
    const nextCanvasTriggers = Object.fromEntries(
      Object.entries(canvasTriggers).filter(([id]) => !deletedIdSet.has(id))
    );
    const nextCanvasFolders = Object.fromEntries(
      Object.entries(canvasFolders).filter(([id]) => !deletedIdSet.has(id))
    );
    const nextFolderActions = Object.fromEntries(
      Object.entries(folderActions).filter(([id]) => !deletedIdSet.has(id))
    );
    const nextNodes = nodes.filter((node) => !deletedIdSet.has(node.id));
    const nextEdges = edges.filter((edge) => !deletedIdSet.has(edge.source) && !deletedIdSet.has(edge.target));
    const retainedEdgeIds = new Set(nextEdges.map((edge) => edge.id));
    const nextEdgeFilters = Object.fromEntries(
      Object.entries(edgeFilters).filter(([edgeId]) => retainedEdgeIds.has(edgeId))
    );

    setCanvasTriggers(nextCanvasTriggers);
    setCanvasFolders(nextCanvasFolders);
    setFolderActions(nextFolderActions);
    setEdgeFilters(nextEdgeFilters);
    setNodes(nextNodes);
    setEdges(nextEdges);
    setSelectedNodeId((current) => (current && deletedIdSet.has(current) ? null : current));
    setSelectedEdgeId((current) => (current && !retainedEdgeIds.has(current) ? null : current));
    setExpandedFolderId((current) => (current && deletedIdSet.has(current) ? null : current));

    const saved = await persistCanvasState({
      canvasTriggers: nextCanvasTriggers,
      canvasFolders: nextCanvasFolders,
      folderActions: nextFolderActions,
      nodes: nextNodes,
      edges: nextEdges,
      edgeFilters: nextEdgeFilters,
    });

    if (!saved) {
      toast.error("Failed to delete modules");
    }
  }, [canvasTriggers, canvasFolders, folderActions, nodes, edges, edgeFilters, persistCanvasState, setNodes, setEdges]);

  const handleUpdateEdgeFilter = useCallback((edgeId: string, conditions: any) => {
    setEdgeFilters(prev => {
      const updated = { ...prev, [edgeId]: conditions };
      // Persist edge filters to flow conditions in DB
      if (flow) {
        const updatedConditions = { ...(flow.conditions || {}), edge_filters: updated };
        (supabase.from("flows") as any).update({ conditions: updatedConditions }).eq("id", flow.id).then(({ error }: any) => {
          if (error) toast.error("Failed to save filter");
        });
        setFlow({ ...flow, conditions: updatedConditions });
      }
      return updated;
    });
    setEdges(eds => eds.map(e => e.id === edgeId ? { ...e, data: { ...e.data, conditions } } : e));
  }, [setEdges, flow]);

   // Sync when flow/steps change from backend
  useEffect(() => {
    if (!flow) return;
    const { nodes: generatedNodes, edges: generatedEdges } = flowToReactFlow(flow, steps, stepCounts, edgeFilters, handleEdgeFilterClick);

    if (!hasV2CanvasData) {
      setNodes(currentNodes => {
        const posMap = new Map(currentNodes.map(nd => [nd.id, nd.position] as const));
        return generatedNodes.map(nd => ({
          ...nd,
          position: posMap.get(nd.id) || savedPositionsRef.current[nd.id] || nd.position,
        }));
      });
    }

    setEdges(currentEdges => {
      const generatedIds = new Set(generatedEdges.map(ed => ed.id));
      const currentUserEdges = currentEdges.filter(ed => !generatedIds.has(ed.id));
      const savedCustom = savedCustomEdgesRef.current
        .filter((se: any) => !generatedIds.has(se.id))
        .map((se: any) => ({
          ...se,
          type: "customFilter",
          animated: flow?.status === "live",
          style: { stroke: "hsl(var(--primary))", strokeWidth: 2 },
          data: { conditions: edgeFilters[se.id] || null, onFilterClick: handleEdgeFilterClick },
        }));
      const currentUserEdgeIds = new Set(currentUserEdges.map(ed => ed.id));
      const allCustomEdges = [...currentUserEdges, ...savedCustom.filter((se: any) => !currentUserEdgeIds.has(se.id))];

      // Find nodes that are targets of custom edges — these have explicit branching
      // so we should suppress auto-generated linear edges pointing to them
      const customTargets = new Set(allCustomEdges.map(ce => ce.target));
      const filteredGenerated = generatedEdges.filter(ge => !customTargets.has(ge.target));

      return [...filteredGenerated, ...allCustomEdges];
    });
  }, [flow, steps, stepCounts, edgeFilters, handleEdgeFilterClick, hasV2CanvasData, setNodes, setEdges]);

  // Auto-align nodes evenly spaced horizontally
  const handleAutoAlign = useCallback(() => {
    setNodes(currentNodes => {
      if (currentNodes.length === 0) return currentNodes;
      const sorted = [...currentNodes].sort((a, b) => a.position.x - b.position.x);
      const startX = 100;
      const spacingX = 300;
      const centerY = 200;
      return sorted.map((nd, i) => ({
        ...nd,
        position: { x: startX + i * spacingX, y: centerY },
      }));
    });
    toast.success("Nodes aligned");
  }, [setNodes]);

  const onConnect: OnConnect = useCallback((connection) => {
    setEdges((eds) => addEdge({
      ...connection,
      type: "customFilter",
      animated: flow?.status === "live",
      style: { stroke: "hsl(var(--primary))", strokeWidth: 2 },
      data: { conditions: null, onFilterClick: handleEdgeFilterClick },
    }, eds));
  }, [flow?.status, setEdges, handleEdgeFilterClick]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedEdgeId(null);
    setSelectedNodeId(node.id);
  }, []);

  const onEdgeClick = useCallback((_: React.MouseEvent, edge: any) => {
    setSelectedNodeId(null);
    setSelectedEdgeId(edge.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  }, []);

  // Handle drop from sidebar (triggers, folders, and action modules)
  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      // V2 trigger drop
      const triggerType = event.dataTransfer.getData("application/reactflow-trigger");
      if (triggerType) {
        handleAddCanvasTrigger(triggerType);
        return;
      }
      // V2 folder drop
      const folderType = event.dataTransfer.getData("application/reactflow-folder");
      if (folderType) {
        handleAddCanvasTrigger("__folder__");
        return;
      }
      // Legacy action module drop
      const actionType = event.dataTransfer.getData("application/reactflow-action");
      if (!actionType) return;
      handleAddStepWithType(actionType);
    },
    [flow, steps, handleAddCanvasTrigger]
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const handleAddStepWithType = async (actionType: string = "email") => {
    if (!flowId || !flow) return;
    const newSortOrder = steps.length > 0 ? Math.max(...steps.map(s => s.sort_order)) + 1 : 0;
    const { data, error } = await (supabase.from("flow_steps") as any).insert({
      flow_id: flowId,
      sort_order: newSortOrder,
      name: "Untitled Step",
      action_type: actionType,
      delay_days: 0,
      delay_time: "09:00:00",
      status: "live",
      is_batch: true,
    }).select().single();
    if (error) { toast.error("Failed to add step"); return; }
    const newStep = data as FlowStep;
    setSteps([...steps, newStep]);
    setSelectedNodeId(`step-${newStep.id}`);

    // Reactivate completed enrollments
    const { data: completedEnrollments } = await (supabase.from("flow_enrollments") as any)
      .select("id")
      .eq("flow_id", flowId)
      .eq("status", "completed");

    if (completedEnrollments && completedEnrollments.length > 0) {
      await (supabase.from("flow_enrollments") as any)
        .update({ status: "active" })
        .eq("flow_id", flowId)
        .eq("status", "completed");
      const scheduledAt = new Date().toISOString();
      const stepRuns = completedEnrollments.map((e: any) => ({
        enrollment_id: e.id,
        step_id: newStep.id,
        scheduled_at: scheduledAt,
        status: "scheduled",
      }));
      await (supabase.from("flow_step_runs") as any).insert(stepRuns);
      toast.success(`${completedEnrollments.length} completed enrollment${completedEnrollments.length !== 1 ? "s" : ""} reactivated`);
    }
  };

  if (loading) return (
    <div className="h-screen flex items-center justify-center bg-background">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );
  if (!flow) return null;

  const triggerTagName = tags.find(t => t.id === triggerTagId)?.name;
  const isLive = flow.status === "live";

  return (
    <div className="h-screen w-screen flex flex-col bg-background overflow-hidden">
      {/* ── Edit Title & Description Dialog ── */}
      <Dialog open={showEditMetaDialog} onOpenChange={(open) => { if (!open && !savingMeta) setShowEditMetaDialog(false); }}>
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
            <Button variant="outline" onClick={() => setShowEditMetaDialog(false)} disabled={savingMeta} className="flex-1">
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!flow) return;
                const trimmedName = editName.trim();
                if (!trimmedName) { toast.error("Name is required"); return; }
                setSavingMeta(true);
                const { error } = await (supabase.from("flows") as any)
                  .update({ name: trimmedName, description: editDescription.trim() || null })
                  .eq("id", flow.id);
                setSavingMeta(false);
                if (error) { toast.error("Failed to save: " + (error.message || error.code)); return; }
                setFlow({ ...flow, name: trimmedName, description: editDescription.trim() || null });
                toast.success("Flow details updated");
                setShowEditMetaDialog(false);
              }}
              disabled={savingMeta}
              className="flex-1 gap-1.5"
            >
              {savingMeta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      {/* ── Full-screen header bar ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-card shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (expandedFolderId) {
                setExpandedFolderId(null);
              } else {
                navigate("/admin/flows");
              }
            }}
            className="gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{expandedFolderId ? "Back to Canvas" : "Flows"}</span>
          </Button>
          <div className="h-5 w-px bg-border" />
          <button
            onClick={() => {
              setEditName(flow.name || "");
              setEditDescription(flow.description || "");
              setShowEditMetaDialog(true);
            }}
            className="group flex items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-muted transition-colors"
            title={flow.description || "Edit name & description"}
          >
            <h1 className="text-sm font-semibold text-foreground truncate max-w-[180px] sm:max-w-[280px]">
              {flow.name || "Untitled Flow"}
            </h1>
            <Pencil className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </button>
          {isLive && (
            <Badge variant="default" className="bg-emerald-500/15 text-emerald-600 border-emerald-300 text-[10px] px-2 py-0.5 h-auto">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block mr-1" />
              Live
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Tab toggle */}
          <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-0.5">
            <button
              onClick={() => setActiveTab("flow")}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all",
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
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all",
                activeTab === "analytics"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Eye className="w-3.5 h-3.5" />
              Analytics
            </button>
          </div>

          <div className="h-5 w-px bg-border hidden sm:block" />

          <div className="hidden sm:flex items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">Status</p>
            <Switch
              checked={flow.status === "live"}
              onCheckedChange={handleStatusToggle}
            />
          </div>

          <div className="h-5 w-px bg-border hidden sm:block" />

          <div className="hidden sm:flex items-center gap-2">
            <p className="text-xs font-medium text-muted-foreground">Throttle</p>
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

          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowAiBuilder(true)}
            className="gap-1.5 border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-600 dark:text-violet-400 dark:hover:bg-violet-900/30"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Create with Quo AI
          </Button>

          <Button size="sm" variant="outline" onClick={handleAutoAlign} className="gap-1.5">
            <AlignHorizontalSpaceAround className="w-3.5 h-3.5" />
            Align
          </Button>

          <Button size="sm" onClick={handleSaveFlow} disabled={saving} className="gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Save
          </Button>
        </div>
      </div>

      {/* ── Live lock banner ── */}
      {isLive && activeTab === "flow" && (
        <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-500/10 px-4 py-2 shrink-0">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <p className="text-xs font-medium text-amber-800">Flow is live — set to Draft to edit</p>
        </div>
      )}

      {/* ── Canvas area ── */}
      {activeTab === "flow" && expandedFolderId && canvasFolders[expandedFolderId] && (
        <div className={cn(
          "flex flex-1 overflow-hidden",
          isLive && "opacity-70 pointer-events-none select-none"
        )}>
          <FolderCanvasView
            folderId={expandedFolderId}
            folderName={canvasFolders[expandedFolderId].name}
            actions={folderActions[expandedFolderId] || []}
            onActionsChange={handleFolderActionsChange}
            onBack={() => setExpandedFolderId(null)}
            stepCounts={stepCounts}
            stepLastErrors={stepLastErrors}
            actionStepIdMap={(steps as any[]).reduce((acc: Record<string, string>, s: any) => {
              const cid = s?.conditions?.canvas_action_id;
              if (cid) acc[cid] = s.id;
              return acc;
            }, {})}
          />
        </div>
      )}

      {activeTab === "flow" && !expandedFolderId && (
        <div className={cn(
          "flex flex-1 overflow-hidden",
          isLive && "opacity-70 pointer-events-none select-none"
        )}>
          {/* Left: Trigger & Folder sidebar */}
          <TriggerSidebar onAddTrigger={handleAddCanvasTrigger} />

          {/* Center: Canvas */}
          <div className="flex-1 relative">
            {/* Empty state guide */}
            {nodes.length === 0 && (
              <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
                <div className="pointer-events-auto text-center max-w-sm space-y-4 p-8 rounded-2xl bg-card/80 backdrop-blur-sm border border-border shadow-lg">
                  <div className="mx-auto w-14 h-14 rounded-xl bg-blue-500/15 flex items-center justify-center">
                    <svg className="w-7 h-7 text-blue-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Build Your Flow</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Start by dragging a <span className="font-medium text-foreground">Trigger</span> and a <span className="font-medium text-blue-500">Module Folder</span> from the left sidebar onto the canvas. Actions go inside folders.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-muted/60 border border-border">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Trigger
                    </span>
                    <span className="text-muted-foreground/50">→</span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-500/10 border border-blue-400/30 text-blue-600">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
                      Module Folder
                    </span>
                  </div>
                </div>
              </div>
            )}
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onNodesDelete={handleDeleteCanvasNodes}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={onNodeClick}
              onNodeDoubleClick={(_: React.MouseEvent, node: Node) => {
                if (node.id.startsWith("folder-")) handleExpandFolder(node.id);
              }}
              onEdgeClick={onEdgeClick}
              onPaneClick={onPaneClick}
              onDrop={onDrop}
              onDragOver={onDragOver}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              defaultEdgeOptions={{ type: "customFilter" }}
              deleteKeyCode={["Backspace", "Delete"]}
              fitView
              fitViewOptions={{ padding: 0.3 }}
              proOptions={{ hideAttribution: true }}
              className="bg-background"
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} className="!bg-muted/20" />
              <Controls
                showInteractive={false}
                className="!bg-card !border-border !shadow-md [&>button]:!bg-card [&>button]:!border-border [&>button]:!text-foreground [&>button:hover]:!bg-muted"
              />
            </ReactFlow>
          </div>

          {/* Right: Config panel — V2 triggers, folders, or legacy */}
          {selectedNodeId?.startsWith("trigger-") && canvasTriggers[selectedNodeId] && (
            <TriggerConfigPanel
              nodeId={selectedNodeId}
              triggerValue={canvasTriggers[selectedNodeId].triggerValue}
              behavior={canvasTriggers[selectedNodeId].behavior}
              subOption={canvasTriggers[selectedNodeId].subOption}
              selectedTagId={canvasTriggers[selectedNodeId].tagId}
              selectedTagIds={canvasTriggers[selectedNodeId].tagIds}
              selectedTagGroupId={canvasTriggers[selectedNodeId].tagGroupId}
              selectedLeadType={canvasTriggers[selectedNodeId].leadType}
              selectedBookingPageIds={canvasTriggers[selectedNodeId].bookingPageIds}
              bookingPages={bookingPages}
              onBookingPagesChange={handleTriggerBookingPagesChange}
              eventTypes={orgEventTypes}
              selectedEventTypeIds={canvasTriggers[selectedNodeId].eventTypeIds}
              onEventTypesChange={handleTriggerEventTypesChange}
              contactDateFields={customDateFields.filter(f => f.entity_type === "contact")}
              selectedDateField={canvasTriggers[selectedNodeId].dateField}
              dateOffsetDays={canvasTriggers[selectedNodeId].dateOffsetDays}
              annual={canvasTriggers[selectedNodeId].annual}
              onDateConfigChange={handleTriggerDateConfigChange}
              forms={orgForms}
              selectedFormType={canvasTriggers[selectedNodeId].formType}
              selectedFormIds={canvasTriggers[selectedNodeId].formIds}
              onFormFilterChange={handleTriggerFormFilterChange}
              tags={tags}
              tagGroups={tagGroups}
              leadTypes={orgClientTypes}
              onBehaviorChange={handleTriggerBehaviorChange}
              onSubOptionChange={handleTriggerSubOptionChange}
              onTagChange={handleTriggerTagChange}
              onTagsChange={handleTriggerTagsChange}
              onTagGroupChange={handleTriggerTagGroupChange}
              onLeadTypeChange={handleTriggerLeadTypeChange}
              onLabelChange={handleTriggerLabelChange}
              onDelete={handleDeleteCanvasNode}
              onClose={() => { setSelectedNodeId(null); setSelectedEdgeId(null); }}
            />
          )}
          {selectedNodeId?.startsWith("folder-") && canvasFolders[selectedNodeId] && (
            <FolderConfigPanel
              nodeId={selectedNodeId}
              folderName={canvasFolders[selectedNodeId].name}
              actionCount={(folderActions[selectedNodeId] || []).length}
              onNameChange={handleFolderNameChange}
              onDelete={handleDeleteCanvasNode}
              onExpand={handleExpandFolder}
              onClose={() => { setSelectedNodeId(null); setSelectedEdgeId(null); }}
            />
          )}
          {(selectedNodeId && !selectedNodeId.startsWith("trigger-") && !selectedNodeId.startsWith("folder-")) || selectedEdgeId ? (
            <ConfigPanel
              selectedNodeId={selectedNodeId?.startsWith("trigger-") || selectedNodeId?.startsWith("folder-") ? null : selectedNodeId}
              selectedEdgeId={selectedEdgeId}
              edgeFilters={edgeFilters}
              onUpdateEdgeFilter={handleUpdateEdgeFilter}
              copiedFilter={copiedFilter}
              onCopyFilter={(conditions) => { setCopiedFilter(JSON.parse(JSON.stringify(conditions))); toast.success("Filter copied"); }}
              onPasteFilter={(edgeId) => { if (copiedFilter) { handleUpdateEdgeFilter(edgeId, JSON.parse(JSON.stringify(copiedFilter))); toast.success("Filter pasted"); } }}
              flow={flow}
              steps={steps}
              tags={tags}
              tagGroups={tagGroups}
              orgClientTypes={orgClientTypes}
              pipelineStages={pipelineStages}
              staffMembers={staffMembers}
              orgForms={orgForms}
              customDateFields={customDateFields}
              templates={templates}
              hasConnectedInbox={hasConnectedInbox}
              emailMode={emailMode}
              setEmailMode={setEmailMode}
              stopTagIds={stopTagIds}
              stopClientTypes={stopClientTypes}
              saving={saving}
              onFlowChange={setFlow}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
              onSaveFlow={handleSaveFlow}
              onToggleStopTag={toggleStopTag}
              onToggleStopClientType={toggleStopClientType}
              onClose={() => { setSelectedNodeId(null); setSelectedEdgeId(null); }}
            />
          ) : null}
        </div>
      )}

      {/* ── Analytics tab ── */}
      {activeTab === "analytics" && (
        <div className="flex-1 overflow-y-auto p-6">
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


      <FlowContactsDrilldown
        open={drilldown.open}
        onOpenChange={(open) => setDrilldown(prev => ({ ...prev, open }))}
        title={drilldown.title}
        contactIds={drilldown.contactIds}
      />

      {flowId && (
        <AiFlowBuilderDialog
          open={showAiBuilder}
          onOpenChange={setShowAiBuilder}
          flowId={flowId}
          onFlowGenerated={() => fetchData()}
        />
      )}
    </div>
  );
};

// Wrap with ReactFlowProvider
const AdminFlowDetailWrapped = () => (
  <ReactFlowProvider>
    <AdminFlowDetail />
  </ReactFlowProvider>
);

export default AdminFlowDetailWrapped;
