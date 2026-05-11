import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tag, X, Plus, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

export interface LabelRow {
  id: string;
  name: string;
  color: string;
  group_id?: string | null;
}

export interface LabelGroupRow {
  id: string;
  name: string;
  color: string;
}

interface Props {
  orgId: string | null | undefined;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  labels: LabelRow[];
  groups: LabelGroupRow[];
  onRefresh: () => void | Promise<void>;
  compact?: boolean;
}

const PRESET_COLORS = ["#ef4444","#f97316","#eab308","#22c55e","#06b6d4","#3b82f6","#6366f1","#a855f7","#ec4899","#78716c"];

const ItineraryLabelPicker = ({ orgId, selectedIds, onChange, labels, groups, onRefresh, compact }: Props) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [newColor, setNewColor] = useState("#6366f1");
  const [newGroupId, setNewGroupId] = useState<string | "" | "__new">("");
  const [newGroupName, setNewGroupName] = useState("");
  const [showGroupMgr, setShowGroupMgr] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupColor, setEditGroupColor] = useState("#6366f1");

  const selected = useMemo(() => selectedIds.map(id => labels.find(l => l.id === id)).filter(Boolean) as LabelRow[], [selectedIds, labels]);
  const available = useMemo(() => labels.filter(l => !selectedIds.includes(l.id)), [labels, selectedIds]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return available;
    return available.filter(l => l.name.toLowerCase().includes(q));
  }, [available, search]);

  // Group filtered labels by group
  const grouped = useMemo(() => {
    const byGroup: Record<string, LabelRow[]> = {};
    const ungrouped: LabelRow[] = [];
    filtered.forEach(l => {
      if (l.group_id) {
        if (!byGroup[l.group_id]) byGroup[l.group_id] = [];
        byGroup[l.group_id].push(l);
      } else {
        ungrouped.push(l);
      }
    });
    return { byGroup, ungrouped };
  }, [filtered]);

  const exact = available.some(l => l.name.toLowerCase() === search.trim().toLowerCase());

  // Sync color when group is selected
  useEffect(() => {
    if (newGroupId && newGroupId !== "__new") {
      const g = groups.find(gr => gr.id === newGroupId);
      if (g) setNewColor(g.color);
    }
  }, [newGroupId, groups]);

  const createLabel = useCallback(async () => {
    const name = search.trim();
    if (!name || !orgId) return;
    setCreating(true);
    try {
      let groupId: string | null = null;
      if (newGroupId === "__new" && newGroupName.trim()) {
        const { data: g, error: gErr } = await (supabase.from("itinerary_label_groups" as any) as any)
          .insert({ org_id: orgId, name: newGroupName.trim(), color: newColor })
          .select("id")
          .single();
        if (gErr || !g) { toast.error("Failed to create group"); setCreating(false); return; }
        groupId = g.id;
      } else if (newGroupId) {
        groupId = newGroupId as string;
      }
      const { data: lab, error } = await (supabase.from("itinerary_labels" as any) as any)
        .insert({ org_id: orgId, name, color: newColor, group_id: groupId })
        .select("id")
        .single();
      if (error || !lab) { toast.error("Failed to create label"); setCreating(false); return; }
      onChange([...selectedIds, lab.id]);
      setSearch("");
      setNewGroupId("");
      setNewGroupName("");
      await onRefresh();
      toast.success(`Label "${name}" created`);
    } finally {
      setCreating(false);
    }
  }, [search, orgId, newColor, newGroupId, newGroupName, onChange, onRefresh, selectedIds]);

  const saveGroup = async () => {
    if (!editingGroupId || !editGroupName.trim() || !orgId) return;
    const isNew = editingGroupId === "__new__";
    if (isNew) {
      const { error } = await (supabase.from("itinerary_label_groups" as any) as any)
        .insert({ org_id: orgId, name: editGroupName.trim(), color: editGroupColor });
      if (error) { toast.error("Failed to create group"); return; }
    } else {
      const { error } = await (supabase.from("itinerary_label_groups" as any) as any)
        .update({ name: editGroupName.trim(), color: editGroupColor })
        .eq("id", editingGroupId);
      if (error) { toast.error("Failed to update group"); return; }
      // Sync color of all labels in this group
      await (supabase.from("itinerary_labels" as any) as any)
        .update({ color: editGroupColor })
        .eq("group_id", editingGroupId);
    }
    setEditingGroupId(null);
    setEditGroupName("");
    await onRefresh();
  };

  const deleteGroup = async (id: string) => {
    if (!window.confirm("Delete this group? Labels will become ungrouped.")) return;
    await (supabase.from("itinerary_label_groups" as any) as any).delete().eq("id", id);
    await onRefresh();
  };

  return (
    <div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-1.5">
          {selected.map(tag => (
            <span key={tag.id} className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border" style={{ backgroundColor: tag.color + "20", borderColor: tag.color + "40", color: tag.color }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
              {tag.name}
              <button type="button" onClick={() => onChange(selectedIds.filter(id => id !== tag.id))} className="hover:opacity-60 ml-0.5">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={`flex items-center gap-1.5 px-2 text-xs border border-input rounded-md hover:bg-muted/50 transition-colors w-full justify-start text-muted-foreground ${compact ? "h-7" : "h-8"}`}>
            <Tag className="w-3 h-3" /> Search or create label…
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-2" align="start">
          <div className="relative mb-2">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search labels…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-xs pl-7"
              autoFocus
              style={{ fontSize: "16px" }}
            />
          </div>

          <div className="max-h-[220px] overflow-y-auto space-y-2">
            {/* Grouped labels */}
            {groups.map(g => {
              const items = grouped.byGroup[g.id];
              if (!items || items.length === 0) return null;
              return (
                <div key={g.id}>
                  <div className="flex items-center gap-1.5 px-1 mb-0.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: g.color }} />
                    <span className="text-[10px] uppercase tracking-wide font-semibold text-muted-foreground">{g.name}</span>
                  </div>
                  <div className="space-y-0.5">
                    {items.map(t => (
                      <button key={t.id} type="button" onClick={() => { onChange([...selectedIds, t.id]); setSearch(""); }}
                        className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-xs hover:bg-muted transition-colors text-left">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {/* Ungrouped */}
            {grouped.ungrouped.length > 0 && (
              <div>
                {groups.length > 0 && (
                  <div className="px-1 mb-0.5"><span className="text-[10px] uppercase tracking-wide font-semibold text-muted-foreground">Other</span></div>
                )}
                <div className="space-y-0.5">
                  {grouped.ungrouped.map(t => (
                    <button key={t.id} type="button" onClick={() => { onChange([...selectedIds, t.id]); setSearch(""); }}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded-md text-xs hover:bg-muted transition-colors text-left">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {filtered.length === 0 && !search.trim() && (
              <p className="text-xs text-muted-foreground text-center py-3">No labels yet. Type a name to create one.</p>
            )}
            {filtered.length === 0 && search.trim() && (
              <p className="text-xs text-muted-foreground text-center py-2">No matching labels.</p>
            )}
          </div>

          {/* Create new */}
          {search.trim() && !exact && (
            <div className="border-t border-border/50 pt-2 mt-2 space-y-1.5">
              <p className="text-[10px] text-muted-foreground font-medium">Create "{search.trim()}"</p>
              <div className="flex items-center gap-1.5">
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="w-6 h-6 rounded-full border border-border shrink-0" style={{ backgroundColor: newColor }} />
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-2" align="start">
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_COLORS.map(c => (
                        <button key={c} type="button" onClick={() => setNewColor(c)} className={`w-5 h-5 rounded-full border-2 transition-all ${newColor === c ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                <select
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value as any)}
                  className="h-7 flex-1 text-[11px] bg-background border border-input rounded-md px-1.5"
                >
                  <option value="">No group</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                  <option value="__new">+ New group…</option>
                </select>
                <Button type="button" size="sm" onClick={createLabel} disabled={creating} className="h-7 px-2 text-[11px]">
                  {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                </Button>
              </div>
              {newGroupId === "__new" && (
                <Input
                  placeholder="New group name"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="h-7 text-[11px]"
                />
              )}
            </div>
          )}

          {/* Manage groups */}
          <div className="border-t border-border/50 pt-2 mt-2">
            <button type="button" onClick={() => setShowGroupMgr(s => !s)} className="text-[10px] text-muted-foreground hover:text-foreground">
              {showGroupMgr ? "Hide" : "Manage"} color groups
            </button>
            {showGroupMgr && (
              <div className="mt-1.5 space-y-1">
                {groups.map(g => (
                  <div key={g.id} className="flex items-center gap-1.5">
                    {editingGroupId === g.id ? (
                      <>
                        <Popover>
                          <PopoverTrigger asChild>
                            <button type="button" className="w-5 h-5 rounded-full border border-border shrink-0" style={{ backgroundColor: editGroupColor }} />
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-2" align="start">
                            <div className="flex flex-wrap gap-1.5">
                              {PRESET_COLORS.map(c => (
                                <button key={c} type="button" onClick={() => setEditGroupColor(c)} className={`w-5 h-5 rounded-full border-2 ${editGroupColor === c ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                        <Input value={editGroupName} onChange={(e) => setEditGroupName(e.target.value)} className="h-6 text-[11px] flex-1" />
                        <Button type="button" size="sm" onClick={saveGroup} className="h-6 px-2 text-[10px]">Save</Button>
                        <button type="button" onClick={() => setEditingGroupId(null)} className="text-muted-foreground"><X className="w-3 h-3" /></button>
                      </>
                    ) : (
                      <>
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
                        <span className="text-[11px] flex-1 truncate">{g.name}</span>
                        <button type="button" onClick={() => { setEditingGroupId(g.id); setEditGroupName(g.name); setEditGroupColor(g.color); }} className="text-muted-foreground hover:text-foreground text-[10px]">Edit</button>
                        <button type="button" onClick={() => deleteGroup(g.id)} className="text-muted-foreground hover:text-destructive"><X className="w-3 h-3" /></button>
                      </>
                    )}
                  </div>
                ))}
                {editingGroupId !== "__new__" ? (
                  <button type="button" onClick={() => { setEditingGroupId("__new__"); setEditGroupName(""); setEditGroupColor("#6366f1"); }} className="text-[10px] text-accent hover:underline">+ New group</button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" className="w-5 h-5 rounded-full border border-border shrink-0" style={{ backgroundColor: editGroupColor }} />
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-2" align="start">
                        <div className="flex flex-wrap gap-1.5">
                          {PRESET_COLORS.map(c => (
                            <button key={c} type="button" onClick={() => setEditGroupColor(c)} className={`w-5 h-5 rounded-full border-2 ${editGroupColor === c ? "border-foreground scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Input placeholder="Group name" value={editGroupName} onChange={(e) => setEditGroupName(e.target.value)} className="h-6 text-[11px] flex-1" />
                    <Button type="button" size="sm" onClick={saveGroup} className="h-6 px-2 text-[10px]">Add</Button>
                    <button type="button" onClick={() => setEditingGroupId(null)} className="text-muted-foreground"><X className="w-3 h-3" /></button>
                  </div>
                )}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default ItineraryLabelPicker;
