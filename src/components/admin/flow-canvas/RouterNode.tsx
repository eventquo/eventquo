import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { GitFork } from "lucide-react";

const RouterNode = memo(({ selected }: NodeProps) => {
  return (
    <div
      className={`
        relative w-16 h-16 rounded-full border-2 bg-card shadow-lg cursor-pointer
        flex items-center justify-center transition-all duration-200
        ${selected
          ? "border-orange-500 ring-2 ring-orange-500/20 shadow-orange-500/10"
          : "border-orange-400/50 hover:border-orange-500/70 hover:shadow-md"
        }
      `}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="!w-3 !h-3 !bg-orange-500 !border-2 !border-background"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!w-3 !h-3 !bg-orange-500 !border-2 !border-background"
        isConnectable
      />

      <div className="w-10 h-10 rounded-full bg-orange-500/15 flex items-center justify-center">
        <GitFork className="w-5 h-5 text-orange-600" />
      </div>

      {/* Label below */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <p className="text-[10px] font-bold text-orange-600 uppercase tracking-wider">Router</p>
      </div>
    </div>
  );
});

RouterNode.displayName = "RouterNode";
export default RouterNode;
