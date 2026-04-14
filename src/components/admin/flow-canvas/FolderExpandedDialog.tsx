import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Trash2, GripVertical, Play, FolderOpen,
  Mail, MessageSquare, Phone, CheckSquare, Webhook, Send,
  UserCog, Tag as TagIcon, XCircle, ArrowRightLeft, GitBranch,
  Bell, Users, StickyNote, CalendarPlus, Link2, Timer,
} from "lucide-react";

export interface FolderAction {
  id: string;
  actionType: string;
  name: string;
  delayDays: number;
  config?: Record<string, any>;
}

const ACTION_OPTIONS = [
  { value: "delay", label: "Delay / Wait", icon: Timer, color: "text-rose-600 bg-rose-500/10" },
  { value: "auto_email", label: "Send Email", icon: Mail, color: "text-amber-600 bg-amber-500/10" },
  { value: "auto_sms", label: "Send SMS", icon: Send, color: "text-fuchsia-600 bg-fuchsia-500/10" },
  { value: "phone", label: "Phone Call", icon: Phone, color: "text-green-600 bg-green-500/10" },
  { value: "todo", label: "To Do", icon: CheckSquare, color: "text-orange-600 bg-orange-500/10" },
  { value: "webhook", label: "Webhook", icon: Webhook, color: "text-cyan-600 bg-cyan-500/10" },
  { value: "update_contact", label: "Update Contact", icon: UserCog, color: "text-indigo-600 bg-indigo-500/10" },
  { value: "add_tag", label: "Add Tag", icon: TagIcon, color: "text-teal-600 bg-teal-500/10" },
  { value: "remove_tag", label: "Remove Tag", icon: XCircle, color: "text-red-600 bg-red-500/10" },
  { value: "change_lead_type", label: "Change Lead Type", icon: ArrowRightLeft, color: "text-sky-600 bg-sky-500/10" },
  { value: "change_pipeline_stage", label: "Change Pipeline Stage", icon: GitBranch, color: "text-violet-600 bg-violet-500/10" },
  { value: "send_push", label: "Push Notification", icon: Bell, color: "text-yellow-600 bg-yellow-500/10" },
  { value: "assign_member", label: "Assign Team Member", icon: Users, color: "text-emerald-600 bg-emerald-500/10" },
  { value: "add_note", label: "Add Note", icon: StickyNote, color: "text-lime-600 bg-lime-500/10" },
  { value: "create_event", label: "Create Event", icon: CalendarPlus, color: "text-pink-600 bg-pink-500/10" },
  { value: "send_booking_link", label: "Send Booking Link", icon: Link2, color: "text-amber-700 bg-amber-600/10" },
];

interface FolderExpandedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folderId: string;
  folderName: string;
  actions: FolderAction[];
  onActionsChange: (folderId: string, actions: FolderAction[]) => void;
  onNameChange: (folderId: string, name: string) => void;
}

const FolderExpandedDialog = ({
  open, onOpenChange, folderId, folderName, actions, onActionsChange, onNameChange,
}: FolderExpandedDialogProps) => {
  const [showActionPicker, setShowActionPicker] = useState(false);

  const addAction = (actionType: string) => {
    const opt = ACTION_OPTIONS.find(a => a.value === actionType);
    const newAction: FolderAction = {
      id: `action-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actionType,
      name: opt?.label || "Untitled Action",
      delayDays: 0,
    };
    onActionsChange(folderId, [...actions, newAction]);
    setShowActionPicker(false);
  };

  const removeAction = (actionId: string) => {
    onActionsChange(folderId, actions.filter(a => a.id !== actionId));
  };

  const updateAction = (actionId: string, updates: Partial<FolderAction>) => {
    onActionsChange(folderId, actions.map(a => a.id === actionId ? { ...a, ...updates } : a));
  };

  const moveAction = (index: number, direction: "up" | "down") => {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= actions.length) return;
    const newActions = [...actions];
    [newActions[index], newActions[swapIndex]] = [newActions[swapIndex], newActions[index]];
    onActionsChange(folderId, newActions);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 flex items-center justify-center">
              <FolderOpen className="w-5 h-5 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-base">Module Folder</DialogTitle>
              <Input
                value={folderName}
                onChange={(e) => onNameChange(folderId, e.target.value)}
                className="mt-1 h-8 text-sm border-blue-300/40 focus-visible:ring-blue-500/30"
                placeholder="Folder name…"
              />
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-2 mt-2 min-h-0">
          {/* Sequence start indicator */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/10 border border-blue-300/30">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center shadow-md shadow-blue-500/30 shrink-0">
              <Play className="w-4 h-4 text-white ml-0.5" fill="white" />
            </div>
            <p className="text-xs font-bold text-blue-700 dark:text-blue-400">Sequence Start</p>
          </div>

          {/* Action list */}
          {actions.map((action, index) => {
            const opt = ACTION_OPTIONS.find(a => a.value === action.actionType);
            const Icon = opt?.icon || CheckSquare;
            const colorClasses = opt?.color || "text-muted-foreground bg-muted";
            const [textColor, bgColor] = colorClasses.split(" ");

            return (
              <div
                key={action.id}
                className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card hover:shadow-sm transition-shadow group"
              >
                {/* Drag handle / reorder */}
                <div className="flex flex-col gap-0.5 shrink-0">
                  <button
                    onClick={() => moveAction(index, "up")}
                    disabled={index === 0}
                    className="p-0.5 rounded hover:bg-muted disabled:opacity-30"
                  >
                    <GripVertical className="w-3 h-3 text-muted-foreground rotate-180" />
                  </button>
                  <button
                    onClick={() => moveAction(index, "down")}
                    disabled={index === actions.length - 1}
                    className="p-0.5 rounded hover:bg-muted disabled:opacity-30"
                  >
                    <GripVertical className="w-3 h-3 text-muted-foreground" />
                  </button>
                </div>

                {/* Icon */}
                <div className={`w-8 h-8 rounded-lg ${bgColor} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-4 h-4 ${textColor}`} />
                </div>

                {/* Name + type */}
                <div className="flex-1 min-w-0 space-y-1">
                  <Input
                    value={action.name}
                    onChange={(e) => updateAction(action.id, { name: e.target.value })}
                    className="h-7 text-xs border-none shadow-none p-0 focus-visible:ring-0"
                    placeholder="Action name…"
                  />
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${textColor}`}>
                      {opt?.label || action.actionType}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      • {action.delayDays === 0 ? "Immediately" : `After ${action.delayDays} day${action.delayDays !== 1 ? "s" : ""}`}
                    </span>
                  </div>
                </div>

                {/* Delay input */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Input
                    type="number"
                    min={0}
                    value={action.delayDays}
                    onChange={(e) => updateAction(action.id, { delayDays: parseInt(e.target.value) || 0 })}
                    className="w-14 h-7 text-xs text-center"
                  />
                  <span className="text-[10px] text-muted-foreground">days</span>
                </div>

                {/* Delete */}
                <button
                  onClick={() => removeAction(action.id)}
                  className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {/* Connector line */}
          {actions.length > 0 && (
            <div className="flex justify-center">
              <div className="w-0.5 h-4 bg-blue-300/40" />
            </div>
          )}

          {/* Add Action area */}
          {showActionPicker ? (
            <div className="border-2 border-dashed border-blue-300/40 rounded-xl p-3 space-y-2">
              <p className="text-xs font-semibold text-blue-600 mb-2">Select Action Type</p>
              <div className="grid grid-cols-2 gap-1.5">
                {ACTION_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const [textColor, bgColor] = opt.color.split(" ");
                  return (
                    <button
                      key={opt.value}
                      onClick={() => addAction(opt.value)}
                      className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/80 transition-colors text-left"
                    >
                      <div className={`w-6 h-6 rounded ${bgColor} flex items-center justify-center shrink-0`}>
                        <Icon className={`w-3 h-3 ${textColor}`} />
                      </div>
                      <span className="text-xs font-medium text-foreground">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowActionPicker(false)}
                className="w-full text-xs mt-1"
              >
                Cancel
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setShowActionPicker(true)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-blue-300/40 hover:border-blue-400/60 text-blue-500 hover:text-blue-600 transition-all text-xs font-medium hover:bg-blue-500/5"
            >
              <Plus className="w-4 h-4" />
              Add Action
            </button>
          )}

          {actions.length === 0 && (
            <p className="text-center text-xs text-muted-foreground py-4">
              No actions yet. Click "Add Action" to build your sequence.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FolderExpandedDialog;
