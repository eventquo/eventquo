import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, Palette } from "lucide-react";
import { toast } from "sonner";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";

interface EventTypeRow {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
}

const PRESET_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
  "#c9a96e", "#6b7280",
];

const EventTypeSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [types, setTypes] = useState<EventTypeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EventTypeRow | null>(null);
  const [form, setForm] = useState({ name: "", color: "#3b82f6" });
  const [saving, setSaving] = useState(false);

  const fetchTypes = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await (supabase.from("event_types" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any);
    setTypes((data as EventTypeRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTypes(); }, [orgId]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", color: "#3b82f6" });
    setShowForm(true);
  };

  const openEdit = (t: EventTypeRow) => {
    setEditing(t);
    setForm({ name: t.name, color: t.color });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !orgId) return;
    setSaving(true);
    if (editing) {
      await (supabase.from("event_types" as any).update({ name: form.name.trim(), color: form.color } as any).eq("id", editing.id) as any);
      toast.success("Event type updated");
    } else {
      await (supabase.from("event_types" as any).insert({ name: form.name.trim(), color: form.color, sort_order: types.length, org_id: orgId } as any) as any);
      toast.success("Event type created");
    }
    setSaving(false);
    setShowForm(false);
    fetchTypes();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this event type? Events using it will become uncategorized.")) return;
    await (supabase.from("event_types" as any).delete().eq("id", id) as any);
    toast.success("Deleted");
    fetchTypes();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-serif font-medium text-foreground">Event Types</h2>
          <p className="text-sm text-muted-foreground">Create event categories with colors for the calendar view.</p>
        </div>
        <Button onClick={openAdd} size="sm"><Plus className="w-4 h-4 mr-1.5" /> Add Type</Button>
      </div>

      {loading || orgLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : types.length === 0 ? (
        <div className="border border-dashed border-border rounded-lg p-8 text-center">
          <Palette className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No event types yet. Create one to categorize your events.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {types.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
              <div className="flex items-center gap-3">
                <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                <span className="text-sm font-medium text-foreground">{t.name}</span>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(t)}>
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(t.id)} className="text-muted-foreground hover:text-destructive">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Event Type" : "New Event Type"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Name</label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Wedding, Corporate, Social" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Color</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setForm({ ...form, color: c })}
                    className="w-8 h-8 rounded-full border-2 transition-all"
                    style={{
                      backgroundColor: c,
                      borderColor: form.color === c ? "hsl(var(--foreground))" : "transparent",
                      transform: form.color === c ? "scale(1.15)" : "scale(1)",
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-xs text-muted-foreground">Custom:</span>
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="w-8 h-8 rounded cursor-pointer" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !form.name.trim()}>
                {saving ? "Saving…" : editing ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EventTypeSettings;
