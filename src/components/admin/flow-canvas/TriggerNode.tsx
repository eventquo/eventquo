import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Zap } from "lucide-react";
import { getTriggerDef, TRIGGER_CATEGORIES } from "@/lib/flow-triggers";

const TriggerNode = memo(({ data, selected }: NodeProps) => {
  const { flow, triggerDef } = data as any;
  const categoryLabel = TRIGGER_CATEGORIES.find(c => c.key === triggerDef?.category)?.label || "Trigger";

  return (
    <div
      className={`
        relative rounded-xl border-2 bg-card shadow-lg min-w-[200px] max-w-[240px] cursor-pointer
        transition-all duration-200
        ${selected ? "border-primary ring-2 ring-primary/20 shadow-primary/10" : "border-primary/40 hover:border-primary/70"}
      `}
    >
      <Handle type="source" position={Position.Right} id="right" className="!w-3 !h-3 !bg-primary !border-2 !border-background" />

      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/50 bg-primary/5 rounded-t-xl">
        <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold text-primary uppercase tracking-wider">Trigger</p>
          <p className="text-xs font-medium text-foreground truncate">{categoryLabel}</p>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-1">
        <p className="text-sm font-medium text-foreground truncate">
          {triggerDef?.label || "Not configured"}
        </p>
        <p className="text-[11px] text-muted-foreground truncate">{flow.name || "Unnamed flow"}</p>
      </div>

      {/* Status pill */}
      <div className="px-4 pb-3">
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
          flow.status === "live"
            ? "bg-emerald-500/15 text-emerald-600"
            : "bg-muted text-muted-foreground"
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${flow.status === "live" ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`} />
          {flow.status === "live" ? "Live" : "Draft"}
        </span>
      </div>
    </div>
  );
});

TriggerNode.displayName = "TriggerNode";
export default TriggerNode;
