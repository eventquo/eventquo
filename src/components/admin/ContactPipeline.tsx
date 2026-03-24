import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Plus, Pencil, X, Check, GripVertical, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface PipelineStage {
  id: string;
  name: string;
  color: string;
  sort_order: number;
}

interface ContactPipelineProps {
  clientId: string;
  clientType: string;
  currentStageId: string | null;
  orgId: string;
  onStageChange: (stageId: string | null) => void;
}

const PRESET_COLORS = [
  "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#ec4899", "#f97316", "#14b8a6", "#6b7280",
];

const ContactPipeline = ({ clientId, clientType, currentStageId, orgId, onStageChange }: ContactPipelineProps) => {
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#3b82f6");
  const [editingStage, setEditingStage] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchStages = async () => {
    const { data } = await (supabase
      .from("pipeline_stages" as any)
      .select("id, name, color, sort_order")
      .eq("org_id", orgId)
      .eq("client_type_key", clientType)
      .order("sort_order") as any);
    setStages((data as PipelineStage[]) || []);
  };

  useEffect(() => {
    if (orgId && clientType) fetchStages();
  }, [orgId, clientType]);

  const handleAddStage = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    const nextOrder = stages.length > 0 ? Math.max(...stages.map(s => s.sort_order)) + 1 : 0;
    const { error } = await (supabase.from("pipeline_stages" as any).insert({
      org_id: orgId,
      client_type_key: clientType,
      name: newName.trim(),
      color: newColor,
      sort_order: nextOrder,
    }) as any);
    setSaving(false);
    if (error) { toast.error("Failed to add stage"); return; }
    setNewName("");
    setAdding(false);
    fetchStages();
  };

  const handleUpdateStage = async (stageId: string) => {
    if (!editName.trim()) return;
    setSaving(true);
    const { error } = await (supabase.from("pipeline_stages" as any)
      .update({ name: editName.trim(), color: editColor })
      .eq("id", stageId) as any);
    setSaving(false);
    if (error) { toast.error("Failed to update stage"); return; }
    setEditingStage(null);
    fetchStages();
  };

  const handleDeleteStage = async (stageId: string) => {
    if (!confirm("Delete this pipeline stage?")) return;
    // If current contact is on this stage, clear it
    if (currentStageId === stageId) {
      await (supabase.from("clients").update({ pipeline_stage_id: null } as any).eq("id", clientId) as any);
      onStageChange(null);
    }
    await (supabase.from("pipeline_stages" as any).delete().eq("id", stageId) as any);
    fetchStages();
  };

  const handleSelectStage = async (stageId: string) => {
    if (editing) return;
    const newStageId = currentStageId === stageId ? null : stageId;
    const { error } = await (supabase.from("clients")
      .update({ pipeline_stage_id: newStageId } as any)
      .eq("id", clientId) as any);
    if (error) { toast.error("Failed to update stage"); return; }
    onStageChange(newStageId);
  };

  const currentIdx = stages.findIndex(s => s.id === currentStageId);

  if (stages.length === 0 && !editing) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">No pipeline stages defined for this contact type.</p>
        <Button variant="outline" size="sm" onClick={() => { setEditing(true); setAdding(true); }}>
          <Plus className="w-3.5 h-3.5 mr-1.5" /> Set Up Pipeline
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Pipeline Track */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pipeline</h3>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => { setEditing(!editing); setAdding(false); setEditingStage(null); }}
          >
            {editing ? <><X className="w-3 h-3 mr-1" /> Done</> : <><Pencil className="w-3 h-3 mr-1" /> Edit</>}
          </Button>
        </div>

        {/* Stage Steps */}
        <div className="flex items-stretch gap-0 overflow-x-auto pb-1">
          {stages.map((stage, idx) => {
            const isActive = stage.id === currentStageId;
            const isPast = currentIdx >= 0 && idx < currentIdx;
            const isFuture = currentIdx >= 0 && idx > currentIdx;

            return (
              <div key={stage.id} className="flex-1 min-w-0 relative group">
                {editingStage === stage.id ? (
                  <div className="p-2 space-y-2">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-7 text-xs"
                      autoFocus
                    />
                    <div className="flex gap-1 flex-wrap">
                      {PRESET_COLORS.map(c => (
                        <button
                          key={c}
                          className={cn("w-5 h-5 rounded-full border-2 transition-transform", editColor === c ? "border-foreground scale-110" : "border-transparent")}
                          style={{ backgroundColor: c }}
                          onClick={() => setEditColor(c)}
                        />
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" className="h-6 text-xs flex-1" onClick={() => handleUpdateStage(stage.id)} disabled={saving}>
                        <Check className="w-3 h-3 mr-1" /> Save
                      </Button>
                      <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => handleDeleteStage(stage.id)}>
                        <Trash2 className="w-3 h-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      if (editing) {
                        setEditingStage(stage.id);
                        setEditName(stage.name);
                        setEditColor(stage.color);
                      } else {
                        handleSelectStage(stage.id);
                      }
                    }}
                    className={cn(
                      "w-full text-center py-2.5 px-3 text-xs font-semibold transition-all relative",
                      "border-b-[3px]",
                      isActive && "text-white",
                      isPast && "opacity-80",
                      isFuture && !isActive && "opacity-50",
                      currentIdx < 0 && "opacity-70",
                      !editing && "hover:opacity-100 cursor-pointer",
                      editing && "cursor-pointer hover:bg-muted/50",
                    )}
                    style={{
                      backgroundColor: isActive ? stage.color : isPast ? `${stage.color}20` : "transparent",
                      borderBottomColor: isActive || isPast ? stage.color : `${stage.color}40`,
                      color: isActive ? "#fff" : stage.color,
                    }}
                  >
                    <span className="truncate block">{stage.name}</span>
                  </button>
                )}
              </div>
            );
          })}

          {/* Add stage button in edit mode */}
          {editing && !adding && (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center justify-center px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors border-b-[3px] border-dashed border-border min-w-[100px]"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add
            </button>
          )}
        </div>

        {/* Add new stage form */}
        {adding && (
          <div className="mt-3 p-3 rounded-lg border bg-muted/30 space-y-2">
            <Input
              placeholder="Stage name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-8 text-sm"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
            />
            <div className="flex gap-1.5 flex-wrap">
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  className={cn("w-6 h-6 rounded-full border-2 transition-transform", newColor === c ? "border-foreground scale-110" : "border-transparent")}
                  style={{ backgroundColor: c }}
                  onClick={() => setNewColor(c)}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={handleAddStage} disabled={saving || !newName.trim()}>
                <Check className="w-3.5 h-3.5 mr-1" /> Add Stage
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setNewName(""); }}>Cancel</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactPipeline;
