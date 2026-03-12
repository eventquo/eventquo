import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, Tag, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";

interface TagRow {
  id: string;
  name: string;
  group_name: string | null;
  color: string;
  created_at: string;
}

const PRESET_COLORS = [
  "#6b7280", "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#c9a96e",
];

const TagSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TagRow | null>(null);
  const [form, setForm] = useState({ name: "", group_name: "", color: "#6b7280" });
  const [saving, setSaving] = useState(false);

  const fetchTags = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await (supabase.from("tags" as any).select("*").eq("org_id", orgId).order("group_name").order("name") as any);
    setTags((data as TagRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTags(); }, [orgId]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", group_name: "", color: "#6b7280" });
    setShowForm(true);
  };

  const openEdit = (tag: TagRow) => {
    setEditing(tag);
    setForm({ name: tag.name, group_name: tag.group_name || "", color: tag.color });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !orgId) { toast.error("Tag name is required"); return; }
    setSaving(true);

    const payload: any = {
      name: form.name.trim(),
      group_name: form.group_name.trim() || null,
      color: form.color,
    };

    if (editing) {
      const { error } = await (supabase.from("tags" as any) as any).update(payload).eq("id", editing.id);
      if (error) {
        toast.error(error.message.includes("duplicate") ? "A tag with this name already exists" : "Failed to update tag");
      } else {
        toast.success("Tag updated");
      }
    } else {
      payload.org_id = orgId;
      const { error } = await (supabase.from("tags" as any) as any).insert(payload);
      if (error) {
        toast.error(error.message.includes("duplicate") ? "A tag with this name already exists" : "Failed to create tag");
      } else {
        toast.success("Tag created");
      }
    }

    setSaving(false);
    setShowForm(false);
    setEditing(null);
    fetchTags();
  };

  const deleteTag = async (tag: TagRow) => {
    if (!window.confirm(`Delete "${tag.name}"? It will be removed from all contacts and vendors.`)) return;
    await (supabase.from("tags" as any) as any).delete().eq("id", tag.id);
    toast.success("Tag deleted");
    fetchTags();
  };

  const grouped = tags.reduce<Record<string, TagRow[]>>((acc, tag) => {
    const group = tag.group_name || "Ungrouped";
    if (!acc[group]) acc[group] = [];
    acc[group].push(tag);
    return acc;
  }, {});

  const groupNames = Object.keys(grouped).sort((a, b) => {
    if (a === "Ungrouped") return 1;
    if (b === "Ungrouped") return -1;
    return a.localeCompare(b);
  });

  const existingGroups = [...new Set(tags.map(t => t.group_name).filter(Boolean) as string[])].sort();

  if (loading || orgLoading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-serif font-bold text-foreground">Tags</h2>
          <p className="text-sm text-muted-foreground">Create and organize tags for contacts and vendors.</p>
        </div>
        <Button size="sm" onClick={openAdd} className="gap-2">
          <Plus className="w-4 h-4" /> New Tag
        </Button>
      </div>

      {tags.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-3">
            <Tag className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">No tags yet.</p>
          <p className="text-muted-foreground text-xs mb-4">Tags help you categorize contacts and vendors.</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Create First Tag
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupNames.map((groupName) => (
            <div key={groupName}>
              <div className="flex items-center gap-2 mb-2">
                <FolderOpen className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">
                  {groupName}
                </h3>
                <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {grouped[groupName].length}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {grouped[groupName].map((tag) => (
                  <div
                    key={tag.id}
                    className="group flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-card hover:shadow-sm transition-all"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span className="text-sm font-medium text-foreground">{tag.name}</span>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => openEdit(tag)}
                        className="text-muted-foreground hover:text-accent transition-colors p-0.5"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => deleteTag(tag)}
                        className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={(open) => { if (!open) { setShowForm(false); setEditing(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">{editing ? "Edit Tag" : "New Tag"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Tag Name *</label>
              <Input
                placeholder="e.g. VIP, Preferred, Seasonal"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Group (optional)</label>
              <Input
                placeholder="e.g. Priority, Region, Service Type"
                value={form.group_name}
                onChange={(e) => setForm({ ...form, group_name: e.target.value })}
                list="tag-groups"
              />
              {existingGroups.length > 0 && (
                <datalist id="tag-groups">
                  {existingGroups.map(g => <option key={g} value={g} />)}
                </datalist>
              )}
            </div>
            <div>
             <label className="text-xs text-muted-foreground mb-1 block">Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={`w-7 h-7 rounded-full border-2 transition-all ${form.color === c ? "border-foreground scale-110" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <label
                  className={`relative w-7 h-7 rounded-full border-2 transition-all cursor-pointer overflow-hidden ${!PRESET_COLORS.includes(form.color) ? "border-foreground scale-110" : "border-transparent"}`}
                  style={{ backgroundColor: form.color }}
                  title="Custom color"
                >
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>
              {!PRESET_COLORS.includes(form.color) && (
                <div className="mt-2">
                  <Input
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    placeholder="#000000"
                    className="h-7 text-xs w-28 font-mono"
                    maxLength={7}
                  />
                </div>
              )}
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editing ? "Save Changes" : "Create Tag"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TagSettings;
