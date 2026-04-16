import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play, FolderOpen, Plus, GripVertical, ChevronRight, Unplug } from "lucide-react";

/**
 * Module Folder Node — Blue container that holds flow action steps.
 * Has a "Play" button indicating where the internal sequence begins.
 * Shows Queued / Sent / Failed stats when available.
 */
const ModuleFolderNode = memo(({ data, selected }: NodeProps) => {
  const { folderName, stepCount, folderId, onAddAction, onExpand, stats, isConnected } = data as {
    folderName: string;
    stepCount: number;
    folderId: string;
    onAddAction?: (folderId: string) => void;
    onExpand?: (folderId: string) => void;
    stats?: { scheduled: number; completed: number; failed: number; skipped: number };
    isConnected?: boolean;
  };

  const hasStats = stats && (stats.scheduled > 0 || stats.completed > 0 || stats.failed > 0);

  return (
    <div
      className={`
        relative rounded-2xl border-[3px] min-w-[280px] max-w-[340px] cursor-pointer
        transition-all duration-200 shadow-lg
        ${selected
          ? "border-blue-500 ring-4 ring-blue-500/20 shadow-blue-500/15"
          : "border-blue-400/60 hover:border-blue-500 hover:shadow-blue-500/10"
        }
        bg-gradient-to-b from-blue-500/[0.08] to-blue-500/[0.03]
      `}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onExpand?.(folderId);
      }}
    >
      <Handle type="target" position={Position.Left} id="left" className="!w-3.5 !h-3.5 !bg-blue-500 !border-2 !border-background" />
      <Handle type="source" position={Position.Right} id="right" className="!w-3.5 !h-3.5 !bg-blue-500 !border-2 !border-background" />

      {/* Folder Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-blue-300/30 bg-blue-500/10 rounded-t-[13px]">
        <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
          <FolderOpen className="w-4 h-4 text-blue-600" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Module Folder</p>
          <p className="text-sm font-semibold text-foreground truncate">{folderName || "Untitled Folder"}</p>
        </div>
        <GripVertical className="w-4 h-4 text-blue-400/50 shrink-0" />
      </div>

      {/* Folder Body */}
      <div className="px-4 py-4 space-y-3">
        {/* Play button - indicates flow start point */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/10 border border-blue-300/30">
          <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center shadow-md shadow-blue-500/30 shrink-0">
            <Play className="w-5 h-5 text-white ml-0.5" fill="white" />
          </div>
          <div>
            <p className="text-xs font-bold text-blue-700 dark:text-blue-400">Sequence Start</p>
            <p className="text-[10px] text-muted-foreground">
              {stepCount > 0 ? `${stepCount} action${stepCount !== 1 ? "s" : ""} in sequence` : "No actions yet"}
            </p>
          </div>
        </div>

        {/* Stats badges */}
        {hasStats && (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/30">
              <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">{stats!.scheduled}</span>
              <span className="text-[10px] text-amber-600/70 dark:text-amber-400/70">Queued</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/30">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">{stats!.completed}</span>
              <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">Sent</span>
            </div>
            {stats!.failed > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-400/30">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                <span className="text-[11px] font-semibold text-red-700 dark:text-red-400">{stats!.failed}</span>
                <span className="text-[10px] text-red-600/70 dark:text-red-400/70">Failed</span>
              </div>
            )}
          </div>
        )}

        {/* Step count indicator */}
        {stepCount > 0 && !hasStats && (
          <div className="space-y-1.5">
            {Array.from({ length: Math.min(stepCount, 4) }).map((_, i) => (
              <div key={i} className="h-2 rounded-full bg-blue-400/20 animate-pulse" style={{ width: `${90 - i * 15}%`, animationDelay: `${i * 150}ms` }} />
            ))}
            {stepCount > 4 && (
              <p className="text-[10px] text-blue-500 font-medium">+{stepCount - 4} more actions</p>
            )}
          </div>
        )}

        {/* Add action button */}
        <button
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border-2 border-dashed border-blue-300/40 hover:border-blue-400/60 text-blue-500 hover:text-blue-600 transition-all text-xs font-medium hover:bg-blue-500/5"
          onClick={(e) => {
            e.stopPropagation();
            onAddAction?.(folderId);
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          Add Action
        </button>
      </div>

      {/* Unconnected warning */}
      {isConnected === false && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow-lg whitespace-nowrap z-10">
          <Unplug className="w-3 h-3" />
          Drag to connect
        </div>
      )}

      {/* Footer */}
      <div
        className="px-4 py-2 border-t border-blue-300/20 bg-blue-500/5 rounded-b-[13px] flex items-center justify-between cursor-pointer hover:bg-blue-500/10 transition-colors"
        onClick={(e) => {
          e.stopPropagation();
          onExpand?.(folderId);
        }}
      >
        <p className="text-[10px] text-blue-500/70 font-medium">Double-click to expand</p>
        <ChevronRight className="w-3 h-3 text-blue-500/50" />
      </div>
    </div>
  );
});

ModuleFolderNode.displayName = "ModuleFolderNode";
export default ModuleFolderNode;
