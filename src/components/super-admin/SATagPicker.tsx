import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { X, Plus, Tag, Palette } from "lucide-react";
import { toast } from "sonner";

interface SATag {
  id: string;
  name: string;
  color: string;
}

type EntityType = "planner" | "lead" | "client";

interface Props {
  entityType: EntityType;
  entityId: string;
}

const JUNCTION_CONFIG: Record<EntityType, { table: string; fkColumn: string }> = {
  planner: { table: "sa_planner_tags", fkColumn: "org_id" },
  lead: { table: "sa_lead_tags", fkColumn: "profile_id" },
  client: { table: "sa_client_tags", fkColumn: "client_id" },
};

const PRESET_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4",
  "#3b82f6", "#8b5cf6", "#ec4899", "#6b7280",
];

const SATagPicker = ({ entityType, entityId }: Props) => {
  const [allTags, setAllTags] = useState<SATag[]>([]);
  const [assignedTagIds, setAssignedTagIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#3b82f6");

  const { table, fkColumn } = JUNCTION_CONFIG[entityType];

  const fetchData = useCallback(async () => {
    const [{ data: tags }, { data: assigned }] = await Promise.all([
      supabase.from("sa_tags" as any).select("id, name, color").order("name") as any,
      (supabase.from(table as any) as any).select("tag_id").eq(fkColumn, entityId),
    ]);
    setAllTags((tags as SATag[]) || []);
    setAssignedTagIds(new Set((assigned || []).map((r: any) => r.tag_id)));
  }, [entityId, entityType]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleTag = async (tagId: string) => {
    if (assignedTagIds.has(tagId)) {
      await (supabase.from(table as any) as any).delete().eq(fkColumn, entityId).eq("tag_id", tagId);
      setAssignedTagIds(prev => { const n = new Set(prev); n.delete(tagId); return n; });
    } else {
      const { error } = await (supabase.from(table as any) as any).insert({ [fkColumn]: entityId, tag_id: tagId });
      if (error) { toast.error("Failed to add tag"); return; }
      setAssignedTagIds(prev => new Set(prev).add(tagId));
    }
  };

  const removeTag = async (tagId: string) => {
    await (supabase.from(table as any) as any).delete().eq(fkColumn, entityId).eq("tag_id", tagId);
    setAssignedTagIds(prev => { const n = new Set(prev); n.delete(tagId); return n; });
  };

  const createTag = async () => {
    if (!newName.trim()) return;
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { data, error } = await (supabase.from("sa_tags" as any) as any)
      .insert({ name: newName.trim(), color: newColor, created_by: userData.user.id })
      .select("id, name, color")
      .single();
    if (error) { toast.error("Failed to create tag"); return; }
    setAllTags(prev => [...prev, data as SATag].sort((a, b) => a.name.localeCompare(b.name)));
    // Auto-assign to current entity
    await (supabase.from(table as any) as any).insert({ [fkColumn]: entityId, tag_id: (data as SATag).id });
    setAssignedTagIds(prev => new Set(prev).add((data as SATag).id));
    setNewName("");
    setCreating(false);
    toast.success("Tag created & assigned");
  };

  const deleteTag = async (tagId: string) => {
    await (supabase.from("sa_tags" as any) as any).delete().eq("id", tagId);
    setAllTags(prev => prev.filter(t => t.id !== tagId));
    setAssignedTagIds(prev => { const n = new Set(prev); n.delete(tagId); return n; });
  };

  const assignedTags = allTags.filter(t => assignedTagIds.has(t.id));
  const filteredTags = allTags.filter(t =>
    t.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {assignedTags.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
          style={{ backgroundColor: tag.color + "20", color: tag.color, border: `1px solid ${tag.color}40` }}
        >
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
          {tag.name}
          <button
            onClick={(e) => { e.stopPropagation(); removeTag(tag.id); }}
            className="hover:opacity-70 transition-opacity ml-0.5"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}

      <div className="relative">
        <button
          onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-[hsl(220,10%,50%)] hover:text-white border border-dashed border-[hsl(220,15%,25%)] hover:border-[hsl(210,100%,55%,0.4)] transition-colors"
        >
          <Plus className="w-3 h-3" /> Tag
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setCreating(false); }} />
            <div className="absolute left-0 top-full mt-1 z-50 w-56 bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-lg shadow-xl p-2">
              <input
                placeholder="Search tags…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] rounded px-2.5 py-1.5 text-xs text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)] mb-2"
              />

              <div className="max-h-48 overflow-y-auto space-y-0.5">
                {filteredTags.length === 0 && !creating && (
                  <p className="text-[10px] text-[hsl(220,10%,40%)] text-center py-2">No tags found</p>
                )}
                {filteredTags.map((tag) => {
                  const isAssigned = assignedTagIds.has(tag.id);
                  return (
                    <div key={tag.id} className="group flex items-center">
                      <button
                        onClick={() => toggleTag(tag.id)}
                        className={`flex-1 flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left ${isAssigned ? "text-white" : "text-[hsl(220,10%,65%)] hover:bg-[hsl(220,15%,18%)]"}`}
                      >
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                        <span className="truncate flex-1">{tag.name}</span>
                        {isAssigned && <span className="text-[hsl(210,100%,55%)] text-[10px]">✓</span>}
                      </button>
                      <button
                        onClick={() => deleteTag(tag.id)}
                        className="opacity-0 group-hover:opacity-100 text-[hsl(220,10%,40%)] hover:text-red-400 transition-all p-1"
                        title="Delete tag"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {creating ? (
                <div className="border-t border-[hsl(220,15%,22%)] mt-2 pt-2 space-y-2">
                  <input
                    autoFocus
                    placeholder="Tag name…"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && createTag()}
                    className="w-full bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] rounded px-2.5 py-1.5 text-xs text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
                  />
                  <div className="flex gap-1">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setNewColor(c)}
                        className={`w-5 h-5 rounded-full transition-all ${newColor === c ? "ring-2 ring-white ring-offset-1 ring-offset-[hsl(220,15%,13%)]" : "hover:scale-110"}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex gap-2 justify-end">
                    <button onClick={() => setCreating(false)} className="text-[10px] text-[hsl(220,10%,50%)] hover:text-white">Cancel</button>
                    <button onClick={createTag} disabled={!newName.trim()} className="text-[10px] text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,65%)] disabled:opacity-50 font-semibold">Create</button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setCreating(true)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-[hsl(210,100%,55%)] hover:bg-[hsl(220,15%,18%)] rounded transition-colors mt-1 border-t border-[hsl(220,15%,22%)] pt-2"
                >
                  <Plus className="w-3 h-3" /> Create new tag
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default SATagPicker;
