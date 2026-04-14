import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play, Zap, StopCircle, ChevronRight } from "lucide-react";
import type { TriggerBehavior } from "@/lib/flow-triggers-v2";
import { getTriggerDefV2 } from "@/lib/flow-triggers-v2";

/**
 * Dynamic Trigger Node - shape/color changes based on behavior:
 * - Start:  Green Circle
 * - Pull:   Amber Chevron
 * - Stop:   Red Octagon (Stop Sign)
 */
const TriggerNodeV2 = memo(({ data, selected }: NodeProps) => {
  const { triggerValue, behavior, label, subOption, tagName } = data as {
    triggerValue: string;
    behavior: TriggerBehavior;
    label: string;
    subOption?: string;
    tagName?: string;
  };

  const triggerDef = getTriggerDefV2(triggerValue);
  const displayLabel = triggerDef?.label || label || "Trigger";
  const behaviorType = behavior || "start";

  if (behaviorType === "start") {
    return (
      <div className={`relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200`}>
        <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-emerald-500 !border-2 !border-background" />
        <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-emerald-500 !border-2 !border-background" />

        {/* Green Circle */}
        <div className={`
          w-24 h-24 rounded-full border-[3px] flex flex-col items-center justify-center
          transition-all duration-200 shadow-lg
          ${selected
            ? "border-emerald-500 ring-4 ring-emerald-500/20 shadow-emerald-500/20 bg-emerald-500/15"
            : "border-emerald-400/70 hover:border-emerald-500 bg-emerald-500/10 hover:shadow-emerald-500/15"
          }
        `}>
          <Play className="w-6 h-6 text-emerald-600 mb-0.5" />
          <p className="text-[9px] font-bold text-emerald-700 uppercase tracking-wider">Start</p>
        </div>

        {/* Label below */}
        <div className="text-center max-w-[140px]">
          <p className="text-xs font-semibold text-foreground truncate">{displayLabel}</p>
          {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
          {tagName && <p className="text-[10px] text-emerald-600 truncate">Tag: {tagName}</p>}
        </div>
      </div>
    );
  }

  if (behaviorType === "pull") {
    return (
      <div className={`relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200`}>
        <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-amber-500 !border-2 !border-background" />
        <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-amber-500 !border-2 !border-background" />

        {/* Amber Chevron / Arrow shape */}
        <div className={`
          relative w-28 h-20 flex flex-col items-center justify-center
          transition-all duration-200
        `}>
          <svg viewBox="0 0 120 80" className="absolute inset-0 w-full h-full" fill="none">
            <path
              d="M10,5 L90,5 L115,40 L90,75 L10,75 L35,40 Z"
              className={`
                transition-all duration-200
                ${selected
                  ? "fill-amber-500/20 stroke-amber-500"
                  : "fill-amber-500/10 stroke-amber-400/70 hover:stroke-amber-500"
                }
              `}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
          <div className="relative z-10 flex flex-col items-center">
            <ChevronRight className="w-5 h-5 text-amber-600 mb-0.5" />
            <p className="text-[9px] font-bold text-amber-700 uppercase tracking-wider">Pull</p>
          </div>
        </div>

        {/* Label below */}
        <div className="text-center max-w-[140px]">
          <p className="text-xs font-semibold text-foreground truncate">{displayLabel}</p>
          {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
          {tagName && <p className="text-[10px] text-amber-600 truncate">Tag: {tagName}</p>}
        </div>
      </div>
    );
  }

  // Stop behavior — Red Octagon
  return (
    <div className={`relative flex flex-col items-center gap-2 cursor-pointer transition-all duration-200`}>
      <Handle type="target" position={Position.Left} id="left" className="!w-3 !h-3 !bg-red-500 !border-2 !border-background" />

      {/* Red Octagon */}
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none">
          <polygon
            points="30,5 70,5 95,30 95,70 70,95 30,95 5,70 5,30"
            className={`
              transition-all duration-200
              ${selected
                ? "fill-red-500/20 stroke-red-500"
                : "fill-red-500/10 stroke-red-400/70"
              }
            `}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative z-10 flex flex-col items-center">
          <StopCircle className="w-6 h-6 text-red-600 mb-0.5" />
          <p className="text-[9px] font-bold text-red-700 uppercase tracking-wider">Stop</p>
        </div>
      </div>

      {/* Label below */}
      <div className="text-center max-w-[140px]">
        <p className="text-xs font-semibold text-foreground truncate">{displayLabel}</p>
        {subOption && <p className="text-[10px] text-muted-foreground truncate">{subOption}</p>}
        {tagName && <p className="text-[10px] text-red-600 truncate">Tag: {tagName}</p>}
      </div>
    </div>
  );
});

TriggerNodeV2.displayName = "TriggerNodeV2";
export default TriggerNodeV2;
