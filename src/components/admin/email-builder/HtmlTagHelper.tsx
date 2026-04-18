import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Tag, Copy, Check, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

interface TagRow { id: string; name: string; color: string | null }

/**
 * Helper shown inside the HTML import dialog.
 * Lets the user search for a tag and copy its ID so they can paste a
 * `data-tag-id="<id>"` attribute onto any <a> tag in their imported HTML.
 */
const HtmlTagHelper = () => {
  const [tags, setTags] = useState<TagRow[]>([]);
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("tags") as any)
        .select("id, name, color")
        .order("name");
      setTags((data as TagRow[]) || []);
    })();
  }, []);

  const filtered = search
    ? tags.filter(t => t.name.toLowerCase().includes(search.toLowerCase()))
    : tags.slice(0, 12);

  const copy = async (tag: TagRow) => {
    const snippet = ` data-tag-id="${tag.id}"`;
    await navigator.clipboard.writeText(snippet);
    setCopiedId(tag.id);
    toast.success(`Copied — paste this attribute onto your <a> tag`);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <details className="mt-3 group rounded-lg border border-border bg-muted/30 overflow-hidden">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-foreground flex items-center gap-2 hover:bg-muted/50">
        <Tag className="w-3.5 h-3.5 text-primary" />
        Auto-tag contacts when they click a link
        <span className="ml-auto text-muted-foreground text-[10px] group-open:rotate-180 transition-transform">▾</span>
      </summary>
      <div className="px-3 py-2.5 border-t border-border space-y-2">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Add <code className="px-1 py-0.5 bg-background rounded border border-border">data-tag-id="..."</code>{" "}
          to any <code className="px-1 py-0.5 bg-background rounded border border-border">&lt;a&gt;</code>{" "}
          in your HTML. When a contact clicks, the tag is applied automatically.
        </p>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
          <Input
            placeholder="Search tags…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-7 text-xs pl-7"
          />
        </div>
        <div className="max-h-32 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-[11px] text-muted-foreground px-1 py-2 text-center">No tags found.</p>
          ) : (
            filtered.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => copy(t)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs hover:bg-background transition-colors"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: t.color || "#9ca3af" }}
                />
                <span className="truncate flex-1 text-foreground">{t.name}</span>
                {copiedId === t.id ? (
                  <Check className="w-3 h-3 text-icon-mint" />
                ) : (
                  <Copy className="w-3 h-3 text-muted-foreground" />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </details>
  );
};

export default HtmlTagHelper;
