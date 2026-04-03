import {
  Mail, Phone, MessageSquare, CheckSquare, Webhook, Send,
  UserCog, Tag as TagIcon, GripVertical, Timer, Bell,
  Users, StickyNote, CalendarPlus, Link2, XCircle, ArrowRightLeft, GitBranch
} from "lucide-react";

const AutoEmailIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <polyline points="2,4 12,13 22,4" />
    <path d="M13 12l-2 4h3l-2 4" strokeWidth="2.5" />
  </svg>
);

const MODULE_ITEMS = [
  { type: "delay", label: "Delay / Wait", icon: Timer, color: "text-rose-600 bg-rose-500/10" },
  { type: "auto_email", label: "Automated Email", icon: AutoEmailIcon, color: "text-amber-600 bg-amber-500/10" },
  { type: "email", label: "Email Task", icon: Mail, color: "text-blue-600 bg-blue-500/10" },
  { type: "sms", label: "SMS Task", icon: MessageSquare, color: "text-purple-600 bg-purple-500/10" },
  { type: "auto_sms", label: "Auto SMS", icon: Send, color: "text-fuchsia-600 bg-fuchsia-500/10" },
  { type: "phone", label: "Phone Call", icon: Phone, color: "text-green-600 bg-green-500/10" },
  { type: "todo", label: "To Do", icon: CheckSquare, color: "text-orange-600 bg-orange-500/10" },
  { type: "webhook", label: "Webhook", icon: Webhook, color: "text-cyan-600 bg-cyan-500/10" },
  { type: "update_contact", label: "Update Contact", icon: UserCog, color: "text-indigo-600 bg-indigo-500/10" },
  { type: "add_tag", label: "Add Tag", icon: TagIcon, color: "text-teal-600 bg-teal-500/10" },
  { type: "remove_tag", label: "Remove Tag", icon: XCircle, color: "text-red-600 bg-red-500/10" },
  { type: "change_lead_type", label: "Change Lead Type", icon: ArrowRightLeft, color: "text-sky-600 bg-sky-500/10" },
  { type: "change_pipeline_stage", label: "Change Pipeline Stage", icon: GitBranch, color: "text-violet-600 bg-violet-500/10" },
  { type: "send_push", label: "Push Notification", icon: Bell, color: "text-yellow-600 bg-yellow-500/10" },
  { type: "assign_member", label: "Assign Team Member", icon: Users, color: "text-emerald-600 bg-emerald-500/10" },
  { type: "add_note", label: "Add Note", icon: StickyNote, color: "text-lime-600 bg-lime-500/10" },
  { type: "create_event", label: "Create Event", icon: CalendarPlus, color: "text-pink-600 bg-pink-500/10" },
  { type: "send_booking_link", label: "Send Booking Link", icon: Link2, color: "text-amber-700 bg-amber-600/10" },
];

interface ModuleSidebarProps {
  onAddStep: (actionType: string) => void;
}

const ModuleSidebar = ({ onAddStep }: ModuleSidebarProps) => {
  const onDragStart = (event: React.DragEvent, actionType: string) => {
    event.dataTransfer.setData("application/reactflow-action", actionType);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <div className="w-56 border-r border-border bg-card/50 backdrop-blur-sm flex flex-col shrink-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Modules</p>
        <p className="text-[10px] text-muted-foreground mt-0.5">Drag onto canvas or click to add</p>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {MODULE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.type}
              draggable
              onDragStart={(e) => onDragStart(e, item.type)}
              onClick={() => onAddStep(item.type)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-muted/60 transition-colors group border border-transparent hover:border-border"
            >
              <GripVertical className="w-3 h-3 text-muted-foreground/40 group-hover:text-muted-foreground shrink-0" />
              <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${item.color}`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-medium text-foreground truncate">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ModuleSidebar;
