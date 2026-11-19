import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play, Zap, StopCircle, ChevronRight, UserPlus, Tag, Calendar, Link2, CalendarCheck, CalendarClock, FileText, Receipt, Unplug } from "lucide-react";
import type { TriggerBehavior } from "@/lib/flow-triggers-v2";
import { getTriggerDefV2, TRIGGER_COLORS } from "@/lib/flow-triggers-v2";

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

/**
 * Dynamic Trigger Node - shape/color changes based on behavior,
 * with trigger-type color accents.
 */
const TriggerNodeV2 = memo(({ data, selected }: NodeProps) => {
  const { triggerValue, behavior, label, subOption, tagName, tagNames, tagGroupName, leadTypeLabel, isConnected } = data as {
    triggerValue: string;
    behavior: TriggerBehavior;
    label: string;
    subOption?: string;
    tagName?: string;
    tagNames?: string[];
    tagGroupName?: string;
    leadTypeLabel?: string;
    isConnected?: boolean;
  };

  const triggerDef = getTriggerDefV2(triggerValue);
  const displayLabel = triggerDef?.label || label || "Trigger";
  const behaviorType = behavior || "start";
  const colors = TRIGGER_COLORS[triggerValue] || { text: "text-muted-foreground", bg: "bg-muted", border: "border-border", icon: "text-muted-foreground" };
  const titleColor = behaviorType === "start" ? "text-emerald-600" : behaviorType === "pull" ? "text-amber-600" : "text-red-600";
  const TriggerIcon = TRIGGER_ICONS[triggerValue] || Tag;

  // Build tag display — support multi-tag
  const displayTags = tagNames?.length ? tagNames : (tagName ? [tagName] : []);
  const unconnectedBadge = isConnected === false ? (
    <div className="flex items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow-lg whitespace-nowrap">
      <Unplug className="w-3 h-3" />
      Drag to connect
    </div>
  ) : null;

  const tagDisplay = tagGroupName ? (
    <p className={`text-[10px] ${titleColor} truncate`}>Group: {tagGroupName}</p>
  ) : leadTypeLabel ? (
    <p className={`text-[10px] ${titleColor} truncate`}>→ {leadTypeLabel}</p>
  ) : displayTags.length > 0 ? (
    displayTags.length <= 2
      ? <p className={`text-[10px] ${titleColor} truncate`}>Tags: {displayTags.join(", ")}</p>
      : <p className={`text-[10px] ${titleColor} truncate`}>{displayTags.length} tags selected</p>
  ) : null;

  if (behaviorType === "start") {
    return (
      <div className="relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200">
        <Handle type="source" position={Position.Right} id="right" className={`!w-3 !h-3 !border-2 !border-background !bg-emerald-500`} />
        <Handle type="target" position={Position.Left} id="left" className={`!w-3 !h-3 !border-2 !border-background !bg-emerald-500`} />

        <div className={`
          w-24 h-24 rounded-full border-[3px] flex flex-col items-center justify-center
          transition-all duration-200 shadow-lg
          ${selected
            ? `bg-emerald-600 border-emerald-700 ring-4 ring-emerald-500/30`
            : `bg-emerald-600 border-emerald-600 hover:border-emerald-700`
          }
        `}>
          <TriggerIcon className="w-6 h-6 text-white mb-0.5" />
          <p className="text-[9px] font-bold text-white uppercase tracking-wider">Start</p>
        </div>

        <div className="text-center max-w-[140px]">
          <p className={`text-xs font-semibold ${titleColor} truncate`}>{displayLabel}</p>
          {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
          {tagDisplay}
          {unconnectedBadge}
        </div>
      </div>
    );
  }

  if (behaviorType === "pull") {
    return (
      <div className="relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200">
        <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-amber-500 !border-2 !border-background" />
        <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-amber-500 !border-2 !border-background" />

        <div className="relative w-28 h-20 flex flex-col items-center justify-center transition-all duration-200">
          <svg viewBox="0 0 120 80" className="absolute inset-0 w-full h-full" fill="none">
            <path
              d="M10,5 L90,5 L115,40 L90,75 L10,75 L35,40 Z"
              className={`
                transition-all duration-200
                ${selected
                  ? "fill-amber-500 stroke-amber-600"
                  : "fill-amber-500 stroke-amber-500 hover:stroke-amber-600"
                }
              `}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
          <div className="relative z-10 flex flex-col items-center">
            <TriggerIcon className="w-5 h-5 text-white mb-0.5" />
            <p className="text-[9px] font-bold text-white uppercase tracking-wider">Pull</p>
          </div>
        </div>

        <div className="text-center max-w-[140px]">
          <p className={`text-xs font-semibold ${titleColor} truncate`}>{displayLabel}</p>
          {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
          {tagDisplay}
          {unconnectedBadge}
        </div>
      </div>
    );
  }

  // Stop behavior — Red Octagon
  return (
    <div className="relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200">
      <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-red-500 !border-2 !border-background" />

      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none">
          <polygon
            points="30,5 70,5 95,30 95,70 70,95 30,95 5,70 5,30"
            className={`
              transition-all duration-200
              ${selected
                ? "fill-red-600 stroke-red-700"
                : "fill-red-600 stroke-red-600"
              }
            `}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative z-10 flex flex-col items-center">
          <TriggerIcon className="w-6 h-6 text-white mb-0.5" />
          <p className="text-[9px] font-bold text-white uppercase tracking-wider">Stop</p>
        </div>
      </div>

      <div className="text-center max-w-[140px]">
        <p className={`text-xs font-semibold ${titleColor} truncate`}>{displayLabel}</p>
        {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
        {tagDisplay}
        {unconnectedBadge}
      </div>
    </div>
  );
});

TriggerNodeV2.displayName = "TriggerNodeV2";
export default TriggerNodeV2;
