import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Plus, Pencil, X, Check, Trash2, Calendar, GripVertical } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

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
  stageDates?: Record<string, string>;
  onStageDatesChange?: (dates: Record<string, string>) => void;
}

const PRESET_COLORS = [
  "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#ec4899", "#f97316", "#14b8a6", "#6b7280",
];

const ColorPicker = ({ value, onChange }: { value: string; onChange: (c: string) => void }) => (
  <div className="flex items-center gap-1.5 flex-wrap">
    {PRESET_COLORS.map(c => (
      <button
        key={c}
        type="button"
        className={cn(
          "w-6 h-6 rounded-full border-2 transition-all hover:scale-110",
          value === c ? "border-foreground scale-110 ring-2 ring-offset-1 ring-offset-background" : "border-transparent"
        )}
        style={{ backgroundColor: c, boxShadow: value === c ? `0 0 0 2px ${c}40` : undefined }}
        onClick={() => onChange(c)}
      />
    ))}
    <label className="relative w-6 h-6 rounded-full overflow-hidden border-2 border-dashed border-muted-foreground/40 cursor-pointer hover:border-foreground transition-colors" title="Custom color">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
      <span
        className="absolute inset-[3px] rounded-full"
        style={{ backgroundColor: PRESET_COLORS.includes(value) ? "transparent" : value }}
      />
      {PRESET_COLORS.includes(value) && (
        <span className="absolute inset-0 flex items-center justify-center text-muted-foreground text-[8px] font-bold">#</span>
      )}
    </label>
  </div>
);

/* ─── Sortable stage item (edit mode only) ─── */
const SortableStageItem = ({
  stage,
  isEditing,
  editingStage,
  editName,
  editColor,
  setEditName,
  setEditColor,
  setEditingStage,
  handleUpdateStage,
  handleDeleteStage,
  saving,
  stageDate,
  onDateChange,
}: {
  stage: PipelineStage;
  isEditing: boolean;
  editingStage: string | null;
  editName: string;
  editColor: string;
  setEditName: (v: string) => void;
  setEditColor: (v: string) => void;
  setEditingStage: (id: string | null) => void;
  handleUpdateStage: (id: string) => void;
  handleDeleteStage: (id: string) => void;
  saving: boolean;
  stageDate?: string;
  onDateChange: (stageId: string, date: Date | undefined) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stage.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  if (editingStage === stage.id) {
    return (
      <div ref={setNodeRef} style={style} className="flex-1 min-w-[140px] p-2.5 rounded-lg border border-border bg-muted/30 space-y-2 mx-0.5">
        <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-7 text-xs" autoFocus />
        <ColorPicker value={editColor} onChange={setEditColor} />
        <div className="flex gap-1">
          <Button size="sm" className="h-6 text-xs flex-1" onClick={() => handleUpdateStage(stage.id)} disabled={saving}>
            <Check className="w-3 h-3 mr-1" /> Save
          </Button>
          <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => handleDeleteStage(stage.id)}>
            <Trash2 className="w-3 h-3 text-destructive" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div ref={setNodeRef} style={style} className="flex-1 min-w-0 flex flex-col gap-1">
      <div className="flex items-center gap-0.5">
        <button
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab active:cursor-grabbing p-0.5 text-muted-foreground/40 hover:text-muted-foreground transition-colors touch-none"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => {
            setEditingStage(stage.id);
            setEditName(stage.name);
            setEditColor(stage.color);
          }}
          className="flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-muted/50 transition-colors text-left"
        >
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />
          <span className="text-xs font-medium text-foreground truncate">{stage.name}</span>
        </button>
      </div>
      <StageDatePopover
        stageId={stage.id}
        stageDate={stageDate}
        onDateChange={onDateChange}
      />
    </div>
  );
};

const StageDatePopover = ({
  stageId,
  stageDate,
  onDateChange,
}: {
  stageId: string;
  stageDate?: string;
  onDateChange: (stageId: string, date: Date | undefined) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {stageDate ? (
          <button className="ml-6 flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-muted/50">
            <Calendar className="w-3 h-3" />
            {format(new Date(stageDate), "MMM d, yyyy")}
            <Pencil className="w-2.5 h-2.5 ml-0.5 opacity-50" />
          </button>
        ) : (
          <button className="ml-6 flex items-center gap-1 text-[10px] text-muted-foreground/70 hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-muted/50 border border-dashed border-border/60">
            <Calendar className="w-3 h-3" />
            Add date
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <CalendarPicker
          mode="single"
          selected={stageDate ? new Date(stageDate) : undefined}
          onSelect={(date) => {
            onDateChange(stageId, date);
            setOpen(false);
          }}
          initialFocus
          className={cn("p-3 pointer-events-auto")}
        />
        {stageDate && (
          <div className="border-t border-border p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full h-8 text-xs text-muted-foreground hover:text-destructive"
              onClick={() => {
                onDateChange(stageId, undefined);
                setOpen(false);
              }}
            >
              <X className="w-3.5 h-3.5 mr-1.5" />
              Clear date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

const ContactPipeline = ({ clientId, clientType, currentStageId, orgId, onStageChange, stageDates: externalDates, onStageDatesChange }: ContactPipelineProps) => {
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#3b82f6");
  const [editingStage, setEditingStage] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [saving, setSaving] = useState(false);
  const [localDates, setLocalDates] = useState<Record<string, string>>({});

  const stageDates = externalDates || localDates;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
    if (externalDates) return;
    (async () => {
      const { data } = await (supabase.from("clients").select("pipeline_stage_dates").eq("id", clientId).maybeSingle() as any);
      if (data?.pipeline_stage_dates && typeof data.pipeline_stage_dates === "object") {
        setLocalDates(data.pipeline_stage_dates as Record<string, string>);
      }
    })();
  }, [clientId, externalDates]);

  useEffect(() => {
    if (orgId && clientType) fetchStages();
  }, [orgId, clientType]);

  const updateStageDates = async (newDates: Record<string, string>) => {
    setLocalDates(newDates);
    onStageDatesChange?.(newDates);
    await (supabase.from("clients").update({ pipeline_stage_dates: newDates } as any).eq("id", clientId) as any);
  };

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
    if (currentStageId === stageId) {
      await (supabase.from("clients").update({ pipeline_stage_id: null } as any).eq("id", clientId) as any);
      onStageChange(null);
    }
    await (supabase.from("pipeline_stages" as any).delete().eq("id", stageId) as any);
    const newDates = { ...stageDates };
    delete newDates[stageId];
    updateStageDates(newDates);
    fetchStages();
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = stages.findIndex(s => s.id === active.id);
    const newIndex = stages.findIndex(s => s.id === over.id);
    const reordered = arrayMove(stages, oldIndex, newIndex);

    // Optimistic update
    setStages(reordered);

    // Persist new sort_order values
    const updates = reordered.map((s, i) =>
      (supabase.from("pipeline_stages" as any).update({ sort_order: i }).eq("id", s.id) as any)
    );
    await Promise.all(updates);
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

    if (newStageId) {
      const newDates = { ...stageDates, [newStageId]: new Date().toISOString() };
      updateStageDates(newDates);
    }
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

  const arrowSize = 14;

  return (
    <div className="rounded-xl border bg-card overflow-hidden shadow-sm group/pipeline">
      {/* Header */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between">
        <h3 className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">Pipeline</h3>
        <Button
          variant="ghost"
          size="sm"
          className={cn("h-6 text-[10px] px-2 transition-opacity", !editing && "opacity-0 group-hover/pipeline:opacity-100")}
          onClick={() => { setEditing(!editing); setAdding(false); setEditingStage(null); }}
        >
          {editing ? <><X className="w-3 h-3 mr-1" /> Done</> : <><Pencil className="w-3 h-3 mr-1" /> Edit</>}
        </Button>
      </div>

      {/* Edit mode: sortable list */}
      {editing ? (
        <div className="px-4 pb-4 pt-1">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={stages.map(s => s.id)} strategy={horizontalListSortingStrategy}>
              <div className="flex items-stretch gap-1">
                {stages.map(stage => (
                  <SortableStageItem
                    key={stage.id}
                    stage={stage}
                    isEditing={editing}
                    editingStage={editingStage}
                    editName={editName}
                    editColor={editColor}
                    setEditName={setEditName}
                    setEditColor={setEditColor}
                    setEditingStage={setEditingStage}
                    handleUpdateStage={handleUpdateStage}
                    handleDeleteStage={handleDeleteStage}
                    saving={saving}
                    stageDate={stageDates[stage.id]}
                    onDateChange={(stageId, date) => {
                      if (date) {
                        updateStageDates({ ...stageDates, [stageId]: date.toISOString() });
                      } else {
                        const next = { ...stageDates };
                        delete next[stageId];
                        updateStageDates(next);
                      }
                    }}
                  />
                ))}
                {!adding && (
                  <button
                    onClick={() => setAdding(true)}
                    className="flex items-center justify-center px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors rounded-lg border border-dashed border-border min-w-[60px]"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Add
                  </button>
                )}
              </div>
            </SortableContext>
          </DndContext>

          {adding && (
            <div className="mt-3 p-3 rounded-lg border bg-muted/30 space-y-2.5">
              <Input
                placeholder="Stage name..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="h-8 text-sm"
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
              />
              <ColorPicker value={newColor} onChange={setNewColor} />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleAddStage} disabled={saving || !newName.trim()}>
                  <Check className="w-3.5 h-3.5 mr-1" /> Add Stage
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setNewName(""); }}>Cancel</Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Scrollable pipeline track */}
          <div className="px-2 sm:px-4 pb-3 pt-1 overflow-x-auto">
            <div className="flex items-stretch" style={{ minWidth: stages.length > 4 ? `${stages.length * 90}px` : undefined }}>
              {stages.map((stage, idx) => {
                const isActive = stage.id === currentStageId;
                const isPast = currentIdx >= 0 && idx < currentIdx;
                const isReached = isActive || isPast;
                const isFirst = idx === 0;
                const isLast = idx === stages.length - 1;
                const stageDate = stageDates[stage.id];

                const bgColor = isReached ? stage.color : `${stage.color}15`;
                const textColor = isReached ? "#fff" : `${stage.color}90`;

                return (
                  <div
                    key={stage.id}
                    className="flex-1 min-w-[72px] relative flex flex-col items-stretch"
                  >
                    {/* Label */}
                    <span className="text-[9px] sm:text-[10px] font-medium text-muted-foreground truncate block px-1 mb-1">
                      {stage.name}
                    </span>
                    {/* Arrow segment */}
                    <button
                      onClick={() => handleSelectStage(stage.id)}
                      className={cn(
                        "w-full flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-medium transition-all relative",
                        "cursor-pointer hover:brightness-110",
                      )}
                      style={{
                        backgroundColor: bgColor,
                        color: textColor,
                        height: 36,
                        paddingLeft: isFirst ? 8 : arrowSize + 2,
                        paddingRight: isLast ? 8 : 2,
                        borderRadius: isFirst ? "8px 0 0 8px" : isLast ? "0 8px 8px 0" : 0,
                        clipPath: isFirst
                          ? `polygon(0 0, calc(100% - ${arrowSize}px) 0, 100% 50%, calc(100% - ${arrowSize}px) 100%, 0 100%)`
                          : isLast
                            ? `polygon(0 0, 100% 0, 100% 100%, 0 100%, ${arrowSize}px 50%)`
                            : `polygon(0 0, calc(100% - ${arrowSize}px) 0, 100% 50%, calc(100% - ${arrowSize}px) 100%, 0 100%, ${arrowSize}px 50%)`,
                      }}
                    >
                      {stageDate && isReached ? (
                        <>
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span className="truncate hidden sm:inline">{format(new Date(stageDate), "MMM d, yyyy")}</span>
                          <span className="truncate sm:hidden">{format(new Date(stageDate), "M/d")}</span>
                        </>
                      ) : (
                        <span className="truncate opacity-60">—</span>
                      )}
                    </button>

                    {!isFirst && (
                      <svg
                        className="absolute left-0 h-[36px] pointer-events-none"
                        style={{ top: "auto", bottom: 0 }}
                        width={arrowSize}
                        viewBox={`0 0 ${arrowSize} 36`}
                        preserveAspectRatio="none"
                      >
                        <polygon
                          points={`0,0 ${arrowSize},18 0,36`}
                          fill={bgColor}
                          opacity="0.3"
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ContactPipeline;
