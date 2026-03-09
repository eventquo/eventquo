import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Tag, X, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface TagRow {
  id: string;
  name: string;
  color: string;
}

interface EmailTagApplyProps {
  selectedTagId: string | null;
  onTagChange: (tagId: string | null) => void;
}

const EmailTagApply = ({ selectedTagId, onTagChange }: EmailTagApplyProps) => {
  const [tags, setTags] = useState<TagRow[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const fetchTags = useCallback(async () => {
    const { data } = await (supabase.from("tags" as any).select("id, name, color").order("name") as any);
    setTags((data as TagRow[]) || []);
  }, []);

  useEffect(() => { fetchTags(); }, [fetchTags]);

  const selectedTag = tags.find(t => t.id === selectedTagId);
  const filtered = tags.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
            <Tag className="w-3 h-3" />
            {selectedTag ? (
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: selectedTag.color || "#6b7280" }} />
                <span className="text-foreground">{selectedTag.name}</span>
              </span>
            ) : (
              "Apply tag after send"
            )}
            <ChevronDown className="w-3 h-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-52 p-2" align="start">
          <Input
            placeholder="Search tags…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 text-xs mb-2"
          />
          <div className="max-h-48 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-2">No tags found.</p>
            ) : (
              filtered.map(tag => (
                <button
                  key={tag.id}
                  onClick={() => {
                    onTagChange(tag.id === selectedTagId ? null : tag.id);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left ${
                    tag.id === selectedTagId ? "bg-accent/10 text-accent" : "hover:bg-muted text-foreground"
                  }`}
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                  <span className="truncate flex-1">{tag.name}</span>
                  {tag.id === selectedTagId && <span className="text-accent text-[10px]">✓</span>}
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
      {selectedTag && (
        <button
          onClick={() => onTagChange(null)}
          className="text-muted-foreground hover:text-destructive transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

/** Apply a tag to multiple contacts */
export const applyTagToContacts = async (tagId: string, clientIds: string[]) => {
  if (!tagId || clientIds.length === 0) return;
  for (let i = 0; i < clientIds.length; i += 50) {
    const batch = clientIds.slice(i, i + 50).map(clientId => ({
      client_id: clientId,
      tag_id: tagId,
    }));
    // Use upsert-like behavior: ignore conflicts
    await (supabase.from("contact_tags" as any) as any).insert(batch);
  }
  // Trigger flow processing for tag additions (org-scoped)
  const { data: orgId } = await supabase.rpc("get_user_org_id");
  if (orgId) {
    supabase.functions.invoke("process-flows", { body: { org_id: orgId } }).catch(() => {});
  }
};

export default EmailTagApply;
