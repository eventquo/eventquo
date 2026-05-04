import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Upload, Loader2, X, ChevronDown, Settings as SettingsIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { slugify, computeReadMinutes, BlogStatus } from "@/lib/blogUtils";
import BlogSeoScore from "@/components/admin/BlogSeoScore";

interface PostState {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_image_url: string | null;
  content_html: string;
  category: string;
  tags: string[];
  status: BlogStatus;
  published_at: string | null;
  seo_title: string;
  seo_description: string;
  seo_canonical: string;
  seo_og_image: string;
  seo_noindex: boolean;
  seo_focus_keyword: string;
  author_name: string;
  view_count: number;
}

const CATEGORIES = ["Event Planning", "Photography", "DJ & Entertainment", "Photo Booth", "Marketing", "Business", "Product Updates", "Tutorials"];

const SuperAdminBlogEditor = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [post, setPost] = useState<PostState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [autoSavedAt, setAutoSavedAt] = useState<Date | null>(null);
  const [seoOpen, setSeoOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const slugManuallyEdited = useRef(false);
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postRef = useRef<PostState | null>(null);

  // Lock body scroll while editor open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      const { data, error } = await supabase
        .from("blog_posts")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) {
        toast.error("Post not found");
        navigate("/super-admin/blog");
        return;
      }
      const p: PostState = {
        id: data.id,
        slug: data.slug,
        title: data.title,
        excerpt: data.excerpt || "",
        cover_image_url: data.cover_image_url,
        content_html: data.content_html || "",
        category: data.category || "",
        tags: data.tags || [],
        status: (data.status as BlogStatus) || "draft",
        published_at: data.published_at,
        seo_title: data.seo_title || "",
        seo_description: data.seo_description || "",
        seo_canonical: data.seo_canonical || "",
        seo_og_image: data.seo_og_image || "",
        seo_noindex: data.seo_noindex || false,
        seo_focus_keyword: (data as any).seo_focus_keyword || "",
        author_name: data.author_name || "",
        view_count: data.view_count || 0,
      };
      setPost(p);
      postRef.current = p;
      slugManuallyEdited.current = data.title !== "Untitled Post";
      setLoading(false);
    };
    load();
  }, [id, navigate]);

  const update = useCallback(<K extends keyof PostState>(key: K, val: PostState[K]) => {
    setPost((p) => {
      if (!p) return p;
      const next = { ...p, [key]: val };
      postRef.current = next;
      dirtyRef.current = true;
      return next;
    });
  }, []);

  const onTitleChange = (val: string) => {
    if (!post) return;
    setPost((p) => {
      if (!p) return p;
      const next = {
        ...p,
        title: val,
        slug: slugManuallyEdited.current ? p.slug : slugify(val) || p.slug,
      };
      postRef.current = next;
      dirtyRef.current = true;
      return next;
    });
  };

  const onSlugChange = (val: string) => {
    slugManuallyEdited.current = true;
    update("slug", slugify(val));
  };

  const uploadCoverImage = async (file: File) => {
    if (!file) return;
    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `blog-covers/${id}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("email-assets").upload(path, file, { upsert: true });
    if (upErr) {
      toast.error(upErr.message);
      setUploading(false);
      return;
    }
    const { data: urlData } = supabase.storage.from("email-assets").getPublicUrl(path);
    update("cover_image_url", urlData.publicUrl);
    setUploading(false);
    toast.success("Cover image uploaded");
  };

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (!t || !post) return;
    if (!post.tags.includes(t)) update("tags", [...post.tags, t]);
    setTagInput("");
  };
  const removeTag = (t: string) => {
    if (!post) return;
    update("tags", post.tags.filter((x) => x !== t));
  };

  const performSave = useCallback(async (publishNow: boolean, silent = false) => {
    const p = postRef.current;
    if (!p) return;
    if (!p.title.trim()) { if (!silent) toast.error("Title is required"); return; }
    if (!p.slug.trim()) { if (!silent) toast.error("Slug is required"); return; }

    setSaving(true);
    const updates: Record<string, unknown> = {
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt || null,
      cover_image_url: p.cover_image_url,
      content_html: p.content_html,
      category: p.category || null,
      tags: p.tags,
      status: publishNow ? "published" : p.status,
      seo_title: p.seo_title || null,
      seo_description: p.seo_description || null,
      seo_canonical: p.seo_canonical || null,
      seo_og_image: p.seo_og_image || null,
      seo_noindex: p.seo_noindex,
      seo_focus_keyword: p.seo_focus_keyword || null,
      read_minutes: computeReadMinutes(p.content_html),
      author_name: p.author_name || null,
    };
    if (publishNow && !p.published_at) {
      updates.published_at = new Date().toISOString();
    } else if (p.published_at) {
      updates.published_at = p.published_at;
    }

    const { error } = await supabase.from("blog_posts").update(updates).eq("id", p.id);
    setSaving(false);

    if (error) {
      if (!silent) toast.error(error.message);
      return;
    }
    dirtyRef.current = false;
    setAutoSavedAt(new Date());
    if (!silent) toast.success(publishNow ? "Post published!" : "Saved");
    if (publishNow) {
      setPost((cur) => cur ? { ...cur, status: "published", published_at: cur.published_at || new Date().toISOString() } : cur);
    }
  }, []);

  // Debounced auto-save
  useEffect(() => {
    if (!post || loading) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      if (dirtyRef.current) performSave(false, true);
    }, 1800);
    return () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current); };
  }, [post, loading, performSave]);

  if (loading || !post) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-950 text-white/50">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  const titleCount = post.title.length;
  const seoTitlePreview = post.seo_title || post.title;
  const seoDescPreview = post.seo_description || post.excerpt;
  const seoTitleCount = seoTitlePreview.length;
  const seoDescCount = seoDescPreview.length;
  const excerptCount = post.excerpt.length;
  const publishedDateValue = post.published_at
    ? new Date(post.published_at).toISOString().slice(0, 16)
    : "";

  const settingsPanel = (
    <div className="space-y-5 text-sm">
      {/* Status & dates */}
      <div className="space-y-3">
        <div>
          <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Status</label>
          <select
            value={post.status}
            onChange={(e) => update("status", e.target.value as BlogStatus)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          >
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="published">Published</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Publish date</label>
          <input
            type="datetime-local"
            value={publishedDateValue}
            onChange={(e) => update("published_at", e.target.value ? new Date(e.target.value).toISOString() : null)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          />
        </div>
        <div className="text-[11px] text-white/40">
          {post.view_count} views · ~{computeReadMinutes(post.content_html)} min read
        </div>
      </div>

      {/* Slug */}
      <div>
        <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">URL slug</label>
        <div className="flex items-center text-xs text-white/40">
          <span className="px-2 py-2 bg-white/[0.02] border border-r-0 border-white/10 rounded-l-md">/blog/</span>
          <input
            type="text"
            value={post.slug}
            onChange={(e) => onSlugChange(e.target.value)}
            className="flex-1 bg-white/[0.04] border border-white/10 rounded-r-md px-2 py-2 text-white/80 focus:outline-none focus:border-blue-500/50"
          />
        </div>
      </div>

      {/* Cover */}
      <div>
        <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Cover image</label>
        {post.cover_image_url ? (
          <div className="relative rounded-lg overflow-hidden">
            <img src={post.cover_image_url} alt="Cover" className="w-full max-h-40 object-cover" />
            <button
              onClick={() => update("cover_image_url", null)}
              className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => coverInputRef.current?.click()}
            disabled={uploading}
            className="w-full py-6 rounded-lg border-2 border-dashed border-white/10 hover:border-white/30 hover:bg-white/[0.02] transition-all flex flex-col items-center gap-1.5 text-white/40 hover:text-white/70"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
              <>
                <Upload className="w-5 h-5" />
                <span className="text-xs">Upload cover</span>
              </>
            )}
          </button>
        )}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadCoverImage(f);
            e.target.value = "";
          }}
        />
      </div>

      {/* Excerpt */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[11px] font-semibold text-white/50 uppercase tracking-widest">Excerpt</label>
          <span className={`text-[10px] ${excerptCount > 160 ? "text-red-400" : "text-white/30"}`}>{excerptCount}/160</span>
        </div>
        <textarea
          value={post.excerpt}
          onChange={(e) => update("excerpt", e.target.value)}
          placeholder="Short summary for cards and meta description."
          rows={3}
          className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 resize-none"
        />
      </div>

      {/* Category & Author */}
      <div className="grid grid-cols-1 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Category</label>
          <select
            value={post.category}
            onChange={(e) => update("category", e.target.value)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          >
            <option value="">— No category —</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Author</label>
          <input
            type="text"
            value={post.author_name}
            onChange={(e) => update("author_name", e.target.value)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          />
        </div>
      </div>

      {/* Tags */}
      <div>
        <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">Tags</label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {post.tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs">
              #{t}
              <button onClick={() => removeTag(t)} className="hover:text-white">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }}
          onBlur={addTag}
          placeholder="Add tag, press Enter"
          className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
        />
      </div>

      {/* SEO Score */}
      <BlogSeoScore
        keyword={post.seo_focus_keyword}
        onKeywordChange={(v) => update("seo_focus_keyword", v)}
        title={post.title}
        slug={post.slug}
        metaDescription={post.seo_description}
        metaTitle={post.seo_title}
        excerpt={post.excerpt}
        contentHtml={post.content_html}
      />

      {/* SEO */}
      <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] overflow-hidden">
        <button
          onClick={() => setSeoOpen(!seoOpen)}
          className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/[0.02] transition-colors"
        >
          <span className="text-sm font-semibold text-white">SEO & Sharing</span>
          <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${seoOpen ? "rotate-180" : ""}`} />
        </button>
        {seoOpen && (
          <div className="px-3 pb-3 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-widest">Meta title</label>
                <span className={`text-[10px] ${seoTitleCount > 60 ? "text-red-400" : "text-white/30"}`}>{seoTitleCount}/60</span>
              </div>
              <input
                type="text"
                value={post.seo_title}
                onChange={(e) => update("seo_title", e.target.value)}
                placeholder={post.title || "Falls back to title"}
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-widest">Meta description</label>
                <span className={`text-[10px] ${seoDescCount > 160 ? "text-red-400" : "text-white/30"}`}>{seoDescCount}/160</span>
              </div>
              <textarea
                value={post.seo_description}
                onChange={(e) => update("seo_description", e.target.value)}
                placeholder={post.excerpt || "Falls back to excerpt"}
                rows={2}
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 resize-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1">Canonical URL</label>
              <input
                type="url"
                value={post.seo_canonical}
                onChange={(e) => update("seo_canonical", e.target.value)}
                placeholder={`https://eventquo.com/blog/${post.slug}`}
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1">OG image URL</label>
              <input
                type="url"
                value={post.seo_og_image}
                onChange={(e) => update("seo_og_image", e.target.value)}
                placeholder="Defaults to cover image"
                className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="flex items-center justify-between p-2 rounded-md bg-white/[0.04] border border-white/10">
              <div>
                <p className="text-xs font-medium text-white">Hide from search (noindex)</p>
              </div>
              <Switch checked={post.seo_noindex} onCheckedChange={(v) => update("seo_noindex", v)} />
            </div>
            <div className="rounded-md bg-white p-3">
              <p className="text-[10px] text-gray-500 mb-0.5">eventquo.com › blog › {post.slug}</p>
              <p className="text-sm text-blue-700 font-medium leading-snug truncate">{seoTitlePreview || "Post title"}</p>
              <p className="text-xs text-gray-700 line-clamp-2">{seoDescPreview || "Meta description preview"}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
      {/* Top bar */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 md:px-6 py-2.5 border-b border-white/10 bg-slate-950/95 backdrop-blur">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            to="/super-admin/blog"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-white/60 hover:text-white hover:bg-white/10"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Posts</span>
          </Link>
          <div className="hidden md:block h-5 w-px bg-white/10" />
          <input
            type="text"
            value={post.title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Post title"
            className="flex-1 min-w-0 bg-transparent text-base md:text-lg font-semibold text-white placeholder:text-white/20 focus:outline-none truncate"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden lg:inline text-[11px] text-white/40">
            {saving ? "Saving…" : autoSavedAt ? `Saved ${autoSavedAt.toLocaleTimeString()}` : ""}
          </span>
          {post.status === "published" && (
            <a
              href={`/blog/${post.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-white/60 hover:text-white hover:bg-white/10"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View
            </a>
          )}
          <button
            onClick={() => performSave(false)}
            disabled={saving}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white/10 text-white hover:bg-white/20 transition-colors disabled:opacity-50"
          >
            {saving ? "…" : "Save"}
          </button>
          <button
            onClick={() => performSave(true)}
            disabled={saving}
            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-gradient-to-br from-blue-500 to-indigo-600 text-white hover:from-blue-400 hover:to-indigo-500 transition-all disabled:opacity-50"
          >
            {post.status === "published" ? "Update" : "Publish"}
          </button>
          {/* Mobile settings */}
          <Sheet>
            <SheetTrigger asChild>
              <button className="lg:hidden p-1.5 rounded-md text-white/60 hover:text-white hover:bg-white/10">
                <SettingsIcon className="w-4 h-4" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[340px] sm:w-[360px] bg-slate-950 border-l border-white/10 text-white overflow-y-auto">
              <div className="pt-4">{settingsPanel}</div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      {/* Workspace */}
      <div className="flex-1 min-h-0 flex">
        {/* Canvas */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-gradient-to-b from-slate-950 to-slate-900">
          <div className="mx-auto my-6 max-w-3xl px-4">
            <div className="bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden">
              <RichTextEditor
                content={post.content_html}
                onChange={(html) => update("content_html", html)}
                placeholder="Start writing your post…"
                linkVariant="blog"
              />
            </div>
            <p className="text-[11px] text-white/30 mt-3 text-center">
              {titleCount} title chars · ~{computeReadMinutes(post.content_html)} min read
            </p>
          </div>
        </main>

        {/* Right rail (desktop) */}
        <aside className="hidden lg:block w-[340px] shrink-0 border-l border-white/10 bg-slate-950/60 overflow-y-auto p-5">
          {settingsPanel}
        </aside>
      </div>
    </div>
  );
};

export default SuperAdminBlogEditor;
