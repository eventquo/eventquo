import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Plus, Trash2, Camera, AlertTriangle, Check, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ShotItem {
  id: string;
  title: string;
  priority: "high" | "medium" | "low";
  category: string;
  is_completed: boolean;
  notes: string | null;
  sort_order: number;
}

const PRIORITY_CAP = 0.2; // 20% high priority cap

const CATEGORIES = [
  "Getting Ready", "Ceremony", "Portraits", "Reception",
  "Details", "Family Formals", "First Look", "Dance", "Other"
];

const ShotListSection = ({ tripId }: { tripId: string }) => {
  const [shots, setShots] = useState<ShotItem[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", priority: "medium" as ShotItem["priority"], category: "Other", notes: "" });
  const [saving, setSaving] = useState(false);

  const fetchShots = async () => {
    const { data } = await (supabase.from("shot_list_items" as any) as any)
      .select("*")
      .eq("trip_id", tripId)
      .order("sort_order");
    setShots((data || []) as ShotItem[]);
  };

  useEffect(() => { fetchShots(); }, [tripId]);

  const highPriorityCount = shots.filter(s => s.priority === "high").length;
  const maxHighPriority = Math.max(1, Math.ceil(shots.length * PRIORITY_CAP));
  const highPriorityPct = shots.length > 0 ? (highPriorityCount / shots.length) * 100 : 0;
  const atCap = highPriorityCount >= maxHighPriority;

  const completedCount = shots.filter(s => s.is_completed).length;
  const completionPct = shots.length > 0 ? (completedCount / shots.length) * 100 : 0;

  const addShot = async () => {
    if (!form.title.trim()) return;
    if (form.priority === "high" && atCap) {
      toast.error(`High priority cap reached (max ${maxHighPriority} of ${shots.length} shots)`);
      return;
    }
    setSaving(true);
    await (supabase.from("shot_list_items" as any) as any).insert({
      trip_id: tripId,
      title: form.title.trim(),
      priority: form.priority,
      category: form.category,
      notes: form.notes.trim() || null,
      sort_order: shots.length,
    });
    setForm({ title: "", priority: "medium", category: "Other", notes: "" });
    setShowAdd(false);
    setSaving(false);
    fetchShots();
  };

  const toggleComplete = async (shot: ShotItem) => {
    await (supabase.from("shot_list_items" as any) as any)
      .update({ is_completed: !shot.is_completed })
      .eq("id", shot.id);
    fetchShots();
  };

  const deleteShot = async (id: string) => {
    await (supabase.from("shot_list_items" as any) as any).delete().eq("id", id);
    fetchShots();
    toast.success("Shot removed");
  };

  const groupedByCategory = CATEGORIES
    .map(cat => ({ cat, items: shots.filter(s => s.category === cat) }))
    .filter(g => g.items.length > 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Camera className="w-5 h-5 text-primary" /> Shot List
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {completedCount}/{shots.length} completed · {highPriorityCount}/{maxHighPriority} high priority used
          </p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)} className="gap-1.5">
          <Plus className="w-4 h-4" /> Add Shot
        </Button>
      </div>

      {/* Progress bars */}
      <div className="grid grid-cols-2 gap-4 mb-5">
        <div>
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Completion</span>
            <span>{Math.round(completionPct)}%</span>
          </div>
          <Progress value={completionPct} className="h-2" />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className={cn("text-muted-foreground", atCap && "text-destructive font-medium")}>
              High Priority {atCap && <AlertTriangle className="w-3 h-3 inline ml-0.5" />}
            </span>
            <span className={cn("text-muted-foreground", atCap && "text-destructive")}>{Math.round(highPriorityPct)}% / 20%</span>
          </div>
          <Progress value={Math.min(highPriorityPct, 100)} className={cn("h-2", atCap && "[&>div]:bg-destructive")} />
        </div>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="rounded-lg border border-border bg-muted/30 p-4 mb-4 space-y-3">
          <Input
            placeholder="Shot description (e.g., Bride's first look with bridesmaids)"
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            autoFocus
          />
          <div className="grid grid-cols-2 gap-3">
            <Select value={form.priority} onValueChange={v => setForm({ ...form, priority: v as ShotItem["priority"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="high" disabled={atCap}>🔴 High{atCap ? " (cap reached)" : ""}</SelectItem>
                <SelectItem value="medium">🟡 Medium</SelectItem>
                <SelectItem value="low">🟢 Low</SelectItem>
              </SelectContent>
            </Select>
            <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Input
            placeholder="Notes (optional)"
            value={form.notes}
            onChange={e => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button size="sm" onClick={addShot} disabled={saving || !form.title.trim()}>Add</Button>
          </div>
        </div>
      )}

      {/* Shot list grouped by category */}
      {shots.length === 0 ? (
        <div className="text-center py-10">
          <Camera className="w-10 h-10 text-muted-foreground/30 mx-auto mb-2" />
          <p className="text-muted-foreground text-sm">No shots in the list yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByCategory.map(({ cat, items }) => (
            <div key={cat}>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{cat}</h3>
              <div className="space-y-1">
                {items.map(shot => (
                  <div
                    key={shot.id}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-lg border transition-all",
                      shot.is_completed
                        ? "bg-muted/40 border-border/30"
                        : "bg-card border-border hover:shadow-sm"
                    )}
                  >
                    <button onClick={() => toggleComplete(shot)} className="shrink-0">
                      <div className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                        shot.is_completed
                          ? "bg-primary border-primary"
                          : "border-border hover:border-primary/50"
                      )}>
                        {shot.is_completed && <Check className="w-3 h-3 text-primary-foreground" />}
                      </div>
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className={cn(
                        "text-sm",
                        shot.is_completed && "line-through text-muted-foreground"
                      )}>
                        {shot.title}
                      </p>
                      {shot.notes && (
                        <p className="text-xs text-muted-foreground mt-0.5">{shot.notes}</p>
                      )}
                    </div>

                    <Badge
                      variant={shot.priority === "high" ? "destructive" : "secondary"}
                      className="text-[10px] shrink-0"
                    >
                      {shot.priority}
                    </Badge>

                    <button onClick={() => deleteShot(shot.id)} className="text-muted-foreground/40 hover:text-destructive transition-colors shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ShotListSection;
