import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface TemplateLike {
  id: string;
  name: string;
  subject?: string | null;
}

interface TemplatePickerListProps<T extends TemplateLike> {
  templates: T[];
  onSelect: (tpl: T) => void;
  emptyText?: string;
}

/**
 * Compact searchable template list for popovers.
 * Filters by template name + subject (case-insensitive).
 */
export function TemplatePickerList<T extends TemplateLike>({
  templates,
  onSelect,
  emptyText = "No templates match",
}: TemplatePickerListProps<T>) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.subject || "").toLowerCase().includes(q)
    );
  }, [templates, query]);

  return (
    <div className="flex flex-col">
      <div className="p-1.5 border-b border-border">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates…"
            className="h-7 text-xs pl-7"
            autoFocus
          />
        </div>
      </div>
      <div
        className="max-h-[260px] overflow-y-auto p-1.5 space-y-0.5 overscroll-contain"
        onWheel={(e) => e.stopPropagation()}
      >
        {filtered.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-4">{emptyText}</p>
        ) : (
          filtered.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => onSelect(tpl)}
              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors truncate text-foreground"
            >
              {tpl.name}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export default TemplatePickerList;
