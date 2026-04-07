import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, Palette, icons } from "lucide-react";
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
  icon: string | null;
  sort_order: number;
  created_at: string;
}

const PRESET_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
  "#c9a96e", "#6b7280",
];

const ICON_OPTIONS = [
  "calendar", "heart", "party-popper", "cake", "music", "mic", "sparkles",
  "gem", "wine", "gift", "star", "crown", "flower-2", "palette", "tent",
  "building-2", "trees", "mountain", "umbrella", "wand-2", "glasses",
  "camera", "utensils", "car", "plane", "hotel", "scissors", "video",
  "headphones", "lamp", "store", "truck", "hand-heart", "map-pin",
];

const LucideIcon = ({ name, ...props }: { name: string; className?: string; style?: React.CSSProperties }) => {
  const pascalName = name
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");
  const IconComponent = (icons as any)[pascalName];
  if (!IconComponent) return <Palette {...props} />;
  return <IconComponent {...props} />;
};

const EventTypeSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [types, setTypes] = useState<EventTypeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EventTypeRow | null>(null);
  const [form, setForm] = useState({ name: "", color: "#3b82f6", icon: "calendar" });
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
    setForm({ name: "", color: "#3b82f6", icon: "calendar" });
    setShowForm(true);
  };

  const openEdit = (t: EventTypeRow) => {
    setEditing(t);
    setForm({ name: t.name, color: t.color, icon: t.icon || "calendar" });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !orgId) return;
    setSaving(true);
    if (editing) {
      await (supabase.from("event_types" as any).update({ name: form.name.trim(), color: form.color, icon: form.icon } as any).eq("id", editing.id) as any);
      toast.success("Event type updated");
    } else {
      await (supabase.from("event_types" as any).insert({ name: form.name.trim(), color: form.color, icon: form.icon, sort_order: types.length, org_id: orgId } as any) as any);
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
          <p className="text-sm text-muted-foreground">Create event categories with icons and colors for the calendar view.</p>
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
                <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${t.color}20`, color: t.color }}>
                  <LucideIcon name={t.icon || "calendar"} className="w-4 h-4" />
                </span>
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

            {/* Icon Picker */}
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Icon</label>
              <div className="grid grid-cols-9 gap-1.5 max-h-[160px] overflow-y-auto p-1">
                {ICON_OPTIONS.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setForm({ ...form, icon: iconName })}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all border ${
                      form.icon === iconName
                        ? "border-primary bg-primary/10 text-primary scale-110"
                        : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <LucideIcon name={iconName} className="w-4 h-4" />
                  </button>
                ))}
              </div>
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

            {/* Preview */}
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Preview</label>
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${form.color}20`, color: form.color }}>
                  <LucideIcon name={form.icon} className="w-5 h-5" />
                </span>
                <span className="text-sm font-medium text-foreground">{form.name || "Event Type"}</span>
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
