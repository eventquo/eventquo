import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import { Filter, Check, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface CustomFilterEdgeProps extends EdgeProps {
  data?: {
    conditions?: any;
    onFilterClick?: (edgeId: string) => void;
    animated?: boolean;
  };
}

const CustomFilterEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: CustomFilterEdgeProps) => {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const hasConditions = data?.conditions && Object.keys(data.conditions).length > 0;

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? "hsl(var(--primary))" : "hsl(var(--muted-foreground) / 0.4)",
          strokeWidth: selected ? 2.5 : 2,
          ...style,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -100%) translate(${labelX}px,${labelY - 8}px)`,
            pointerEvents: "all",
          }}
          className="nodrag nopan"
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              data?.onFilterClick?.(id);
            }}
            className={cn(
              "flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium border shadow-sm transition-all hover:scale-105",
              hasConditions
                ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-700"
                : "bg-card border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
            )}
          >
            {hasConditions ? (
              <>
                <Check className="w-3 h-3" />
                Filter
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                Filter
              </>
            )}
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

CustomFilterEdge.displayName = "CustomFilterEdge";
export default CustomFilterEdge;
