import { GripVertical, UserPlus, Tag, Calendar, Link2, CalendarCheck, FileText, Receipt, CalendarClock } from "lucide-react";
import { FLOW_TRIGGERS_V2, TRIGGER_COLORS, type TriggerDefV2 } from "@/lib/flow-triggers-v2";

const TRIGGER_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  contact_created: UserPlus,
  contact_type_changed: UserPlus,
  tag_added: Tag,
  event_created_deleted: Calendar,
  booking_link_status: Link2,
  appointment_status: CalendarCheck,
  form_status: FileText,
  invoice_status: Receipt,
  contact_date: CalendarClock,
};

const SHORT_LABELS: Record<string, string> = {
  contact_created: "Contacts",
  tag_added: "Tags",
  contact_type_changed: "Lead Type",
  event_created_deleted: "Events",
  booking_link_status: "Booking Links",
  appointment_status: "Appointments",
  form_status: "Forms",
  invoice_status: "Invoices",
  contact_date: "Dates",
};

interface TriggerSidebarProps {
  onAddTrigger: (triggerValue: string) => void;
}

const TriggerSidebar = ({ onAddTrigger }: TriggerSidebarProps) => {
  const onDragStart = (event: React.DragEvent, triggerValue: string) => {
    event.dataTransfer.setData("application/reactflow-trigger", triggerValue);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <div className="w-56 border-r border-border bg-card/50 backdrop-blur-sm flex flex-col shrink-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Triggers</p>
        <p className="text-[10px] text-muted-foreground mt-0.5">Drag onto canvas or click to add</p>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {FLOW_TRIGGERS_V2.filter((t) => t.value !== "booking_link_status").map((trigger) => {
          const Icon = TRIGGER_ICONS[trigger.value] || Tag;
          const colors = TRIGGER_COLORS[trigger.value];
          return (
            <div
              key={trigger.value}
              draggable
              onDragStart={(e) => onDragStart(e, trigger.value)}
              onClick={() => onAddTrigger(trigger.value)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-muted/60 transition-colors group border border-transparent hover:border-border"
              style={{ borderColor: "transparent" }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = ""}
            >
              <GripVertical className="w-3 h-3 text-muted-foreground/40 group-hover:text-muted-foreground shrink-0" />
              <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${colors?.bg || "bg-primary/10"}`}>
                <Icon className={`w-3.5 h-3.5 ${colors?.icon || "text-primary"}`} />
              </div>
              <span className="text-xs font-medium text-foreground truncate" title={trigger.label}>{SHORT_LABELS[trigger.value] || trigger.label}</span>
            </div>
          );
        })}
      </div>

      {/* Separator + Module Folders section */}
      <div className="px-4 py-3 border-t border-border">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Containers</p>
      </div>
      <div className="px-3 pb-3">
        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("application/reactflow-folder", "module_folder");
            e.dataTransfer.effectAllowed = "move";
          }}
          onClick={() => onAddTrigger("__folder__")}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-blue-500/10 transition-colors group border-2 border-dashed border-blue-400/40 hover:border-blue-500/60 bg-blue-500/5"
        >
          <GripVertical className="w-3 h-3 text-blue-400/60 group-hover:text-blue-500 shrink-0" />
          <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-blue-500/15 text-blue-600">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <span className="text-xs font-medium text-blue-700 dark:text-blue-400 truncate">Module Folder</span>
        </div>
      </div>
    </div>
  );
};

export default TriggerSidebar;
