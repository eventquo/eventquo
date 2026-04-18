import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Tag, X, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";

interface TagRow { id: string; name: string; color: string | null }

interface Props {
  value?: string | null;
  onChange: (tagId: string | null) => void;
  label?: string;
}

const ClickTagPicker = ({ value, onChange, label = "Tag on click" }: Props) => {
  const [tags, setTags] = useState<TagRow[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("tags") as any)
        .select("id, name, color")
        .order("name");
      setTags((data as TagRow[]) || []);
    })();
  }, []);

  const selected = tags.find(t => t.id === value);
  const filtered = search ? tags.filter(t => t.name.toLowerCase().includes(search.toLowerCase())) : tags;

  return (
    <div className="space-y-1">
      <label className="text-xs flex items-center gap-1.5">
        <Tag className="w-3 h-3" />
        {label}
        <span className="text-muted-foreground font-normal text-[10px]">(optional)</span>
      </label>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="w-full h-9 flex items-center gap-2 px-2.5 rounded-md border border-input bg-background text-xs hover:bg-muted/50 transition-colors"
          >
            {selected ? (
              <>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: selected.color || "#9ca3af" }}
                />
                <span className="truncate flex-1 text-left text-foreground">{selected.name}</span>
                <X
                  className="w-3 h-3 text-muted-foreground hover:text-destructive"
                  onClick={(e) => { e.stopPropagation(); onChange(null); }}
                />
              </>
            ) : (
              <>
                <span className="flex-1 text-left text-muted-foreground">Select tag…</span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent className="p-2 w-64" align="start">
          <Input
            placeholder="Search tags…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-8 text-xs mb-2"
          />
          <div className="max-h-44 overflow-y-auto divide-y">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground px-2 py-3 text-center">No tags found.</p>
            ) : (
              filtered.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { onChange(t.id); setOpen(false); }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-muted/60 transition-colors rounded-sm ${
                    value === t.id ? "bg-primary/5" : ""
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: t.color || "#9ca3af" }}
                  />
                  <span className="truncate">{t.name}</span>
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default ClickTagPicker;
