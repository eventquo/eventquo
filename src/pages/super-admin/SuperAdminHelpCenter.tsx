import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import RichTextEditor from "@/components/admin/RichTextEditor";
import {
  Plus, Pencil, Trash2, GripVertical, Eye, EyeOff,
  BookOpen, FileText, Loader2, ExternalLink, FolderOpen,
} from "lucide-react";

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
}

interface Article {
  id: string;
  category_id: string | null;
  title: string;
  slug: string;
  body: string;
  excerpt: string | null;
  is_published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const slugify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const ICONS = [
  "book-open", "file-text", "lightbulb", "settings", "credit-card",
  "users", "zap", "help-circle", "layout-dashboard", "mail", "calendar",
];

const SuperAdminHelpCenter = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("articles");

  // Category dialog
  const [catDialog, setCatDialog] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catIcon, setCatIcon] = useState("book-open");
  const [catSaving, setCatSaving] = useState(false);

  // Article dialog
  const [artDialog, setArtDialog] = useState(false);
  const [editArt, setEditArt] = useState<Article | null>(null);
  const [artTitle, setArtTitle] = useState("");
  const [artSlug, setArtSlug] = useState("");
  const [artBody, setArtBody] = useState("");
  const [artExcerpt, setArtExcerpt] = useState("");
  const [artCategoryId, setArtCategoryId] = useState<string | null>(null);
  const [artPublished, setArtPublished] = useState(false);
  const [artSaving, setArtSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    const [{ data: cats }, { data: arts }] = await Promise.all([
      (supabase.from("help_categories") as any).select("*").order("sort_order"),
      (supabase.from("help_articles") as any).select("*").order("sort_order"),
    ]);
    setCategories(cats || []);
    setArticles(arts || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── CATEGORY CRUD ──
  const openCatDialog = (cat?: Category) => {
    if (cat) {
      setEditCat(cat);
      setCatName(cat.name);
      setCatSlug(cat.slug);
      setCatDesc(cat.description || "");
      setCatIcon(cat.icon || "book-open");
    } else {
      setEditCat(null);
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      setCatIcon("book-open");
    }
    setCatDialog(true);
  };

  const saveCat = async () => {
    if (!catName.trim()) return;
    setCatSaving(true);
    const slug = catSlug.trim() || slugify(catName);
    const payload = { name: catName.trim(), slug, description: catDesc.trim() || null, icon: catIcon };

    if (editCat) {
      const { error } = await (supabase.from("help_categories") as any).update(payload).eq("id", editCat.id);
      if (error) { toast.error(error.message); setCatSaving(false); return; }
    } else {
      const { error } = await (supabase.from("help_categories") as any).insert({ ...payload, sort_order: categories.length });
      if (error) { toast.error(error.message); setCatSaving(false); return; }
    }
    toast.success(editCat ? "Category updated" : "Category created");
    setCatDialog(false);
    setCatSaving(false);
    fetchAll();
  };

  const deleteCat = async (id: string) => {
    if (!confirm("Delete this category? Articles will be uncategorized.")) return;
    await (supabase.from("help_categories") as any).delete().eq("id", id);
    toast.success("Category deleted");
    fetchAll();
  };

  // ── ARTICLE CRUD ──
  const openArtDialog = (art?: Article) => {
    if (art) {
      setEditArt(art);
      setArtTitle(art.title);
      setArtSlug(art.slug);
      setArtBody(art.body);
      setArtExcerpt(art.excerpt || "");
      setArtCategoryId(art.category_id);
      setArtPublished(art.is_published);
    } else {
      setEditArt(null);
      setArtTitle("");
      setArtSlug("");
      setArtBody("");
      setArtExcerpt("");
      setArtCategoryId(null);
      setArtPublished(false);
    }
    setArtDialog(true);
  };

  const saveArt = async () => {
    if (!artTitle.trim()) return;
    setArtSaving(true);
    const slug = artSlug.trim() || slugify(artTitle);
    const payload = {
      title: artTitle.trim(),
      slug,
      body: artBody,
      excerpt: artExcerpt.trim() || null,
      category_id: artCategoryId || null,
      is_published: artPublished,
    };

    if (editArt) {
      const { error } = await (supabase.from("help_articles") as any).update(payload).eq("id", editArt.id);
      if (error) { toast.error(error.message); setArtSaving(false); return; }
    } else {
      const { error } = await (supabase.from("help_articles") as any).insert({ ...payload, sort_order: articles.length });
      if (error) { toast.error(error.message); setArtSaving(false); return; }
    }
    toast.success(editArt ? "Article updated" : "Article created");
    setArtDialog(false);
    setArtSaving(false);
    fetchAll();
  };

  const deleteArt = async (id: string) => {
    if (!confirm("Delete this article?")) return;
    await (supabase.from("help_articles") as any).delete().eq("id", id);
    toast.success("Article deleted");
    fetchAll();
  };

  const togglePublish = async (art: Article) => {
    await (supabase.from("help_articles") as any).update({ is_published: !art.is_published }).eq("id", art.id);
    toast.success(art.is_published ? "Article unpublished" : "Article published");
    fetchAll();
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Help Center</h1>
          <p className="text-sm text-muted-foreground">Manage public documentation & walkthroughs</p>
        </div>
        <a href="/help-center-for-event-planners" target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
          View public page <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="articles" className="gap-1.5"><FileText className="w-3.5 h-3.5" /> Articles ({articles.length})</TabsTrigger>
          <TabsTrigger value="categories" className="gap-1.5"><FolderOpen className="w-3.5 h-3.5" /> Categories ({categories.length})</TabsTrigger>
        </TabsList>

        {/* ── ARTICLES TAB ── */}
        <TabsContent value="articles" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => openArtDialog()} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> New Article
            </Button>
          </div>

          {articles.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No articles yet. Create your first one!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {articles.map(art => (
                <div key={art.id} className="flex items-center gap-3 px-4 py-3 border rounded-lg bg-card">
                  <GripVertical className="w-4 h-4 text-muted-foreground shrink-0 opacity-40" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-foreground truncate">{art.title}</p>
                      {art.is_published ? (
                        <Badge variant="default" className="text-[10px] px-1.5 py-0 bg-emerald-100 text-emerald-700 border-0">Published</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">Draft</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {categories.find(c => c.id === art.category_id)?.name || "Uncategorized"} · /{art.slug}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => togglePublish(art)}>
                      {art.is_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openArtDialog(art)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteArt(art.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── CATEGORIES TAB ── */}
        <TabsContent value="categories" className="mt-4 space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => openCatDialog()} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> New Category
            </Button>
          </div>

          {categories.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No categories yet. Create your first one!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {categories.map(cat => (
                <div key={cat.id} className="flex items-center gap-3 px-4 py-3 border rounded-lg bg-card">
                  <GripVertical className="w-4 h-4 text-muted-foreground shrink-0 opacity-40" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{cat.name}</p>
                    <p className="text-xs text-muted-foreground">/{cat.slug} · {articles.filter(a => a.category_id === cat.id).length} articles</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openCatDialog(cat)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteCat(cat.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── CATEGORY DIALOG ── */}
      <Dialog open={catDialog} onOpenChange={setCatDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editCat ? "Edit Category" : "New Category"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Name</label>
              <Input value={catName} onChange={e => { setCatName(e.target.value); if (!editCat) setCatSlug(slugify(e.target.value)); }} placeholder="Getting Started" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Slug</label>
              <Input value={catSlug} onChange={e => setCatSlug(e.target.value)} placeholder="getting-started" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Description</label>
              <Textarea value={catDesc} onChange={e => setCatDesc(e.target.value)} rows={2} placeholder="Brief description…" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Icon</label>
              <Select value={catIcon} onValueChange={setCatIcon}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ICONS.map(icon => (
                    <SelectItem key={icon} value={icon}>{icon}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatDialog(false)}>Cancel</Button>
            <Button onClick={saveCat} disabled={catSaving || !catName.trim()}>
              {catSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
              {editCat ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── ARTICLE DIALOG ── */}
      <Dialog open={artDialog} onOpenChange={setArtDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" onPointerDownOutside={e => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editArt ? "Edit Article" : "New Article"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-foreground">Title</label>
                <Input value={artTitle} onChange={e => { setArtTitle(e.target.value); if (!editArt) setArtSlug(slugify(e.target.value)); }} placeholder="How to create an event" />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Slug</label>
                <Input value={artSlug} onChange={e => setArtSlug(e.target.value)} placeholder="how-to-create-an-event" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-foreground">Category</label>
                <Select value={artCategoryId || "none"} onValueChange={v => setArtCategoryId(v === "none" ? null : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Uncategorized</SelectItem>
                    {categories.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end gap-3">
                <div className="flex items-center gap-2">
                  <Switch checked={artPublished} onCheckedChange={setArtPublished} />
                  <label className="text-sm text-foreground">{artPublished ? "Published" : "Draft"}</label>
                </div>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Excerpt (search preview)</label>
              <Textarea value={artExcerpt} onChange={e => setArtExcerpt(e.target.value)} rows={2} placeholder="Short summary shown in search results…" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Body</label>
              <RichTextEditor content={artBody} onChange={setArtBody} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArtDialog(false)}>Cancel</Button>
            <Button onClick={saveArt} disabled={artSaving || !artTitle.trim()}>
              {artSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
              {editArt ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminHelpCenter;
