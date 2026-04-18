import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tag, X } from "lucide-react";

interface TagRow { id: string; name: string; color: string | null }

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialUrl?: string;
  initialTagId?: string | null;
  /** Called with the chosen URL and tag ID (null = no tag). */
  onSubmit: (url: string, tagId: string | null) => void;
  /** Show the URL field (false when caller already manages it). */
  showUrl?: boolean;
}

const LinkTagDialog = ({ open, onOpenChange, initialUrl = "", initialTagId = null, onSubmit, showUrl = true }: Props) => {
  const [url, setUrl] = useState(initialUrl);
  const [tagId, setTagId] = useState<string | null>(initialTagId);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    setUrl(initialUrl);
    setTagId(initialTagId);
    setSearch("");
    (async () => {
      const { data } = await (supabase.from("tags") as any)
        .select("id, name, color")
        .order("name");
      setTags((data as TagRow[]) || []);
    })();
  }, [open, initialUrl, initialTagId]);

  const filtered = search
    ? tags.filter(t => t.name.toLowerCase().includes(search.toLowerCase()))
    : tags;

  const handleSubmit = () => {
    if (showUrl && !url.trim()) return;
    onSubmit(url.trim(), tagId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{showUrl ? "Insert link" : "Tag on click"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {showUrl && (
            <div className="space-y-1.5">
              <Label htmlFor="link-url" className="text-xs">URL</Label>
              <Input
                id="link-url"
                placeholder="https://example.com"
                value={url}
                onChange={e => setUrl(e.target.value)}
                autoFocus
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1.5">
              <Tag className="w-3 h-3" /> Apply tag when contact clicks this link
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>

            {tagId && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-primary/10 border border-primary/20 text-sm">
                <span className="font-medium text-foreground">
                  {tags.find(t => t.id === tagId)?.name || "Selected tag"}
                </span>
                <button
                  type="button"
                  onClick={() => setTagId(null)}
                  className="ml-auto text-muted-foreground hover:text-destructive"
                  aria-label="Remove tag"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <Input
              placeholder="Search tags…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="h-8 text-sm"
            />
            <div className="max-h-44 overflow-y-auto border border-border rounded-md divide-y">
              {filtered.length === 0 ? (
                <p className="text-xs text-muted-foreground px-3 py-3 text-center">No tags found.</p>
              ) : (
                filtered.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTagId(t.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60 transition-colors ${
                      tagId === t.id ? "bg-primary/5" : ""
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: t.color || "#9ca3af" }}
                    />
                    <span className="truncate">{t.name}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LinkTagDialog;
