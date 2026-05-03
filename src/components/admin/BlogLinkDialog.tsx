import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Search, ExternalLink, FileText, Globe, Trash2 } from "lucide-react";
import { ROUTES } from "@/lib/routes";

interface PostRow { id: string; slug: string; title: string; category: string | null }

export interface BlogLinkResult {
  href: string;
  newTab: boolean;
  /** Optional text to insert when no selection exists */
  insertText?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialUrl?: string;
  initialNewTab?: boolean;
  hasSelection: boolean;
  onSubmit: (result: BlogLinkResult) => void;
  onRemove?: () => void;
}

const SITE_PAGES: { label: string; path: string; group?: string }[] = [
  { label: "Home", path: "/" },
  { label: "Pricing", path: ROUTES.pricing },
  { label: "Features", path: ROUTES.features },
  { label: "About", path: ROUTES.about },
  { label: "Contact", path: ROUTES.contact },
  { label: "Book a demo", path: ROUTES.demo },
  { label: "Help center", path: ROUTES.help },
  { label: "Blog", path: ROUTES.blog },
  { label: "Quo Modes", path: ROUTES.modes },
  { label: "Feature — Contacts", path: ROUTES.featureContacts, group: "Features" },
  { label: "Feature — Vendors", path: ROUTES.featureVendors, group: "Features" },
  { label: "Feature — Events", path: ROUTES.featureEvents, group: "Features" },
  { label: "Feature — Task Flows", path: ROUTES.featureTaskFlows, group: "Features" },
  { label: "Feature — Guest & Seating", path: ROUTES.featureGuestSeating, group: "Features" },
  { label: "Feature — Email Marketing", path: ROUTES.featureEmailMarketing, group: "Features" },
  { label: "Feature — Accounting", path: ROUTES.featureAccounting, group: "Features" },
  { label: "Feature — Mobile App", path: ROUTES.featureMobileApp, group: "Features" },
  { label: "Feature — AI Tools", path: ROUTES.featureAi, group: "Features" },
];

const detectInitialTab = (url: string): "external" | "post" | "page" => {
  if (!url) return "external";
  if (url.startsWith("/blog/")) return "post";
  if (url.startsWith("/")) return "page";
  return "external";
};

const BlogLinkDialog = ({
  open, onOpenChange, initialUrl = "", initialNewTab = false,
  hasSelection, onSubmit, onRemove,
}: Props) => {
  const [tab, setTab] = useState<"external" | "post" | "page">(detectInitialTab(initialUrl));
  const [url, setUrl] = useState(initialUrl);
  const [newTab, setNewTab] = useState(initialNewTab);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [postSearch, setPostSearch] = useState("");
  const [pageSearch, setPageSearch] = useState("");
  const [insertText, setInsertText] = useState("");

  useEffect(() => {
    if (!open) return;
    setTab(detectInitialTab(initialUrl));
    setUrl(initialUrl);
    setNewTab(initialNewTab);
    setPostSearch("");
    setPageSearch("");
    setInsertText("");
    (async () => {
      const { data } = await supabase
        .from("blog_posts")
        .select("id, slug, title, category")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(500);
      setPosts((data as PostRow[]) || []);
    })();
  }, [open, initialUrl, initialNewTab]);

  const filteredPosts = useMemo(() => {
    if (!postSearch.trim()) return posts;
    const q = postSearch.toLowerCase();
    return posts.filter(p =>
      p.title.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q),
    );
  }, [posts, postSearch]);

  const filteredPages = useMemo(() => {
    if (!pageSearch.trim()) return SITE_PAGES;
    const q = pageSearch.toLowerCase();
    return SITE_PAGES.filter(p =>
      p.label.toLowerCase().includes(q) || p.path.toLowerCase().includes(q),
    );
  }, [pageSearch]);

  const submit = (href: string, text?: string) => {
    if (!href.trim()) return;
    onSubmit({
      href: href.trim(),
      newTab,
      insertText: hasSelection ? undefined : (text || undefined),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Insert link</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as any)} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="external" className="gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" /> URL
            </TabsTrigger>
            <TabsTrigger value="post" className="gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Blog post
            </TabsTrigger>
            <TabsTrigger value="page" className="gap-1.5">
              <Globe className="w-3.5 h-3.5" /> Page
            </TabsTrigger>
          </TabsList>

          {/* External */}
          <TabsContent value="external" className="space-y-3 mt-4">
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
            {!hasSelection && (
              <div className="space-y-1.5">
                <Label htmlFor="link-text" className="text-xs">Link text (optional)</Label>
                <Input
                  id="link-text"
                  placeholder="What people see"
                  value={insertText}
                  onChange={e => setInsertText(e.target.value)}
                />
              </div>
            )}
          </TabsContent>

          {/* Blog post */}
          <TabsContent value="post" className="space-y-3 mt-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search published posts…"
                value={postSearch}
                onChange={e => setPostSearch(e.target.value)}
                className="pl-8 h-9 text-sm"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto border border-border rounded-md divide-y">
              {filteredPosts.length === 0 ? (
                <p className="text-xs text-muted-foreground px-3 py-4 text-center">
                  No published posts found.
                </p>
              ) : (
                filteredPosts.map(p => {
                  const href = `/blog/${p.slug}`;
                  const active = url === href;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setUrl(href); setInsertText(p.title); }}
                      onDoubleClick={() => submit(href, p.title)}
                      className={`w-full flex flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-muted/60 transition-colors ${
                        active ? "bg-primary/5" : ""
                      }`}
                    >
                      <span className="text-sm font-medium text-foreground truncate w-full">
                        {p.title}
                      </span>
                      <span className="text-[11px] text-muted-foreground truncate w-full">
                        {p.category ? `${p.category} · ` : ""}/blog/{p.slug}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </TabsContent>

          {/* Page */}
          <TabsContent value="page" className="space-y-3 mt-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search pages…"
                value={pageSearch}
                onChange={e => setPageSearch(e.target.value)}
                className="pl-8 h-9 text-sm"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto border border-border rounded-md divide-y">
              {filteredPages.map(p => {
                const active = url === p.path;
                return (
                  <button
                    key={p.path}
                    type="button"
                    onClick={() => { setUrl(p.path); setInsertText(p.label); }}
                    onDoubleClick={() => submit(p.path, p.label)}
                    className={`w-full flex flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-muted/60 transition-colors ${
                      active ? "bg-primary/5" : ""
                    }`}
                  >
                    <span className="text-sm font-medium text-foreground">{p.label}</span>
                    <span className="text-[11px] text-muted-foreground truncate w-full">{p.path}</span>
                  </button>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={newTab} onCheckedChange={setNewTab} />
            Open in new tab
          </label>
          {url && (
            <span className="text-[11px] text-muted-foreground truncate max-w-[55%]" title={url}>
              {url}
            </span>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {onRemove && initialUrl && (
            <Button
              variant="ghost"
              onClick={() => { onRemove(); onOpenChange(false); }}
              className="text-destructive hover:text-destructive mr-auto"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Remove link
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => submit(url, insertText)} disabled={!url.trim()}>
            Insert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default BlogLinkDialog;
