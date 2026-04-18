import { X, Trash2, Expand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface FolderConfigPanelProps {
  nodeId: string;
  folderName: string;
  actionCount: number;
  onNameChange: (nodeId: string, name: string) => void;
  onDelete: (nodeId: string) => void;
  onExpand: (nodeId: string) => void;
  onClose: () => void;
}

const FolderConfigPanel = ({ nodeId, folderName, actionCount, onNameChange, onDelete, onExpand, onClose }: FolderConfigPanelProps) => {
  return (
    <div className="w-[400px] border-l border-border bg-card flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <p className="text-sm font-semibold text-foreground">Module Folder</p>
        <button onClick={onClose} className="p-1 rounded-md hover:bg-muted transition-colors">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Folder Name</label>
          <Input
            value={folderName}
            onChange={(e) => onNameChange(nodeId, e.target.value)}
            placeholder="Enter folder name…"
            className="h-9 text-sm"
          />
        </div>

        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-300/30">
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1">Module Folder</p>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            This folder contains {actionCount} action{actionCount !== 1 ? "s" : ""}. 
            Double-click the folder on the canvas, or click "Expand" below to view and edit actions.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onExpand(nodeId)}
          className="w-full gap-1.5 border-blue-300/40 text-blue-600 hover:bg-blue-500/5"
        >
          <Expand className="w-3.5 h-3.5" />
          Expand Folder ({actionCount} action{actionCount !== 1 ? "s" : ""})
        </Button>

        <div className="pt-3 border-t border-border">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(nodeId)}
            className="w-full gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Folder
          </Button>
        </div>
      </div>
    </div>
  );
};

export default FolderConfigPanel;
