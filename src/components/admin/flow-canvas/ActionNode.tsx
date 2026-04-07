import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Mail, Phone, MessageSquare, CheckSquare, Webhook, Send, Clock,
  UserCog, Tag as TagIcon, Users, Timer, Bell, AlertTriangle,
  StickyNote, CalendarPlus, Link2, XCircle, ArrowRightLeft, GitBranch
} from "lucide-react";

const AutoEmailIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <polyline points="2,4 12,13 22,4" />
    <path d="M13 12l-2 4h3l-2 4" strokeWidth="2.5" />
  </svg>
);

const ACTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  delay: Timer,
  auto_email: AutoEmailIcon,
  email: Mail,
  sms: MessageSquare,
  auto_sms: Send,
  phone: Phone,
  todo: CheckSquare,
  webhook: Webhook,
  update_contact: UserCog,
  add_tag: TagIcon,
  remove_tag: XCircle,
  change_lead_type: ArrowRightLeft,
  change_pipeline_stage: GitBranch,
  send_push: Bell,
  assign_member: Users,
  add_note: StickyNote,
  create_event: CalendarPlus,
  send_booking_link: Link2,
};

const ACTION_LABELS: Record<string, string> = {
  delay: "Delay / Wait",
  auto_email: "Automated Email",
  email: "Email Task",
  sms: "SMS Task",
  auto_sms: "Automated SMS",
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

const ACTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  delay: { bg: "bg-rose-500/10", text: "text-rose-600", border: "border-rose-400/40" },
  auto_email: { bg: "bg-amber-500/10", text: "text-amber-600", border: "border-amber-400/40" },
  email: { bg: "bg-blue-500/10", text: "text-blue-600", border: "border-blue-400/40" },
  sms: { bg: "bg-purple-500/10", text: "text-purple-600", border: "border-purple-400/40" },
  auto_sms: { bg: "bg-fuchsia-500/10", text: "text-fuchsia-600", border: "border-fuchsia-400/40" },
  phone: { bg: "bg-green-500/10", text: "text-green-600", border: "border-green-400/40" },
  todo: { bg: "bg-orange-500/10", text: "text-orange-600", border: "border-orange-400/40" },
  webhook: { bg: "bg-cyan-500/10", text: "text-cyan-600", border: "border-cyan-400/40" },
  update_contact: { bg: "bg-indigo-500/10", text: "text-indigo-600", border: "border-indigo-400/40" },
  add_tag: { bg: "bg-teal-500/10", text: "text-teal-600", border: "border-teal-400/40" },
  remove_tag: { bg: "bg-red-500/10", text: "text-red-600", border: "border-red-400/40" },
  change_lead_type: { bg: "bg-sky-500/10", text: "text-sky-600", border: "border-sky-400/40" },
  change_pipeline_stage: { bg: "bg-violet-500/10", text: "text-violet-600", border: "border-violet-400/40" },
  send_push: { bg: "bg-yellow-500/10", text: "text-yellow-600", border: "border-yellow-400/40" },
  assign_member: { bg: "bg-emerald-500/10", text: "text-emerald-600", border: "border-emerald-400/40" },
  add_note: { bg: "bg-lime-500/10", text: "text-lime-600", border: "border-lime-400/40" },
  create_event: { bg: "bg-pink-500/10", text: "text-pink-600", border: "border-pink-400/40" },
  send_booking_link: { bg: "bg-amber-600/10", text: "text-amber-700", border: "border-amber-500/40" },
};

const ActionNode = memo(({ data, selected }: NodeProps) => {
  const { step, stepCounts } = data as any;
  const actionType = step.action_type as string;
  const ActionIcon = ACTION_ICONS[actionType] ?? CheckSquare;
  const colors = ACTION_COLORS[actionType] ?? { bg: "bg-muted", text: "text-muted-foreground", border: "border-border" };
  const label = ACTION_LABELS[actionType] ?? actionType;

  const delayText = actionType === "delay"
    ? step.schedule_type === "specific_date"
      ? step.scheduled_date
        ? `Until ${new Date(step.scheduled_date).toLocaleDateString()}`
        : "Date not set"
      : step.schedule_type === "dynamic_date"
        ? "Dynamic date"
        : step.delay_days === 0
          ? "No wait"
          : `Wait ${step.delay_days} day${step.delay_days !== 1 ? "s" : ""}`
    : step.schedule_type === "specific_date"
      ? step.scheduled_date
        ? `On ${new Date(step.scheduled_date).toLocaleDateString()}`
        : "Date not set"
      : step.delay_days === 0
        ? "Immediately"
        : `After ${step.delay_days} day${step.delay_days !== 1 ? "s" : ""}`;

  return (
    <div
      className={`
        relative rounded-xl border-2 bg-card shadow-md min-w-[200px] max-w-[240px] cursor-pointer
        transition-all duration-200
        ${selected ? `${colors.border} ring-2 ring-primary/20` : `${colors.border} hover:shadow-lg`}
      `}
    >
      <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
      <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />

      {/* Header */}
      <div className={`flex items-center gap-2.5 px-4 py-3 border-b border-border/50 ${colors.bg} rounded-t-xl`}>
        <div className={`w-8 h-8 rounded-lg ${colors.bg} flex items-center justify-center shrink-0`}>
          <ActionIcon className={`w-4 h-4 ${colors.text}`} />
        </div>
        <div className="min-w-0">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${colors.text}`}>{label}</p>
          <p className="text-xs font-medium text-foreground truncate">{step.name || "Untitled Step"}</p>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-1.5">
        <p className="text-[11px] text-muted-foreground">{delayText}</p>

        {/* Status */}
        <div className="flex items-center justify-between">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            step.status === "live"
              ? "bg-emerald-500/15 text-emerald-600"
              : "bg-muted text-muted-foreground"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${step.status === "live" ? "bg-emerald-500" : "bg-muted-foreground"}`} />
            {step.status === "live" ? "Live" : "Draft"}
          </span>

          {/* Step counts — In Queue / Sent / Failed */}
          {stepCounts && (
            <div className="flex items-center gap-3 mt-1">
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground font-medium" title="In Queue">
                <Clock className="w-3 h-3" />
                {stepCounts.scheduled || 0}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 font-medium" title="Sent">
                <Send className="w-3 h-3" />
                {stepCounts.completed || 0}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-destructive font-medium" title="Failed">
                <AlertTriangle className="w-3 h-3" />
                {stepCounts.failed || 0}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

ActionNode.displayName = "ActionNode";
export default ActionNode;
