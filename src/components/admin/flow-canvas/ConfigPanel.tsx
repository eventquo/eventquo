import { useState } from "react";
import { X, Trash2, Loader2, Layers, AlertCircle, Zap, Clock, CalendarIcon, GitBranch, LayoutTemplate, PenLine, Search } from "lucide-react";
import {
  Mail, Phone, MessageSquare, CheckSquare, Webhook, Send, UserCog, Tag as TagIcon
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import FlowTriggerPicker from "@/components/admin/FlowTriggerPicker";
import { getTriggerDef } from "@/lib/flow-triggers";
import StepFilterEditor, { type StepConditions } from "@/components/admin/StepFilterEditor";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { Plus } from "lucide-react";
import { useTodoLists } from "@/hooks/useTodoLists";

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

interface FlowData {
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

const ACTION_LABELS: Record<string, string> = {
  delay: "Delay / Wait",
  auto_email: "Send Email",
  email: "Send Email",
  sms: "Send Message",
  auto_sms: "Send Message",
  phone: "Phone Call",
  todo: "To Do",
  webhook: "Webhook",
  update_contact: "Update Contact",
  add_tag: "Add Tag",
  remove_tag: "Remove Tag",
  change_lead_type: "Change Lead Type",
  change_pipeline_stage: "Change Pipeline Stage",
  send_push: "Push Notification",
  assign_member: "Assign Team Member",
  add_note: "Add Note",
  create_event: "Create Event",
  send_booking_link: "Send Booking Link",
};

const TODO_PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const TODO_TASK_TYPES = [
  { value: "phone_call", label: "Phone Call" },
  { value: "email", label: "Email" },
  { value: "todo", label: "To Do" },
  { value: "sms", label: "Message" },
];

const PUSH_TITLE_LIMIT = 65;
const PUSH_BODY_LIMIT = 240;

interface ConfigPanelProps {
  selectedNodeId: string | null;
  selectedEdgeId?: string | null;
  edgeFilters?: Record<string, any>;
  onUpdateEdgeFilter?: (edgeId: string, conditions: any) => void;
  copiedFilter?: any;
  onCopyFilter?: (conditions: any) => void;
  onPasteFilter?: (edgeId: string) => void;
  flow: FlowData;
  steps: FlowStep[];
  tags: { id: string; name: string; color: string; group_id?: string | null }[];
  tagGroups: { id: string; name: string; color: string }[];
  orgClientTypes: { value: string; label: string }[];
  pipelineStages: { id: string; name: string; color: string; client_type_key: string }[];
  staffMembers: { id: string; name: string }[];
  orgForms: { id: string; name: string }[];
  customDateFields: { id: string; field_name: string; entity_type: string }[];
  templates: { id: string; name: string; body: string }[];
  hasConnectedInbox: boolean;
  emailMode: Record<string, "template" | "custom">;
  setEmailMode: (val: Record<string, "template" | "custom">) => void;
  stopTagIds: string[];
  stopClientTypes: string[];
  saving: boolean;
  onFlowChange: (flow: FlowData) => void;
  onUpdateStep: (stepId: string, updates: Partial<FlowStep>) => void;
  onDeleteStep: (stepId: string) => void;
  onSaveFlow: () => void;
  onToggleStopTag: (tagId: string) => void;
  onToggleStopClientType: (type: string) => void;
  onClose: () => void;
}

/* Helper: get step conditions safely */
const getStepCond = (step: FlowStep): Record<string, any> => (step.conditions as any) || {};

const MergeTagButton = ({ onInsert }: { onInsert: (token: string) => void }) => (
  <div className="flex flex-wrap gap-1 mt-1">
    {EMAIL_TOKENS.map(t => (
      <button
        key={t.token}
        type="button"
        onClick={() => onInsert(t.token)}
        className="px-1.5 py-0.5 rounded text-[10px] bg-muted hover:bg-accent/20 text-muted-foreground border border-border transition-colors"
      >
        {t.label}
      </button>
    ))}
  </div>
);

const ConfigPanel = (props: ConfigPanelProps) => {
  const {
    selectedNodeId, selectedEdgeId, edgeFilters, onUpdateEdgeFilter,
    copiedFilter, onCopyFilter, onPasteFilter, flow, steps, tags, tagGroups,
    orgClientTypes, pipelineStages, staffMembers, orgForms, customDateFields,
    templates, hasConnectedInbox, emailMode, setEmailMode, stopTagIds,
    stopClientTypes, saving, onFlowChange, onUpdateStep, onDeleteStep,
    onSaveFlow, onToggleStopTag, onToggleStopClientType, onClose,
  } = props;

  const [stopTagSearch, setStopTagSearch] = useState("");
  const [removeTagSearch, setRemoveTagSearch] = useState("");
  const { lists: todoLists } = useTodoLists();
  const isEdgeSelected = !!selectedEdgeId && !selectedNodeId;
  if (!selectedNodeId && !selectedEdgeId) return null;

  const isTrigger = selectedNodeId === "trigger";
  const stepId = selectedNodeId?.startsWith("step-") ? selectedNodeId.slice(5) : null;
  const step = stepId ? steps.find(s => s.id === stepId) : null;
  const isRouter = step?.action_type === "router";

  const edgeConditions = isEdgeSelected && selectedEdgeId ? (edgeFilters?.[selectedEdgeId] || null) : null;

  const isLive = flow.status === "live";

  /* Helper to update conditions object inside a step */
  const updateStepCond = (s: FlowStep, key: string, value: any) => {
    onUpdateStep(s.id, { conditions: { ...getStepCond(s), [key]: value } as any });
  };

  /* Filtered action labels for dropdown - remove email/sms task types */
  const filteredActionLabels = Object.entries(ACTION_LABELS).filter(([key]) => key !== "email" && key !== "sms");

  return (
    <div className="w-[520px] border-l border-border bg-card flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <p className="text-sm font-semibold text-foreground">
          {isEdgeSelected
            ? "Flow Filter"
            : isTrigger
              ? "Trigger Configuration"
              : isRouter
                ? "Router"
                : step
                  ? `Step: ${step.name || "Untitled"}`
                  : "Configuration"}
        </p>
        <button onClick={onClose} className="p-1 rounded-md hover:bg-muted transition-colors">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      {/* Body */}
      <div className={cn("flex-1 overflow-y-auto px-4 py-4 space-y-4", isLive && "opacity-60 pointer-events-none select-none")}>
        {/* ── Flow Filter Mode ── */}
        {isEdgeSelected && selectedEdgeId && (
          <>
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Configure conditions for this connection. Only contacts matching these filters will pass through.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {edgeConditions?.filters?.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1.5"
                  onClick={() => onCopyFilter?.(edgeConditions)}
                >
                  <Layers className="w-3 h-3" />
                  Copy Filter
                </Button>
              )}
              {copiedFilter?.filters?.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1.5 border-primary/40 text-primary hover:bg-primary/10"
                  onClick={() => onPasteFilter?.(selectedEdgeId)}
                >
                  <Layers className="w-3 h-3" />
                  Paste Filter
                </Button>
              )}
            </div>

            <StepFilterEditor
              conditions={edgeConditions as StepConditions | null}
              onChange={(c) => onUpdateEdgeFilter?.(selectedEdgeId, c)}
              tags={tags}
              contactTypes={orgClientTypes}
              forms={orgForms}
            />
          </>
        )}

        {/* ── Router Node Config ── */}
        {isRouter && step && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Router Name</label>
              <Input
                value={step.name}
                onChange={(e) => onUpdateStep(step.id, { name: e.target.value })}
                placeholder="Router name…"
                className="h-9 text-sm"
              />
            </div>
            <div className="p-3 rounded-lg bg-muted/50 border border-dashed border-border">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Connect this Router to multiple action nodes to create branches. Click the <strong>Filter</strong> badge on each connecting line to set branch conditions.
              </p>
            </div>
            <div className="pt-2 border-t border-border">
              <Button
                variant="destructive"
                size="sm"
                onClick={() => onDeleteStep(step.id)}
                className="w-full gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Router
              </Button>
            </div>
          </div>
        )}

        {isTrigger && (
          <>
            {/* Flow name + description */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Flow Name</label>
                <Input
                  value={flow.name}
                  onChange={(e) => onFlowChange({ ...flow, name: e.target.value })}
                  placeholder="Flow name…"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</label>
                <Input
                  value={flow.description || ""}
                  onChange={(e) => onFlowChange({ ...flow, description: e.target.value })}
                  placeholder="Add a description…"
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* Trigger Picker */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Trigger</label>
              <FlowTriggerPicker
                triggerValue={flow.trigger_type || `${flow.trigger_entity}_${flow.trigger_event}`}
                conditions={flow.conditions || {}}
                onTriggerChange={(v) => {
                  const def = getTriggerDef(v);
                  const entity = def?.entity || "contact";
                  const event = def?.dbEvent || v;
                  onFlowChange({
                    ...flow,
                    trigger_type: v,
                    trigger_entity: entity,
                    trigger_event: event,
                  });
                }}
                onConditionChange={(c) => onFlowChange({ ...flow, conditions: c })}
                tags={tags}
                tagGroups={tagGroups}
                leadTypes={orgClientTypes}
                pipelineStages={pipelineStages}
                staffMembers={staffMembers}
                forms={orgForms}
                customDateFields={customDateFields}
              />
            </div>

            {/* Stop Conditions */}
            <div className="space-y-3 pt-3 border-t border-border">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Stop Conditions</p>

              {/* Stop by Tag */}
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Tag is added</p>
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
                        <button onClick={() => onToggleStopTag(id)} className="hover:text-destructive transition-colors ml-0.5">
                          <X className="w-3 h-3" />
                        </button>
                      </Badge>
                    );
                  })}
                </div>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search tags…"
                    value={stopTagSearch}
                    onChange={(e) => setStopTagSearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                {stopTagSearch.trim() && (
                  <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto p-1.5 rounded-lg border border-border bg-background">
                    {tags
                      .filter(t => !stopTagIds.includes(t.id) && t.name.toLowerCase().includes(stopTagSearch.toLowerCase()))
                      .map(tag => (
                        <button
                          key={tag.id}
                          onClick={() => { onToggleStopTag(tag.id); setStopTagSearch(""); }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border border-border bg-background hover:border-primary/60 hover:bg-primary/5 transition-all"
                        >
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                          {tag.name}
                          <Plus className="w-2.5 h-2.5 text-muted-foreground" />
                        </button>
                      ))}
                    {tags.filter(t => !stopTagIds.includes(t.id) && t.name.toLowerCase().includes(stopTagSearch.toLowerCase())).length === 0 && (
                      <span className="text-xs text-muted-foreground px-1 py-0.5">No matching tags</span>
                    )}
                  </div>
                )}
              </div>

              {/* Stop by Lead Status */}
              <div className="space-y-1.5 pt-2 border-t border-border">
                <p className="text-[11px] text-muted-foreground">Lead status changes to</p>
                <div className="flex flex-wrap gap-1">
                  {orgClientTypes.map(status => {
                    const isSelected = stopClientTypes.includes(status.value);
                    return (
                      <button
                        key={status.value}
                        onClick={() => onToggleStopClientType(status.value)}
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
          </>
        )}

        {step && !isRouter && (
          <>
            {/* Step basic fields */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Step Name</label>
                <Input
                  value={step.name}
                  onChange={(e) => onUpdateStep(step.id, { name: e.target.value })}
                  placeholder="Step name"
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Action Type</label>
                <Select value={step.action_type} onValueChange={(v) => onUpdateStep(step.id, { action_type: v })}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredActionLabels
                      .filter(([value]) => value !== "auto_email" || hasConnectedInbox)
                      .map(([value, label]) => (
                        <SelectItem key={value} value={value}>{label}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Schedule */}
            <div className="space-y-3">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">When to Run</label>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border w-fit">
                <button
                  type="button"
                  onClick={() => onUpdateStep(step.id, { schedule_type: "delay" })}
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
                  onClick={() => onUpdateStep(step.id, { schedule_type: "specific_date" })}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                    step.schedule_type === "specific_date"
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <CalendarIcon className="w-3 h-3" /> Specific Date
                </button>
              </div>

              {(step.schedule_type || "delay") === "delay" ? (
                <div className="flex items-end gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground">Delay (days)</label>
                    <Input
                      type="number"
                      min={0}
                      value={step.delay_days}
                      onChange={(e) => onUpdateStep(step.id, { delay_days: parseInt(e.target.value) || 0 })}
                      className="h-9 w-20 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground">Time</label>
                    <Input
                      type="time"
                      value={step.delay_time?.slice(0, 5) || "09:00"}
                      onChange={(e) => onUpdateStep(step.id, { delay_time: e.target.value + ":00" })}
                      className="h-9 w-28 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">Date & Time</label>
                  <Input
                    type="datetime-local"
                    value={step.scheduled_date ? new Date(step.scheduled_date).toISOString().slice(0, 16) : ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdateStep(step.id, { scheduled_date: val ? new Date(val).toISOString() : null });
                    }}
                    className="h-9 text-sm"
                  />
                </div>
              )}
            </div>

            {/* Delay-specific config */}
            {step.action_type === "delay" && (
              <div className="space-y-3">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Delay Type</label>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border w-fit">
                  <button
                    type="button"
                    onClick={() => onUpdateStep(step.id, { schedule_type: "delay" })}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                      (step.schedule_type || "delay") === "delay"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Clock className="w-3 h-3" /> Wait Days
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateStep(step.id, { schedule_type: "specific_date" })}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                      step.schedule_type === "specific_date"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <CalendarIcon className="w-3 h-3" /> Specific Date
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateStep(step.id, { schedule_type: "dynamic_date" })}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                      step.schedule_type === "dynamic_date"
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Zap className="w-3 h-3" /> Dynamic
                  </button>
                </div>

                {(step.schedule_type || "delay") === "delay" && (
                  <div className="flex items-end gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs text-muted-foreground">Wait (days)</label>
                      <Input
                        type="number"
                        min={0}
                        value={step.delay_days}
                        onChange={(e) => onUpdateStep(step.id, { delay_days: parseInt(e.target.value) || 0 })}
                        className="h-9 w-20 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs text-muted-foreground">Resume at</label>
                      <Input
                        type="time"
                        value={step.delay_time?.slice(0, 5) || "09:00"}
                        onChange={(e) => onUpdateStep(step.id, { delay_time: e.target.value + ":00" })}
                        className="h-9 w-28 text-sm"
                      />
                    </div>
                  </div>
                )}

                {step.schedule_type === "specific_date" && (
                  <div className="space-y-1.5">
                    <label className="text-xs text-muted-foreground">Wait until date & time</label>
                    <Input
                      type="datetime-local"
                      value={step.scheduled_date ? new Date(step.scheduled_date).toISOString().slice(0, 16) : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateStep(step.id, { scheduled_date: val ? new Date(val).toISOString() : null });
                      }}
                      className="h-9 text-sm"
                    />
                  </div>
                )}

                {step.schedule_type === "dynamic_date" && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs text-muted-foreground">Date field</label>
                      <Select
                        value={getStepCond(step).dynamic_date_field || ""}
                        onValueChange={(v) => updateStepCond(step, "dynamic_date_field", v)}
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Select a date field…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="event_date">Event Date</SelectItem>
                          <SelectItem value="created_at">Created Date</SelectItem>
                          {customDateFields.map(f => (
                            <SelectItem key={f.id} value={f.id}>{f.field_name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-end gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs text-muted-foreground">Offset (days)</label>
                        <Input
                          type="number"
                          value={getStepCond(step).dynamic_offset_days ?? 0}
                          onChange={(e) => updateStepCond(step, "dynamic_offset_days", parseInt(e.target.value) || 0)}
                          className="h-9 w-20 text-sm"
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs text-muted-foreground">Direction</label>
                        <Select
                          value={getStepCond(step).dynamic_offset_direction || "before"}
                          onValueChange={(v) => updateStepCond(step, "dynamic_offset_direction", v)}
                        >
                          <SelectTrigger className="h-9 w-24 text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="before">Before</SelectItem>
                            <SelectItem value="after">After</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs text-muted-foreground">At time</label>
                        <Input
                          type="time"
                          value={step.delay_time?.slice(0, 5) || "09:00"}
                          onChange={(e) => onUpdateStep(step.id, { delay_time: e.target.value + ":00" })}
                          className="h-9 w-28 text-sm"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground italic">
                      e.g. "3 days before Event Date at 9:00 AM"
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ── Send Email (auto_email) ── */}
            {(step.action_type === "email" || step.action_type === "auto_email") && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subject</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="Subject line…"
                    className="h-9 text-sm"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { subject: (step.subject || "") + token })} />
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Body</label>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border">
                    <button
                      type="button"
                      onClick={() => setEmailMode({ ...emailMode, [step.id]: "template" })}
                      className={cn(
                        "flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all",
                        (emailMode[step.id] || "template") === "template" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
                      )}
                    >
                      <LayoutTemplate className="w-3 h-3" /> Template
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailMode({ ...emailMode, [step.id]: "custom" })}
                      className={cn(
                        "flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all",
                        emailMode[step.id] === "custom" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
                      )}
                    >
                      <PenLine className="w-3 h-3" /> Custom
                    </button>
                  </div>
                </div>
                {(emailMode[step.id] || "template") === "template" ? (
                  <div className="space-y-2">
                    {templates.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic p-3 border border-dashed rounded-lg text-center">
                        No templates found.
                      </p>
                    ) : (
                      <Select
                        onValueChange={(templateId) => {
                          const t = templates.find(t => t.id === templateId);
                          if (t) onUpdateStep(step.id, { body: t.body });
                        }}
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Choose template…" />
                        </SelectTrigger>
                        <SelectContent>
                          {templates.map(t => (
                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {step.body && (
                      <div
                        className="rounded-lg border bg-background p-3 text-sm text-muted-foreground prose prose-sm max-w-none line-clamp-4"
                        dangerouslySetInnerHTML={{ __html: step.body }}
                      />
                    )}
                  </div>
                ) : (
                  <RichTextEditor
                    content={step.body || ""}
                    onChange={(html) => onUpdateStep(step.id, { body: html })}
                    placeholder="Write your email body…"
                    tokens={EMAIL_TOKENS}
                    onInsertToken={(token) => {
                      onUpdateStep(step.id, { body: (step.body || "") + token });
                    }}
                    compact
                  />
                )}
              </div>
            )}

            {/* ── Send SMS (auto_sms) ── */}
            {(step.action_type === "sms" || step.action_type === "auto_sms") && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subject</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="Subject line…"
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Message</label>
                  <Textarea
                    value={step.body || ""}
                    onChange={(e) => onUpdateStep(step.id, { body: e.target.value })}
                    placeholder="Message body…"
                    rows={4}
                    className="text-sm resize-none"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { body: (step.body || "") + token })} />
                </div>
              </div>
            )}

            {/* ── Phone Call ── */}
            {step.action_type === "phone" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Call Script / Notes</label>
                <Textarea
                  value={step.body || ""}
                  onChange={(e) => onUpdateStep(step.id, { body: e.target.value })}
                  placeholder="What to say…"
                  rows={3}
                  className="text-sm resize-none"
                />
              </div>
            )}

            {/* ── To Do ── */}
            {step.action_type === "todo" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Task Title</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="e.g. Follow up with {{first_name}}…"
                    className="h-9 text-sm"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { subject: (step.subject || "") + token })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Task Description</label>
                  <Textarea
                    value={step.body || ""}
                    onChange={(e) => onUpdateStep(step.id, { body: e.target.value })}
                    placeholder="Detailed instructions…"
                    rows={3}
                    className="text-sm resize-none"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { body: (step.body || "") + token })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Task Type</label>
                  <Select
                    value={getStepCond(step).task_type || "todo"}
                    onValueChange={(v) => updateStepCond(step, "task_type", v)}
                  >
                    <SelectTrigger className="h-9 text-sm w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TODO_TASK_TYPES.map(t => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">List</label>
                  <Select
                    value={getStepCond(step).list_id || "__general__"}
                    onValueChange={(v) => updateStepCond(step, "list_id", v === "__general__" ? null : v)}
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="General" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__general__">General (default)</SelectItem>
                      {todoLists.filter(l => l.system_key !== "general").map(l => (
                        <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">If no list is chosen, tasks land in General.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Priority</label>
                  <Select
                    value={getStepCond(step).priority || flow.conditions?.[`step_${step.id}_priority`] || "medium"}
                    onValueChange={(v) => updateStepCond(step, "priority", v)}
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
                <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/30">
                  <Switch
                    id={`batch-${step.id}`}
                    checked={!step.is_batch}
                    onCheckedChange={(checked) => onUpdateStep(step.id, { is_batch: !checked })}
                  />
                  <div className="flex-1">
                    <label htmlFor={`batch-${step.id}`} className="text-sm font-medium cursor-pointer flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-orange-500" />
                      Explode Batch
                    </label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {step.is_batch
                        ? "Single batch step. Enable to create one To Do per contact."
                        : "Each enrolled contact gets their own individual To Do."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ── Webhook ── */}
            {step.action_type === "webhook" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Webhook URL</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="https://your-service.com/webhook"
                    className="h-9 text-sm font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Headers (JSON)</label>
                  <Textarea
                    value={step.body || ""}
                    onChange={(e) => onUpdateStep(step.id, { body: e.target.value })}
                    placeholder='{"Authorization": "Bearer xxx"}'
                    rows={2}
                    className="text-sm resize-none font-mono"
                  />
                </div>
              </div>
            )}

            {/* ── Update Contact ── */}
            {step.action_type === "update_contact" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Field</label>
                  <Select value={step.subject || "client_type"} onValueChange={(v) => onUpdateStep(step.id, { subject: v })}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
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
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Value</label>
                  {step.subject === "client_type" ? (
                    <Select value={step.body || ""} onValueChange={(v) => onUpdateStep(step.id, { body: v })}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select status…" /></SelectTrigger>
                      <SelectContent>
                        {orgClientTypes.map(s => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={step.body || ""}
                      onChange={(e) => onUpdateStep(step.id, { body: e.target.value })}
                      placeholder="New value…"
                      className="h-9 text-sm"
                    />
                  )}
                </div>
              </div>
            )}

            {/* ── Add Tag ── */}
            {step.action_type === "add_tag" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Tag to Add</label>
                  <Select value={step.subject || ""} onValueChange={(v) => onUpdateStep(step.id, { subject: v })}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select a tag…" /></SelectTrigger>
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
                  {step.subject && (() => {
                    const tag = tags.find(t => t.id === step.subject);
                    return tag ? (
                      <Badge variant="secondary" className="text-xs gap-1.5 mt-1">
                        <div className="w-2 h-2 rounded-full" style={{ background: tag.color }} />
                        {tag.name}
                      </Badge>
                    ) : null;
                  })()}
                </div>
              </div>
            )}

            {/* ── Remove Tag ── */}
            {step.action_type === "remove_tag" && (() => {
              const selectedRemoveTagIds: string[] = getStepCond(step).remove_tag_ids || (step.subject ? [step.subject] : []);
              return (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Tags to Remove</label>
                    <div className="flex flex-wrap gap-1.5 min-h-[32px] p-2 rounded-lg border border-dashed bg-muted/30 items-center">
                      {selectedRemoveTagIds.length === 0 && (
                        <span className="text-xs text-muted-foreground">No tags selected</span>
                      )}
                      {selectedRemoveTagIds.map(id => {
                        const tag = tags.find(t => t.id === id);
                        if (!tag) return null;
                        return (
                          <Badge key={id} variant="secondary" className="gap-1.5 pr-1 text-[11px]">
                            <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                            {tag.name}
                            <button
                              onClick={() => updateStepCond(step, "remove_tag_ids", selectedRemoveTagIds.filter(tid => tid !== id))}
                              className="hover:text-destructive transition-colors ml-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search tags…"
                        value={removeTagSearch}
                        onChange={(e) => setRemoveTagSearch(e.target.value)}
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                    {removeTagSearch.trim() && (
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto p-1.5 rounded-lg border border-border bg-background">
                        {tags
                          .filter(t => !selectedRemoveTagIds.includes(t.id) && t.name.toLowerCase().includes(removeTagSearch.toLowerCase()))
                          .map(tag => (
                            <button
                              key={tag.id}
                              onClick={() => {
                                updateStepCond(step, "remove_tag_ids", [...selectedRemoveTagIds, tag.id]);
                                setRemoveTagSearch("");
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border border-border bg-background hover:border-primary/60 hover:bg-primary/5 transition-all"
                            >
                              <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                              {tag.name}
                              <Plus className="w-2.5 h-2.5 text-muted-foreground" />
                            </button>
                          ))}
                        {tags.filter(t => !selectedRemoveTagIds.includes(t.id) && t.name.toLowerCase().includes(removeTagSearch.toLowerCase())).length === 0 && (
                          <span className="text-xs text-muted-foreground px-1 py-0.5">No matching tags</span>
                        )}
                      </div>
                    )}
                    {!removeTagSearch.trim() && tags.filter(t => !selectedRemoveTagIds.includes(t.id)).length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                        {tags.filter(t => !selectedRemoveTagIds.includes(t.id)).map(tag => (
                          <button
                            key={tag.id}
                            onClick={() => updateStepCond(step, "remove_tag_ids", [...selectedRemoveTagIds, tag.id])}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border border-border bg-background hover:border-primary/60 hover:bg-primary/5 transition-all"
                          >
                            <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                            {tag.name}
                            <Plus className="w-2.5 h-2.5 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ── Change Lead Type ── */}
            {step.action_type === "change_lead_type" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">New Lead Type</label>
                  <Select
                    value={getStepCond(step).lead_type || step.body || ""}
                    onValueChange={(v) => {
                      updateStepCond(step, "lead_type", v);
                      onUpdateStep(step.id, { body: v });
                    }}
                  >
                    <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select lead type…" /></SelectTrigger>
                    <SelectContent>
                      {orgClientTypes.map(lt => (
                        <SelectItem key={lt.value} value={lt.value}>{lt.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* ── Change Pipeline Stage ── */}
            {step.action_type === "change_pipeline_stage" && (() => {
              const selectedLeadType = getStepCond(step).pipeline_lead_type || "";
              const filteredStages = pipelineStages.filter(s => s.client_type_key === selectedLeadType);
              return (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Lead Type</label>
                    <Select
                      value={selectedLeadType}
                      onValueChange={(v) => {
                        onUpdateStep(step.id, { conditions: { ...getStepCond(step), pipeline_lead_type: v, pipeline_stage_id: "" } as any });
                      }}
                    >
                      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select lead type first…" /></SelectTrigger>
                      <SelectContent>
                        {orgClientTypes.map(lt => (
                          <SelectItem key={lt.value} value={lt.value}>{lt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Pipeline Stage</label>
                    <Select
                      value={getStepCond(step).pipeline_stage_id || step.subject || ""}
                      onValueChange={(v) => {
                        updateStepCond(step, "pipeline_stage_id", v);
                        onUpdateStep(step.id, { subject: v });
                      }}
                      disabled={!selectedLeadType}
                    >
                      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder={selectedLeadType ? "Select stage…" : "Select lead type first"} /></SelectTrigger>
                      <SelectContent>
                        {filteredStages.map(stage => (
                          <SelectItem key={stage.id} value={stage.id}>
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full" style={{ background: stage.color }} />
                              {stage.name}
                            </div>
                          </SelectItem>
                        ))}
                        {filteredStages.length === 0 && (
                          <SelectItem value="__none" disabled>No stages for this lead type</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-[10px] text-muted-foreground italic">
                    The current date will be stamped on the contact's pipeline stage when this step executes.
                  </p>
                </div>
              );
            })()}

            {/* ── Push Notification ── */}
            {step.action_type === "send_push" && (() => {
              const pushTitle = getStepCond(step).push_title || "";
              const pushBody = getStepCond(step).push_body || "";
              return (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notification Title</label>
                      <span className={cn("text-[10px]", pushTitle.length > PUSH_TITLE_LIMIT ? "text-destructive font-medium" : "text-muted-foreground")}>
                        {pushTitle.length}/{PUSH_TITLE_LIMIT}
                      </span>
                    </div>
                    <Input
                      value={pushTitle}
                      onChange={(e) => updateStepCond(step, "push_title", e.target.value)}
                      placeholder="Notification title…"
                      className="h-9 text-sm"
                      maxLength={PUSH_TITLE_LIMIT + 10}
                    />
                    {pushTitle.length > PUSH_TITLE_LIMIT && (
                      <p className="text-[10px] text-destructive flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Title exceeds recommended limit
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Description</label>
                      <span className={cn("text-[10px]", pushBody.length > PUSH_BODY_LIMIT ? "text-destructive font-medium" : "text-muted-foreground")}>
                        {pushBody.length}/{PUSH_BODY_LIMIT}
                      </span>
                    </div>
                    <Textarea
                      value={pushBody}
                      onChange={(e) => updateStepCond(step, "push_body", e.target.value)}
                      placeholder="Notification body…"
                      rows={3}
                      className="text-sm resize-none"
                      maxLength={PUSH_BODY_LIMIT + 20}
                    />
                    {pushBody.length > PUSH_BODY_LIMIT && (
                      <p className="text-[10px] text-destructive flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Body exceeds recommended limit
                      </p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ── Assign Team Member ── */}
            {step.action_type === "assign_member" && (() => {
              const assignMode = getStepCond(step).assign_mode || "specific";
              return (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Assignment Method</label>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-muted border border-border w-fit">
                      <button
                        type="button"
                        onClick={() => updateStepCond(step, "assign_mode", "specific")}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                          assignMode === "specific"
                            ? "bg-background shadow-sm text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Specific Member
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStepCond(step, "assign_mode", "round_robin")}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                          assignMode === "round_robin"
                            ? "bg-background shadow-sm text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Round Robin
                      </button>
                    </div>
                  </div>
                  {assignMode === "specific" ? (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Team Member</label>
                      <Select
                        value={getStepCond(step).assign_member_id || step.subject || ""}
                        onValueChange={(v) => {
                          updateStepCond(step, "assign_member_id", v);
                          onUpdateStep(step.id, { subject: v });
                        }}
                      >
                        <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select team member…" /></SelectTrigger>
                        <SelectContent>
                          {staffMembers.map(m => (
                            <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-muted/50 border border-dashed border-border">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Contacts will be automatically distributed among team members in rotation. The system tracks assignment counts to ensure even distribution.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ── Add Note ── */}
            {step.action_type === "add_note" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Note Content</label>
                  <RichTextEditor
                    content={step.body || ""}
                    onChange={(html) => onUpdateStep(step.id, { body: html })}
                    placeholder="Write your note…"
                    tokens={EMAIL_TOKENS}
                    onInsertToken={(token) => {
                      onUpdateStep(step.id, { body: (step.body || "") + token });
                    }}
                    compact
                  />
                  <p className="text-[10px] text-muted-foreground italic">
                    This note will be appended to the contact's record.
                  </p>
                </div>
              </div>
            )}

            {/* ── Create Event ── */}
            {step.action_type === "create_event" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Event Name</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="e.g. {{first_name}}'s Event"
                    className="h-9 text-sm"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { subject: (step.subject || "") + token })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Destination / Location</label>
                  <Input
                    value={getStepCond(step).event_destination || ""}
                    onChange={(e) => updateStepCond(step, "event_destination", e.target.value)}
                    placeholder="Location…"
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Event Type</label>
                  <Input
                    value={getStepCond(step).event_package_type || ""}
                    onChange={(e) => updateStepCond(step, "event_package_type", e.target.value)}
                    placeholder="e.g. Wedding, Corporate, Birthday…"
                    className="h-9 text-sm"
                  />
                </div>
                <p className="text-[10px] text-muted-foreground italic">
                  The event will be created and linked to the enrolled contact automatically. Dates will be pulled from the contact's event date if available.
                </p>
              </div>
            )}

            {/* ── Send Booking Link ── */}
            {step.action_type === "send_booking_link" && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-muted/50 border border-dashed border-border">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    This action looks up the contact's associated event with an <strong>"Inquiry"</strong> status, copies its booking link URL, and sends it to the contact.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Email Subject</label>
                  <Input
                    value={step.subject || ""}
                    onChange={(e) => onUpdateStep(step.id, { subject: e.target.value })}
                    placeholder="Your Booking Link"
                    className="h-9 text-sm"
                  />
                  <MergeTagButton onInsert={(token) => onUpdateStep(step.id, { subject: (step.subject || "") + token })} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Message Body</label>
                  <RichTextEditor
                    content={step.body || ""}
                    onChange={(html) => onUpdateStep(step.id, { body: html })}
                    placeholder="Write your message… The booking link will be appended automatically."
                    tokens={EMAIL_TOKENS}
                    onInsertToken={(token) => {
                      onUpdateStep(step.id, { body: (step.body || "") + token });
                    }}
                    compact
                  />
                </div>
              </div>
            )}

            {/* Step status + delete */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Step Status</span>
                <div className="flex items-center gap-2">
                  <span className={cn("text-xs font-medium", step.status === "live" ? "text-emerald-600" : "text-muted-foreground")}>
                    {step.status === "live" ? "Live" : "Draft"}
                  </span>
                  <Switch
                    checked={step.status === "live"}
                    onCheckedChange={(checked) => onUpdateStep(step.id, { status: checked ? "live" : "draft" })}
                  />
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full text-destructive hover:bg-destructive/10 gap-1.5"
                onClick={() => {
                  onDeleteStep(step.id);
                  onClose();
                }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Step
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Footer save */}
      {isTrigger && (
        <div className="px-4 py-3 border-t border-border bg-muted/20">
          <Button onClick={onSaveFlow} disabled={saving} size="sm" className="w-full">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
            Save Settings
          </Button>
        </div>
      )}
    </div>
  );
};

export default ConfigPanel;
