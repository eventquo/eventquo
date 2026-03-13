import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, Tag, FolderOpen, Palette, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { cn } from "@/lib/utils";

interface TagGroup {
  id: string;
  name: string;
  color: string;
  sort_order: number;
}

interface TagRow {
  id: string;
  name: string;
  group_id: string | null;
  group_name: string | null;
  color: string;
  created_at: string;
}

const PRESET_COLORS = [
  "#6b7280", "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#c9a96e",
];

/** Generate shade variations from a hex base color */
function generateShades(hex: string, count: number): string[] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  const shades: string[] = [];
  for (let i = 0; i < count; i++) {
    // Spread from 30% lightness offset to -20% (darker)
    const factor = 0.3 - (i / Math.max(count - 1, 1)) * 0.5;
    const nr = Math.min(255, Math.max(0, Math.round(r + (255 - r) * Math.max(factor, 0) - r * Math.abs(Math.min(factor, 0)))));
    const ng = Math.min(255, Math.max(0, Math.round(g + (255 - g) * Math.max(factor, 0) - g * Math.abs(Math.min(factor, 0)))));
    const nb = Math.min(255, Math.max(0, Math.round(b + (255 - b) * Math.max(factor, 0) - b * Math.abs(Math.min(factor, 0)))));
    shades.push(`#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`);
  }
  return shades;
}

/** Assign a shade from the group's palette based on tag index */
function getTagShade(groupColor: string, index: number, total: number): string {
  const shades = generateShades(groupColor, Math.max(total, 5));
  return shades[index % shades.length];
}

const TagSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [groups, setGroups] = useState<TagGroup[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Tag form
  const [showTagForm, setShowTagForm] = useState(false);
  const [editingTag, setEditingTag] = useState<TagRow | null>(null);
  const [tagForm, setTagForm] = useState({ name: "", group_id: "", color: "#6b7280" });
  const [saving, setSaving] = useState(false);

  // Group form
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroup, setEditingGroup] = useState<TagGroup | null>(null);
  const [groupForm, setGroupForm] = useState({ name: "", color: "#6b7280" });
  const [savingGroup, setSavingGroup] = useState(false);

  const fetchData = async () => {
    if (!orgId) return;
    setLoading(true);
    const [{ data: groupsData }, { data: tagsData }] = await Promise.all([
      (supabase.from("tag_groups" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any),
      (supabase.from("tags" as any).select("*").eq("org_id", orgId).order("name") as any),
    ]);
    setGroups((groupsData as TagGroup[]) || []);
    setTags((tagsData as TagRow[]) || []);
    // Expand all groups by default
    if (groupsData) setExpandedGroups(new Set((groupsData as TagGroup[]).map(g => g.id)));
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchData(); }, [orgId]);

  // ── Group CRUD ──
  const openAddGroup = () => {
    setEditingGroup(null);
    setGroupForm({ name: "", color: "#6b7280" });
    setShowGroupForm(true);
  };

  const openEditGroup = (group: TagGroup) => {
    setEditingGroup(group);
    setGroupForm({ name: group.name, color: group.color });
    setShowGroupForm(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupForm.name.trim() || !orgId) { toast.error("Group name is required"); return; }
    setSavingGroup(true);

    const payload: any = { name: groupForm.name.trim(), color: groupForm.color };

    if (editingGroup) {
      const { error } = await (supabase.from("tag_groups" as any) as any).update(payload).eq("id", editingGroup.id);
      if (error) {
        toast.error(error.message.includes("duplicate") ? "A group with this name already exists" : "Failed to update group");
      } else {
        // Update all tags in this group with new shade variations
        const groupTags = tags.filter(t => t.group_id === editingGroup.id);
        for (let i = 0; i < groupTags.length; i++) {
          const shade = getTagShade(groupForm.color, i, groupTags.length);
          await (supabase.from("tags" as any) as any).update({ color: shade }).eq("id", groupTags[i].id);
        }
        toast.success("Group updated — tag colors refreshed");
      }
    } else {
      payload.org_id = orgId;
      const { error } = await (supabase.from("tag_groups" as any) as any).insert(payload);
      if (error) {
        toast.error(error.message.includes("duplicate") ? "A group with this name already exists" : "Failed to create group");
      } else {
        toast.success("Group created");
      }
    }

    setSavingGroup(false);
    setShowGroupForm(false);
    setEditingGroup(null);
    fetchData();
  };

  const deleteGroup = async (group: TagGroup) => {
    const groupTagCount = tags.filter(t => t.group_id === group.id).length;
    const msg = groupTagCount > 0
      ? `Delete "${group.name}"? Its ${groupTagCount} tag(s) will become ungrouped.`
      : `Delete "${group.name}"?`;
    if (!window.confirm(msg)) return;
    await (supabase.from("tag_groups" as any) as any).delete().eq("id", group.id);
    toast.success("Group deleted");
    fetchData();
  };

  // ── Tag CRUD ──
  const openAddTag = (groupId?: string) => {
    setEditingTag(null);
    const group = groups.find(g => g.id === groupId);
    const groupTags = groupId ? tags.filter(t => t.group_id === groupId) : [];
    const shade = group ? getTagShade(group.color, groupTags.length, groupTags.length + 1) : "#6b7280";
    setTagForm({ name: "", group_id: groupId || "", color: shade });
    setShowTagForm(true);
  };

  const openEditTag = (tag: TagRow) => {
    setEditingTag(tag);
    setTagForm({ name: tag.name, group_id: tag.group_id || "", color: tag.color });
    setShowTagForm(true);
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagForm.name.trim() || !orgId) { toast.error("Tag name is required"); return; }
    setSaving(true);

    // If group changed, auto-assign a shade from the new group
    let color = tagForm.color;
    if (tagForm.group_id) {
      const group = groups.find(g => g.id === tagForm.group_id);
      if (group) {
        const groupTags = tags.filter(t => t.group_id === tagForm.group_id && t.id !== editingTag?.id);
        color = getTagShade(group.color, groupTags.length, groupTags.length + 1);
      }
    }

    const payload: any = {
      name: tagForm.name.trim(),
      group_id: tagForm.group_id || null,
      group_name: tagForm.group_id ? groups.find(g => g.id === tagForm.group_id)?.name || null : null,
      color,
    };

    if (editingTag) {
      const { error } = await (supabase.from("tags" as any) as any).update(payload).eq("id", editingTag.id);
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
    setShowTagForm(false);
    setEditingTag(null);
    fetchData();
  };

  const deleteTag = async (tag: TagRow) => {
    if (!window.confirm(`Delete "${tag.name}"? It will be removed from all contacts and vendors.`)) return;
    await (supabase.from("tags" as any) as any).delete().eq("id", tag.id);
    toast.success("Tag deleted");
    fetchData();
  };

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      next.has(groupId) ? next.delete(groupId) : next.add(groupId);
      return next;
    });
  };

  const ungroupedTags = tags.filter(t => !t.group_id);

  if (loading || orgLoading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-serif font-bold text-foreground">Tags</h2>
          <p className="text-sm text-muted-foreground">Organize tags into color-coded groups.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={openAddGroup} className="gap-2">
            <Palette className="w-4 h-4" /> New Group
          </Button>
          <Button size="sm" onClick={() => openAddTag()} className="gap-2">
            <Plus className="w-4 h-4" /> New Tag
          </Button>
        </div>
      </div>

      {groups.length === 0 && ungroupedTags.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-3">
            <Tag className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">No tags yet.</p>
          <p className="text-muted-foreground text-xs mb-4">Create a group first, then add tags inside it.</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={openAddGroup}>
            <Palette className="w-4 h-4" /> Create First Group
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tag groups */}
          {groups.map((group) => {
            const groupTags = tags.filter(t => t.group_id === group.id);
            const isExpanded = expandedGroups.has(group.id);
            return (
              <div key={group.id} className="border border-border rounded-xl overflow-hidden bg-card">
                {/* Group header */}
                <button
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors text-left"
                >
                  <span
                    className="w-4 h-4 rounded-md shrink-0 ring-1 ring-border"
                    style={{ backgroundColor: group.color }}
                  />
                  {isExpanded
                    ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  }
                  <span className="text-sm font-semibold text-foreground flex-1">{group.name}</span>
                  <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                    {groupTags.length} tag{groupTags.length !== 1 ? "s" : ""}
                  </span>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => openEditGroup(group)}
                      className="text-muted-foreground hover:text-accent transition-colors p-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteGroup(group)}
                      className="text-muted-foreground hover:text-destructive transition-colors p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </button>

                {/* Tags in group */}
                {isExpanded && (
                  <div className="px-4 pb-3 pt-1">
                    {groupTags.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic py-2">No tags in this group yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {groupTags.map((tag) => (
                          <div
                            key={tag.id}
                            className="group flex items-center gap-2 px-3 py-1.5 rounded-full border border-border hover:shadow-sm transition-all"
                            style={{ backgroundColor: tag.color + "1A" }}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: tag.color }}
                            />
                            <span className="text-sm font-medium text-foreground">{tag.name}</span>
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => openEditTag(tag)}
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
                    )}
                    <button
                      onClick={() => openAddTag(group.id)}
                      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors px-2 py-1 rounded-md hover:bg-muted"
                    >
                      <Plus className="w-3 h-3" /> Add tag
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Ungrouped tags */}
          {ungroupedTags.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FolderOpen className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">
                  Ungrouped
                </h3>
                <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                  {ungroupedTags.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {ungroupedTags.map((tag) => (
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
                        onClick={() => openEditTag(tag)}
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
          )}
        </div>
      )}

      {/* ── Group Dialog ── */}
      <Dialog open={showGroupForm} onOpenChange={(open) => { if (!open) { setShowGroupForm(false); setEditingGroup(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingGroup ? "Edit Group" : "New Tag Group"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveGroup} className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Group Name *</label>
              <Input
                placeholder="e.g. Priority, Region, Service Type"
                required
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Base Color</label>
              <p className="text-[10px] text-muted-foreground mb-2">Tags in this group will automatically get shade variations of this color.</p>
              <div className="flex items-center gap-2 flex-wrap">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setGroupForm({ ...groupForm, color: c })}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all",
                      groupForm.color === c ? "border-foreground scale-110" : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
                {/* Custom color picker — visually distinct */}
                <label
                  className={cn(
                    "relative w-8 h-8 rounded-full border-2 transition-all cursor-pointer overflow-hidden flex items-center justify-center",
                    !PRESET_COLORS.includes(groupForm.color) ? "border-foreground scale-110" : "border-dashed border-muted-foreground/50"
                  )}
                  style={{
                    background: !PRESET_COLORS.includes(groupForm.color)
                      ? groupForm.color
                      : "conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #3b82f6, #8b5cf6, #ec4899, #ef4444)"
                  }}
                  title="Pick a custom color"
                >
                  {PRESET_COLORS.includes(groupForm.color) && (
                    <Plus className="w-3.5 h-3.5 text-white drop-shadow-md" />
                  )}
                  <input
                    type="color"
                    value={groupForm.color}
                    onChange={(e) => setGroupForm({ ...groupForm, color: e.target.value })}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>
              {!PRESET_COLORS.includes(groupForm.color) && (
                <div className="mt-2">
                  <Input
                    value={groupForm.color}
                    onChange={(e) => setGroupForm({ ...groupForm, color: e.target.value })}
                    placeholder="#000000"
                    className="h-7 text-xs w-28 font-mono"
                    maxLength={7}
                  />
                </div>
              )}
              {/* Preview shades */}
              <div className="mt-3">
                <label className="text-[10px] text-muted-foreground mb-1 block">Preview — Tag shade variations</label>
                <div className="flex items-center gap-1.5">
                  {generateShades(groupForm.color, 6).map((shade, i) => (
                    <div
                      key={i}
                      className="w-6 h-6 rounded-full ring-1 ring-border"
                      style={{ backgroundColor: shade }}
                      title={shade}
                    />
                  ))}
                </div>
              </div>
            </div>
            <Button type="submit" disabled={savingGroup} className="w-full">
              {savingGroup ? "Saving…" : editingGroup ? "Save Changes" : "Create Group"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Tag Dialog ── */}
      <Dialog open={showTagForm} onOpenChange={(open) => { if (!open) { setShowTagForm(false); setEditingTag(null); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingTag ? "Edit Tag" : "New Tag"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveTag} className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Tag Name *</label>
              <Input
                placeholder="e.g. VIP, Preferred, Seasonal"
                required
                value={tagForm.name}
                onChange={(e) => setTagForm({ ...tagForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Group</label>
              <select
                value={tagForm.group_id}
                onChange={(e) => {
                  const gid = e.target.value;
                  const group = groups.find(g => g.id === gid);
                  const groupTags = gid ? tags.filter(t => t.group_id === gid && t.id !== editingTag?.id) : [];
                  const shade = group ? getTagShade(group.color, groupTags.length, groupTags.length + 1) : tagForm.color;
                  setTagForm({ ...tagForm, group_id: gid, color: shade });
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">No group (ungrouped)</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Color</label>
              {tagForm.group_id ? (
                <p className="text-[10px] text-muted-foreground">Color is auto-assigned from the group's palette.</p>
              ) : (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setTagForm({ ...tagForm, color: c })}
                        className={cn(
                          "w-7 h-7 rounded-full border-2 transition-all",
                          tagForm.color === c ? "border-foreground scale-110" : "border-transparent"
                        )}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <label
                      className={cn(
                        "relative w-8 h-8 rounded-full border-2 transition-all cursor-pointer overflow-hidden flex items-center justify-center",
                        !PRESET_COLORS.includes(tagForm.color) ? "border-foreground scale-110" : "border-dashed border-muted-foreground/50"
                      )}
                      style={{
                        background: !PRESET_COLORS.includes(tagForm.color)
                          ? tagForm.color
                          : "conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #3b82f6, #8b5cf6, #ec4899, #ef4444)"
                      }}
                      title="Pick a custom color"
                    >
                      {PRESET_COLORS.includes(tagForm.color) && (
                        <Plus className="w-3.5 h-3.5 text-white drop-shadow-md" />
                      )}
                      <input
                        type="color"
                        value={tagForm.color}
                        onChange={(e) => setTagForm({ ...tagForm, color: e.target.value })}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </label>
                  </div>
                  {!PRESET_COLORS.includes(tagForm.color) && (
                    <div className="mt-2">
                      <Input
                        value={tagForm.color}
                        onChange={(e) => setTagForm({ ...tagForm, color: e.target.value })}
                        placeholder="#000000"
                        className="h-7 text-xs w-28 font-mono"
                        maxLength={7}
                      />
                    </div>
                  )}
                </>
              )}
              {/* Color preview */}
              <div className="mt-2 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full ring-1 ring-border" style={{ backgroundColor: tagForm.color }} />
                <span className="text-xs font-mono text-muted-foreground">{tagForm.color}</span>
              </div>
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingTag ? "Save Changes" : "Create Tag"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TagSettings;
