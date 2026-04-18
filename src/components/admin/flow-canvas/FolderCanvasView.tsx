import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import { supabase } from "@/integrations/supabase/client";
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
  BackgroundVariant,
  type OnConnect,
  type Node,
  Handle,
  Position,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, Play, Plus, X,
  Mail, MessageSquare, Phone, CheckSquare, Webhook, Send,
  UserCog, Tag as TagIcon, XCircle, ArrowRightLeft, GitBranch,
  Bell, Users, StickyNote, CalendarPlus, Link2, Timer, Save, Loader2,
} from "lucide-react";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { toast } from "sonner";
import { memo } from "react";
import type { FolderAction } from "./FolderExpandedDialog";

// ── Action definitions ──
const ACTION_OPTIONS = [
  { value: "delay", label: "Delay / Wait", icon: Timer, color: "text-rose-600", bg: "bg-rose-500/10", border: "border-rose-400/40" },
  { value: "auto_email", label: "Send Email", icon: Mail, color: "text-amber-600", bg: "bg-amber-500/10", border: "border-amber-400/40" },
  { value: "auto_sms", label: "Send SMS", icon: Send, color: "text-fuchsia-600", bg: "bg-fuchsia-500/10", border: "border-fuchsia-400/40" },
  { value: "phone", label: "Phone Call", icon: Phone, color: "text-green-600", bg: "bg-green-500/10", border: "border-green-400/40" },
  { value: "todo", label: "To Do", icon: CheckSquare, color: "text-orange-600", bg: "bg-orange-500/10", border: "border-orange-400/40" },
  { value: "webhook", label: "Webhook", icon: Webhook, color: "text-cyan-600", bg: "bg-cyan-500/10", border: "border-cyan-400/40" },
  { value: "update_contact", label: "Update Contact", icon: UserCog, color: "text-indigo-600", bg: "bg-indigo-500/10", border: "border-indigo-400/40" },
  { value: "add_tag", label: "Add Tag", icon: TagIcon, color: "text-teal-600", bg: "bg-teal-500/10", border: "border-teal-400/40" },
  { value: "remove_tag", label: "Remove Tag", icon: XCircle, color: "text-red-600", bg: "bg-red-500/10", border: "border-red-400/40" },
  { value: "change_lead_type", label: "Change Lead Type", icon: ArrowRightLeft, color: "text-sky-600", bg: "bg-sky-500/10", border: "border-sky-400/40" },
  { value: "change_pipeline_stage", label: "Change Pipeline Stage", icon: GitBranch, color: "text-violet-600", bg: "bg-violet-500/10", border: "border-violet-400/40" },
  { value: "send_push", label: "Push Notification", icon: Bell, color: "text-yellow-600", bg: "bg-yellow-500/10", border: "border-yellow-400/40" },
  { value: "assign_member", label: "Assign Team Member", icon: Users, color: "text-emerald-600", bg: "bg-emerald-500/10", border: "border-emerald-400/40" },
  { value: "add_note", label: "Add Note", icon: StickyNote, color: "text-lime-600", bg: "bg-lime-500/10", border: "border-lime-400/40" },
  { value: "create_event", label: "Create Event", icon: CalendarPlus, color: "text-pink-600", bg: "bg-pink-500/10", border: "border-pink-400/40" },
  { value: "send_booking_link", label: "Send Booking Link", icon: Link2, color: "text-amber-700", bg: "bg-amber-600/10", border: "border-amber-500/40" },
];

// ── Start node ──
const StartNode = memo((_props: NodeProps) => (
  <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-blue-500/10 border-2 border-blue-400/40 shadow-md">
    <div className="w-9 h-9 rounded-full bg-blue-500 flex items-center justify-center shadow-md shadow-blue-500/30">
      <Play className="w-4 h-4 text-white ml-0.5" fill="white" />
    </div>
    <span className="text-sm font-bold text-blue-700 dark:text-blue-400">Start</span>
    <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-blue-500 !border-2 !border-background" />
  </div>
));
StartNode.displayName = "StartNode";

// ── Folder action node ──
const FolderActionNode = memo(({ data, selected }: NodeProps) => {
  const { action, cumulativeDay, stats, lastError } = data as {
    action: FolderAction;
    cumulativeDay: number;
    stats?: { scheduled: number; completed: number; failed: number; skipped: number };
    lastError?: string | null;
  };
  const opt = ACTION_OPTIONS.find(a => a.value === action.actionType);
  const Icon = opt?.icon || CheckSquare;
  const hasStats = stats && (stats.scheduled > 0 || stats.completed > 0 || stats.failed > 0);

  return (
    <div className={`relative rounded-xl border-2 bg-card shadow-md min-w-[220px] max-w-[260px] cursor-pointer transition-all duration-200 ${selected ? `${opt?.border || "border-border"} ring-2 ring-primary/20` : `${opt?.border || "border-border"} hover:shadow-lg`}`}>
      <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
      <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />

      <div className={`flex items-center gap-2.5 px-4 py-3 border-b border-border/50 ${opt?.bg || "bg-muted"} rounded-t-xl`}>
        <div className={`w-8 h-8 rounded-lg ${opt?.bg || "bg-muted"} flex items-center justify-center shrink-0`}>
          <Icon className={`w-4 h-4 ${opt?.color || "text-muted-foreground"}`} />
        </div>
        <div className="min-w-0">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${opt?.color || "text-muted-foreground"}`}>{opt?.label || action.actionType}</p>
          <p className="text-xs font-medium text-foreground truncate">{action.name || "Untitled"}</p>
        </div>
      </div>

      <div className="px-4 py-2.5 flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">
          {cumulativeDay === 0 ? "Immediately" : `On Day ${cumulativeDay}`}
        </p>
        {action.delayDays > 0 && (
          <p className="text-[10px] text-muted-foreground/60">
            +{action.delayDays}d delay
          </p>
        )}
      </div>

      {/* Stats: Sent / Queued / Failed */}
      {hasStats && (
        <div className="px-3 pb-2.5 pt-0 flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-400/30">
            <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">{stats!.scheduled}</span>
            <span className="text-[9px] text-amber-600/70 dark:text-amber-400/70 uppercase tracking-wide">Que</span>
          </div>
          <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/30">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">{stats!.completed}</span>
            <span className="text-[9px] text-emerald-600/70 dark:text-emerald-400/70 uppercase tracking-wide">Sent</span>
          </div>
          {stats!.failed > 0 && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/10 border border-red-400/30" title={lastError || "Action failed"}>
              <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span className="text-[10px] font-semibold text-red-700 dark:text-red-400">{stats!.failed}</span>
              <span className="text-[9px] text-red-600/70 dark:text-red-400/70 uppercase tracking-wide">Failed</span>
            </div>
          )}
        </div>
      )}

      {/* Last error preview */}
      {stats && stats.failed > 0 && lastError && (
        <div className="mx-3 mb-2.5 px-2 py-1.5 rounded-md bg-red-500/5 border border-red-400/20">
          <p className="text-[10px] font-semibold text-red-700 dark:text-red-400 mb-0.5">Last error</p>
          <p className="text-[10px] text-red-600/80 dark:text-red-400/80 leading-tight line-clamp-2">{lastError}</p>
        </div>
      )}
    </div>
  );
});
FolderActionNode.displayName = "FolderActionNode";

// ── Action config sidebar (right panel inside folder canvas) ──
function ActionConfigSidebar({ action, onUpdate, onDelete, onClose, orgId }: {
  action: FolderAction;
  onUpdate: (id: string, updates: Partial<FolderAction>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  orgId: string | null;
}) {
  const [templates, setTemplates] = useState<{ id: string; name: string; subject: string | null }[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateSubject, setNewTemplateSubject] = useState("");
  const [newTemplateBody, setNewTemplateBody] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const smsRef = useRef<HTMLTextAreaElement>(null);

  const loadTemplates = useCallback(() => {
    if (!orgId) return;
    setLoadingTemplates(true);
    (supabase.from("message_templates") as any)
      .select("id, name, subject")
      .eq("channel", "email")
      .eq("org_id", orgId)
      .order("name")
      .then(({ data }: any) => {
        setTemplates(data || []);
        setLoadingTemplates(false);
      });
  }, [orgId]);

  useEffect(() => {
    if ((action.actionType === "auto_email" || action.actionType === "email") && orgId) {
      loadTemplates();
    }
  }, [action.actionType, orgId, loadTemplates]);

  const handleCreateTemplate = async () => {
    if (!newTemplateName.trim() || !orgId) return;
    setSavingTemplate(true);
    const { data, error } = await (supabase.from("message_templates" as any) as any).insert({
      name: newTemplateName.trim(),
      subject: newTemplateSubject.trim() || null,
      body: newTemplateBody || "",
      channel: "email",
      org_id: orgId,
    }).select("id, name, subject").single();
    setSavingTemplate(false);
    if (error) { toast.error("Failed to create template"); return; }
    toast.success("Template created");
    setShowCreateTemplate(false);
    setNewTemplateName("");
    setNewTemplateSubject("");
    setNewTemplateBody("");
    loadTemplates();
    // Auto-select the new template
    if (data) {
      onUpdate(action.id, {
        config: { ...action.config, templateId: data.id, templateName: data.name, subject: data.subject || "" },
      });
    }
  };

  const insertSmsToken = (token: string) => {
    const ta = smsRef.current;
    if (!ta) {
      onUpdate(action.id, { config: { ...action.config, message: (action.config?.message || "") + token } });
      return;
    }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const current = action.config?.message || "";
    const newVal = current.slice(0, start) + token + current.slice(end);
    onUpdate(action.id, { config: { ...action.config, message: newVal } });
    setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + token.length; ta.focus(); }, 0);
  };

  const smsMessage = action.config?.message || "";
  const smsLength = smsMessage.length;
  const smsSegments = smsLength <= 160 ? 1 : Math.ceil(smsLength / 153);

  const opt = ACTION_OPTIONS.find(a => a.value === action.actionType);
  const Icon = opt?.icon || CheckSquare;

  return (
    <div className="w-[320px] border-l border-border bg-card overflow-y-auto shrink-0">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg ${opt?.bg || "bg-muted"} flex items-center justify-center`}>
            <Icon className={`w-3.5 h-3.5 ${opt?.color || "text-muted-foreground"}`} />
          </div>
          <span className="text-sm font-semibold">{opt?.label || action.actionType}</span>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted"><XCircle className="w-4 h-4 text-muted-foreground" /></button>
      </div>

      <div className="p-4 space-y-4">
        {/* Name */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Action Name</label>
          <input
            value={action.name}
            onChange={(e) => onUpdate(action.id, { name: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
          />
        </div>

        {/* Delay from last */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Delay from last action (days)</label>
          <input
            type="number"
            min={0}
            value={action.delayDays === 0 ? "" : action.delayDays}
            onChange={(e) => {
              const raw = e.target.value;
              onUpdate(action.id, { delayDays: raw === "" ? 0 : parseInt(raw) || 0 });
            }}
            onBlur={(e) => {
              if (e.target.value === "") onUpdate(action.id, { delayDays: 0 });
            }}
            className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
            placeholder="0"
          />
          <p className="text-[10px] text-muted-foreground mt-1">0 = runs immediately after previous action</p>
        </div>

        {/* ── Send Email ── */}
        {(action.actionType === "auto_email" || action.actionType === "email") && (
          <>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-muted-foreground">Email Template</label>
                <button
                  onClick={() => setShowCreateTemplate(!showCreateTemplate)}
                  className="text-[10px] font-semibold text-primary hover:text-primary/80 flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  {showCreateTemplate ? "Cancel" : "New Template"}
                </button>
              </div>

              {showCreateTemplate ? (
                <div className="space-y-2 p-3 rounded-lg border border-primary/20 bg-primary/5">
                  <input
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Template name…"
                  />
                  <input
                    value={newTemplateSubject}
                    onChange={(e) => setNewTemplateSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    placeholder="Subject line…"
                  />
                  <RichTextEditor
                    content={newTemplateBody}
                    onChange={setNewTemplateBody}
                    placeholder="Email body…"
                    tokens={EMAIL_TOKENS}
                    compact
                  />
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={handleCreateTemplate}
                    disabled={!newTemplateName.trim() || savingTemplate}
                  >
                    {savingTemplate ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Save className="w-3.5 h-3.5 mr-1" />}
                    Save Template
                  </Button>
                </div>
              ) : loadingTemplates ? (
                <p className="text-xs text-muted-foreground">Loading templates…</p>
              ) : templates.length === 0 ? (
                <p className="text-xs text-muted-foreground">No templates yet — click "New Template" above to create one.</p>
              ) : (
                <select
                  value={action.config?.templateId || ""}
                  onChange={(e) => {
                    const tpl = templates.find(t => t.id === e.target.value);
                    onUpdate(action.id, {
                      config: {
                        ...action.config,
                        templateId: e.target.value,
                        templateName: tpl?.name || "",
                        subject: tpl?.subject || action.config?.subject || "",
                      },
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                >
                  <option value="">Select a template…</option>
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name}{t.subject ? ` — ${t.subject}` : ""}</option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Subject Override</label>
              <input
                value={action.config?.subject || ""}
                onChange={(e) => onUpdate(action.id, { config: { ...action.config, subject: e.target.value } })}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                placeholder="Leave blank to use template subject…"
              />
            </div>
          </>
        )}

        {/* ── Send SMS ── */}
        {(action.actionType === "auto_sms" || action.actionType === "sms") && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Message</label>
              <span className={`text-[10px] font-mono ${smsLength > 160 ? "text-amber-600" : "text-muted-foreground"}`}>
                {smsLength}/160 · {smsSegments} segment{smsSegments !== 1 ? "s" : ""}
              </span>
            </div>
            <textarea
              ref={smsRef}
              value={smsMessage}
              onChange={(e) => onUpdate(action.id, { config: { ...action.config, message: e.target.value } })}
              rows={4}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
              placeholder="SMS message…"
            />
            <div>
              <p className="text-[10px] font-medium text-muted-foreground mb-1">Insert Token</p>
              <div className="flex flex-wrap gap-1">
                {EMAIL_TOKENS.map(t => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => insertSmsToken(t.token)}
                    className="px-2 py-0.5 text-[10px] font-medium rounded-md border border-border bg-muted/50 hover:bg-primary/10 hover:border-primary/30 hover:text-primary transition-colors"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {action.actionType === "webhook" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Webhook URL</label>
            <input
              value={action.config?.url || ""}
              onChange={(e) => onUpdate(action.id, { config: { ...action.config, url: e.target.value } })}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
              placeholder="https://…"
            />
          </div>
        )}

        {action.actionType === "send_push" && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Title</label>
              <input
                value={action.config?.title || ""}
                onChange={(e) => onUpdate(action.id, { config: { ...action.config, title: e.target.value } })}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                placeholder="Notification title…"
                maxLength={65}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Body</label>
              <textarea
                value={action.config?.body || ""}
                onChange={(e) => onUpdate(action.id, { config: { ...action.config, body: e.target.value } })}
                rows={3}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
                placeholder="Notification body…"
                maxLength={240}
              />
            </div>
          </>
        )}

        {action.actionType === "add_note" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Note Content</label>
            <textarea
              value={action.config?.note || ""}
              onChange={(e) => onUpdate(action.id, { config: { ...action.config, note: e.target.value } })}
              rows={4}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
              placeholder="Note content…"
            />
          </div>
        )}

        {action.actionType === "delay" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Wait Time</label>
            <p className="text-xs text-muted-foreground">Use the delay field above to set how many days to wait before proceeding.</p>
          </div>
        )}

        {action.actionType === "todo" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Task Description</label>
            <textarea
              value={action.config?.description || ""}
              onChange={(e) => onUpdate(action.id, { config: { ...action.config, description: e.target.value } })}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
              placeholder="What should be done…"
            />
          </div>
        )}

        {/* Delete */}
        <div className="pt-4 border-t border-border">
          <Button variant="destructive" size="sm" className="w-full" onClick={() => onDelete(action.id)}>
            Delete Action
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Main FolderCanvasView ──
interface FolderCanvasViewProps {
  folderId: string;
  folderName: string;
  actions: FolderAction[];
  onActionsChange: (folderId: string, actions: FolderAction[]) => void;
  onBack: () => void;
  /** stepCounts keyed by flow_steps.id */
  stepCounts?: Record<string, { scheduled: number; completed: number; failed: number; skipped: number }>;
  /** Map: canvas_action_id (folderId::actionId) → flow_steps.id */
  actionStepIdMap?: Record<string, string>;
  /** Map: flow_steps.id → most recent error_message */
  stepLastErrors?: Record<string, string | null>;
}

const NODE_SPACING = 300;
const NODE_Y = 200;

export default function FolderCanvasView({ folderId, folderName, actions, onActionsChange, onBack, stepCounts, actionStepIdMap, stepLastErrors }: FolderCanvasViewProps) {
  const { orgId } = useOrgId();
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);

  // Build nodes & edges from actions
  const buildNodesEdges = useCallback((acts: FolderAction[]) => {
    const nodes: Node[] = [
      {
        id: "start",
        type: "startNode",
        position: { x: 50, y: NODE_Y },
        data: {},
        draggable: true,
      },
    ];
    const edges: any[] = [];

    let cumulativeDay = 0;
    acts.forEach((action, index) => {
      cumulativeDay += action.delayDays;
      const nodeId = `action-${action.id}`;
      const canvasActionId = `${folderId}::${action.id}`;
      const stepId = actionStepIdMap?.[canvasActionId];
      const stats = stepId ? stepCounts?.[stepId] : undefined;
      const lastError = stepId ? stepLastErrors?.[stepId] : undefined;
      nodes.push({
        id: nodeId,
        type: "folderActionNode",
        position: { x: 50 + (index + 1) * NODE_SPACING, y: NODE_Y },
        data: { action, cumulativeDay, stats, lastError },
        draggable: true,
      });

      const sourceId = index === 0 ? "start" : `action-${acts[index - 1].id}`;
      edges.push({
        id: `edge-${sourceId}-${nodeId}`,
        source: sourceId,
        target: nodeId,
        sourceHandle: "right",
        targetHandle: "left",
        animated: true,
        style: { stroke: "hsl(217, 91%, 60%)", strokeWidth: 2 },
      });
    });

    return { nodes, edges };
  }, [folderId, stepCounts, actionStepIdMap, stepLastErrors]);

  const { nodes: initNodes, edges: initEdges } = useMemo(() => buildNodesEdges(actions), []);
  const [nodes, setNodes, onNodesChange] = useNodesState(initNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initEdges);

  // Rebuild nodes/edges when actions or stats change
  useEffect(() => {
    const { nodes: newNodes, edges: newEdges } = buildNodesEdges(actions);
    // Preserve dragged positions
    const posMap = new Map(nodes.map(n => [n.id, n.position]));
    setNodes(newNodes.map(n => ({
      ...n,
      position: posMap.get(n.id) || n.position,
    })));
    setEdges(newEdges);
  }, [actions, stepCounts, actionStepIdMap, stepLastErrors]);

  const nodeTypes = useMemo(() => ({
    startNode: StartNode,
    folderActionNode: FolderActionNode,
  }), []);

  const onConnect: OnConnect = useCallback((connection) => {
    setEdges(eds => addEdge({
      ...connection,
      animated: true,
      style: { stroke: "hsl(217, 91%, 60%)", strokeWidth: 2 },
    }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.id === "start") return;
    const actionId = node.id.replace("action-", "");
    setSelectedActionId(actionId);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedActionId(null);
  }, []);

  const addAction = (actionType: string) => {
    const opt = ACTION_OPTIONS.find(a => a.value === actionType);
    const newAction: FolderAction = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actionType,
      name: opt?.label || "Untitled Action",
      delayDays: 0,
      config: {},
    };
    onActionsChange(folderId, [...actions, newAction]);
  };

  const updateAction = (actionId: string, updates: Partial<FolderAction>) => {
    onActionsChange(folderId, actions.map(a => a.id === actionId ? { ...a, ...updates } : a));
  };

  const deleteAction = (actionId: string) => {
    onActionsChange(folderId, actions.filter(a => a.id !== actionId));
    if (selectedActionId === actionId) setSelectedActionId(null);
  };

  const selectedAction = actions.find(a => a.id === selectedActionId);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    const actionType = event.dataTransfer.getData("application/folder-action");
    if (!actionType) return;
    addAction(actionType);
  }, [actions, folderId]);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left sidebar: available actions */}
      <div className="w-[220px] border-r border-border bg-card overflow-y-auto shrink-0">
        <div className="p-3 border-b border-border">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 text-muted-foreground hover:text-foreground w-full justify-start mb-2">
            <ArrowLeft className="w-4 h-4" />
            Back to Canvas
          </Button>
          <div className="flex items-center gap-2 px-1">
            <div className="w-6 h-6 rounded bg-blue-500/15 flex items-center justify-center">
              <Play className="w-3 h-3 text-blue-600 ml-0.5" fill="currentColor" />
            </div>
            <span className="text-sm font-semibold text-foreground truncate">{folderName}</span>
          </div>
        </div>

        <div className="p-2">
          <p className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Actions</p>
          <div className="space-y-0.5">
            {ACTION_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/folder-action", opt.value);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => addAction(opt.value)}
                  className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg hover:bg-muted/80 transition-colors text-left group"
                >
                  <div className={`w-7 h-7 rounded-lg ${opt.bg} flex items-center justify-center shrink-0`}>
                    <Icon className={`w-3.5 h-3.5 ${opt.color}`} />
                  </div>
                  <span className="text-xs font-medium text-foreground">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Center: ReactFlow canvas */}
      <div className="flex-1 relative">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onDrop={onDrop}
          onDragOver={onDragOver}
          nodeTypes={nodeTypes}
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

      {/* Right: action config panel */}
      {selectedAction && (
        <ActionConfigSidebar
          action={selectedAction}
          onUpdate={updateAction}
          onDelete={deleteAction}
          onClose={() => setSelectedActionId(null)}
          orgId={orgId}
        />
      )}
    </div>
  );
}
