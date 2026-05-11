import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { X, Plus, Tag, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface TagRow {
  id: string;
  name: string;
  group_name: string | null;
  color: string;
}

interface Props {
  entityType: "contact" | "vendor";
  entityId: string;
  compact?: boolean;
}

const TagPicker = ({ entityType, entityId, compact = false }: Props) => {
  const [allTags, setAllTags] = useState<TagRow[]>([]);
  const [assignedTagIds, setAssignedTagIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const junctionTable = entityType === "contact" ? "contact_tags" : "vendor_tags";
  const fkColumn = entityType === "contact" ? "client_id" : "vendor_id";

  const fetchData = useCallback(async () => {
    const [{ data: tags }, { data: assigned }] = await Promise.all([
      (supabase.from("tags" as any) as any).select("id, name, group_name, color").eq("scope", entityType).order("name"),
      (supabase.from(junctionTable as any) as any).select("tag_id").eq(fkColumn, entityId),
    ]);
    setAllTags((tags as TagRow[]) || []);
    setAssignedTagIds(new Set((assigned || []).map((r: any) => r.tag_id)));
  }, [entityId, entityType, junctionTable, fkColumn]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const triggerFlows = async () => {
    try {
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      if (orgId) {
        await supabase.functions.invoke("process-flows", { body: { org_id: orgId } });
      }
    } catch (_) { /* best-effort */ }
  };

  const toggleTag = async (tagId: string) => {
    if (assignedTagIds.has(tagId)) {
      await (supabase.from(junctionTable as any) as any).delete().eq(fkColumn, entityId).eq("tag_id", tagId);
      setAssignedTagIds(prev => { const n = new Set(prev); n.delete(tagId); return n; });
    } else {
      const { error } = await (supabase.from(junctionTable as any) as any).insert({ [fkColumn]: entityId, tag_id: tagId });
      if (error) { toast.error("Failed to add tag"); return; }
      setAssignedTagIds(prev => new Set(prev).add(tagId));
      if (entityType === "contact") triggerFlows();
    }
  };

  const removeTag = async (tagId: string) => {
    await (supabase.from(junctionTable as any) as any).delete().eq(fkColumn, entityId).eq("tag_id", tagId);
    setAssignedTagIds(prev => { const n = new Set(prev); n.delete(tagId); return n; });
  };

  const createAndAssignTag = async () => {
    if (!search.trim()) return;
    setCreating(true);
    const { data: orgData } = await supabase.rpc("get_user_org_id");
    const orgId = orgData as string | null;
    if (!orgId) { toast.error("Could not determine organization"); setCreating(false); return; }
    const { data: newTag, error } = await ((supabase.from("tags" as any) as any).insert({ name: search.trim(), org_id: orgId, color: "#6b7280", scope: entityType } as any).select("id, name, group_name, color").single());
    if (error || !newTag) { toast.error("Failed to create tag"); setCreating(false); return; }
    // Assign it immediately
    await (supabase.from(junctionTable as any) as any).insert({ [fkColumn]: entityId, tag_id: newTag.id });
    setSearch("");
    setCreating(false);
    toast.success(`Tag "${newTag.name}" created & applied`);
    fetchData();
    if (entityType === "contact") triggerFlows();
  };

  const assignedTags = allTags.filter(t => assignedTagIds.has(t.id));
  const filteredTags = allTags.filter(t =>
    t.name.toLowerCase().includes(search.toLowerCase())
  );
  const exactMatch = allTags.some(t => t.name.toLowerCase() === search.trim().toLowerCase());

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {assignedTags.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-border bg-card"
        >
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
          {tag.name}
          <button
            onClick={(e) => { e.stopPropagation(); removeTag(tag.id); }}
            className="text-muted-foreground hover:text-destructive transition-colors ml-0.5"
          >
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            className={`inline-flex items-center gap-1 text-muted-foreground hover:text-accent transition-colors ${compact ? "p-1" : "px-2 py-0.5 rounded-full border border-dashed border-border hover:border-accent/40 text-[11px]"}`}
          >
            {compact ? <Tag className="w-3.5 h-3.5" /> : <><Plus className="w-3 h-3" /> Tag</>}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-2" align="start">
          <Input
            placeholder="Search tags…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 text-xs mb-2"
          />
          {filteredTags.length === 0 && !search.trim() ? (
            <p className="text-xs text-muted-foreground text-center py-2">
              No tags created yet. Type a name to create one.
            </p>
          ) : filteredTags.length === 0 && search.trim() ? (
            <div className="text-center py-2">
              <p className="text-xs text-muted-foreground mb-2">No matching tags.</p>
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={createAndAssignTag} disabled={creating}>
                {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                Create "{search.trim()}"
              </Button>
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {filteredTags.map((tag) => {
                const isAssigned = assignedTagIds.has(tag.id);
                return (
                  <button
                    key={tag.id}
                    onClick={() => toggleTag(tag.id)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left ${isAssigned ? "bg-accent/10 text-accent" : "hover:bg-muted text-foreground"}`}
                  >
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                    <span className="truncate flex-1">{tag.name}</span>
                    {tag.group_name && (
                      <span className="text-[10px] text-muted-foreground">{tag.group_name}</span>
                    )}
                    {isAssigned && <span className="text-accent text-[10px]">✓</span>}
                  </button>
                );
              })}
              {search.trim() && !exactMatch && (
                <button
                  onClick={createAndAssignTag}
                  disabled={creating}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-primary border-t border-border mt-1 pt-1.5"
                >
                  {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                  <span>Create "{search.trim()}"</span>
                </button>
              )}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default TagPicker;
