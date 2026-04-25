import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Save, ExternalLink, Upload, Loader2, X, ChevronDown, Maximize2, Minimize2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { Switch } from "@/components/ui/switch";
import { slugify, computeReadMinutes, BlogStatus } from "@/lib/blogUtils";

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
  const [seoOpen, setSeoOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const slugManuallyEdited = useRef(false);

  // Lock body scroll while fullscreen
  useEffect(() => {
    if (fullscreen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [fullscreen]);

  // Esc to exit fullscreen
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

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
      setPost({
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
        author_name: data.author_name || "",
        view_count: data.view_count || 0,
      });
      slugManuallyEdited.current = data.title !== "Untitled Post";
      setLoading(false);
    };
    load();
  }, [id, navigate]);

  const update = useCallback(<K extends keyof PostState>(key: K, val: PostState[K]) => {
    setPost((p) => (p ? { ...p, [key]: val } : p));
  }, []);

  const onTitleChange = (val: string) => {
    if (!post) return;
    setPost((p) => p ? {
      ...p,
      title: val,
      slug: slugManuallyEdited.current ? p.slug : slugify(val) || p.slug,
    } : p);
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
    if (!post.tags.includes(t)) {
      update("tags", [...post.tags, t]);
    }
    setTagInput("");
  };

  const removeTag = (t: string) => {
    if (!post) return;
    update("tags", post.tags.filter((x) => x !== t));
  };

  const save = async (publishNow = false) => {
    if (!post) return;
    if (!post.title.trim()) { toast.error("Title is required"); return; }
    if (!post.slug.trim()) { toast.error("Slug is required"); return; }

    setSaving(true);
    const updates: Record<string, unknown> = {
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt || null,
      cover_image_url: post.cover_image_url,
      content_html: post.content_html,
      category: post.category || null,
      tags: post.tags,
      status: publishNow ? "published" : post.status,
      seo_title: post.seo_title || null,
      seo_description: post.seo_description || null,
      seo_canonical: post.seo_canonical || null,
      seo_og_image: post.seo_og_image || null,
      seo_noindex: post.seo_noindex,
      read_minutes: computeReadMinutes(post.content_html),
      author_name: post.author_name || null,
    };

    if (publishNow && !post.published_at) {
      updates.published_at = new Date().toISOString();
    } else if (post.status === "scheduled" && post.published_at) {
      updates.published_at = post.published_at;
    } else if (post.status === "published" && post.published_at) {
      updates.published_at = post.published_at;
    }

    const { error } = await supabase.from("blog_posts").update(updates).eq("id", post.id);
    setSaving(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(publishNow ? "Post published!" : "Saved");
    if (publishNow) {
      setPost((p) => p ? { ...p, status: "published", published_at: p.published_at || new Date().toISOString() } : p);
    }
  };

  if (loading || !post) {
    return <div className="text-white/50 text-center py-20">Loading editor…</div>;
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

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <Link to="/super-admin/blog" className="inline-flex items-center gap-2 text-sm text-white/50 hover:text-white">
          <ArrowLeft className="w-4 h-4" /> Back to Posts
        </Link>
        <div className="flex items-center gap-2">
          {post.status === "published" && (
            <a
              href={`/blog/${post.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white/60 hover:text-white hover:bg-white/10"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View live
            </a>
          )}
          <button
            onClick={() => save(false)}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-white/10 text-white hover:bg-white/20 transition-colors disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Draft"}
          </button>
          <button
            onClick={() => save(true)}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-gradient-to-br from-blue-500 to-indigo-600 text-white hover:from-blue-400 hover:to-indigo-500 transition-all disabled:opacity-50"
          >
            {post.status === "published" ? "Update & Republish" : "Publish Now"}
          </button>
        </div>
      </div>

      {/* Hero card */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 space-y-4">
        <input
          type="text"
          value={post.title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Post title"
          className="w-full bg-transparent text-3xl font-bold text-white placeholder:text-white/20 focus:outline-none"
        />
        <div className="flex items-center gap-2 text-xs text-white/40">
          <span>eventquo.com/blog/</span>
          <input
            type="text"
            value={post.slug}
            onChange={(e) => onSlugChange(e.target.value)}
            className="flex-1 bg-white/[0.04] border border-white/10 rounded px-2 py-1 text-white/70 focus:outline-none focus:border-blue-500/50"
          />
        </div>

        {/* Cover */}
        <div>
          <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Cover Image</label>
          {post.cover_image_url ? (
            <div className="relative rounded-xl overflow-hidden">
              <img src={post.cover_image_url} alt="Cover" className="w-full max-h-72 object-cover" />
              <button
                onClick={() => update("cover_image_url", null)}
                className="absolute top-2 right-2 p-2 rounded-full bg-black/70 text-white hover:bg-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => coverInputRef.current?.click()}
              disabled={uploading}
              className="w-full py-12 rounded-xl border-2 border-dashed border-white/10 hover:border-white/30 hover:bg-white/[0.02] transition-all flex flex-col items-center gap-2 text-white/40 hover:text-white/70"
            >
              {uploading ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <>
                  <Upload className="w-6 h-6" />
                  <span className="text-sm">Click to upload cover image</span>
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
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-white/50 uppercase tracking-widest">Excerpt</label>
            <span className={`text-[11px] ${excerptCount > 160 ? "text-red-400" : "text-white/30"}`}>
              {excerptCount}/160
            </span>
          </div>
          <textarea
            value={post.excerpt}
            onChange={(e) => update("excerpt", e.target.value)}
            placeholder="A short summary that shows on cards and as a fallback meta description."
            rows={2}
            className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 resize-none"
          />
        </div>

        {/* Category + Author */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Category</label>
            <select
              value={post.category}
              onChange={(e) => update("category", e.target.value)}
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
            >
              <option value="">— No category —</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Author Name</label>
            <input
              type="text"
              value={post.author_name}
              onChange={(e) => update("author_name", e.target.value)}
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
            />
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Tags</label>
          <div className="flex flex-wrap gap-2 mb-2">
            {post.tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs">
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
            placeholder="Add a tag and press Enter"
            className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
          />
        </div>
      </div>

      {/* Content editor */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6">
        <div className="flex items-center justify-between mb-3">
          <label className="text-xs font-semibold text-white/50 uppercase tracking-widest">Content</label>
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            title="Open fullscreen editor"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
          </button>
        </div>
        <div className="bg-white rounded-lg overflow-hidden">
          <RichTextEditor
            content={post.content_html}
            onChange={(html) => update("content_html", html)}
            placeholder="Start writing your post…"
          />
        </div>
        <p className="text-[11px] text-white/30 mt-2">
          ~{computeReadMinutes(post.content_html)} min read · Insert images via the toolbar — they will be stored automatically.
        </p>
      </div>

      {/* Fullscreen editor overlay */}
      {fullscreen && (
        <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 md:px-8 py-3 border-b border-white/10 bg-slate-950/95 backdrop-blur">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                onClick={() => setFullscreen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white/60 hover:text-white hover:bg-white/10"
                title="Exit fullscreen (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" /> Exit
              </button>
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
              <span className="hidden md:inline text-[11px] text-white/40">
                ~{computeReadMinutes(post.content_html)} min read
              </span>
              <button
                onClick={() => save(false)}
                disabled={saving}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-white/10 text-white hover:bg-white/20 transition-colors disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Draft"}
              </button>
              <button
                onClick={() => save(true)}
                disabled={saving}
                className="px-3 py-1.5 rounded-md text-xs font-semibold bg-gradient-to-br from-blue-500 to-indigo-600 text-white hover:from-blue-400 hover:to-indigo-500 transition-all disabled:opacity-50"
              >
                {post.status === "published" ? "Update" : "Publish"}
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto px-4 md:px-8 py-6">
              <div className="bg-white rounded-xl overflow-hidden shadow-2xl min-h-[calc(100vh-160px)]">
                <RichTextEditor
                  content={post.content_html}
                  onChange={(html) => update("content_html", html)}
                  placeholder="Start writing your post…"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEO Block */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] overflow-hidden">
        <button
          onClick={() => setSeoOpen(!seoOpen)}
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-white/[0.02] transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-white">SEO & Social Sharing</span>
            <span className="text-xs text-white/40">Optimize how this post appears in search results.</span>
          </div>
          <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${seoOpen ? "rotate-180" : ""}`} />
        </button>
        {seoOpen && (
          <div className="px-6 pb-6 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-white/50 uppercase tracking-widest">Meta Title</label>
                <span className={`text-[11px] ${seoTitleCount > 60 ? "text-red-400" : "text-white/30"}`}>
                  {seoTitleCount}/60
                </span>
              </div>
              <input
                type="text"
                value={post.seo_title}
                onChange={(e) => update("seo_title", e.target.value)}
                placeholder={post.title || "Falls back to post title"}
                className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-white/50 uppercase tracking-widest">Meta Description</label>
                <span className={`text-[11px] ${seoDescCount > 160 ? "text-red-400" : "text-white/30"}`}>
                  {seoDescCount}/160
                </span>
              </div>
              <textarea
                value={post.seo_description}
                onChange={(e) => update("seo_description", e.target.value)}
                placeholder={post.excerpt || "Falls back to excerpt"}
                rows={2}
                className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 resize-none"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Canonical URL (optional)</label>
                <input
                  type="url"
                  value={post.seo_canonical}
                  onChange={(e) => update("seo_canonical", e.target.value)}
                  placeholder={`https://eventquo.com/blog/${post.slug}`}
                  className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">OG Image URL</label>
                <input
                  type="url"
                  value={post.seo_og_image}
                  onChange={(e) => update("seo_og_image", e.target.value)}
                  placeholder="Defaults to cover image"
                  className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
                />
              </div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-white/[0.04] border border-white/10">
              <div>
                <p className="text-sm font-medium text-white">Hide from search engines (noindex)</p>
                <p className="text-xs text-white/40">Use for time-sensitive or duplicate content.</p>
              </div>
              <Switch checked={post.seo_noindex} onCheckedChange={(v) => update("seo_noindex", v)} />
            </div>

            {/* Google preview */}
            <div className="rounded-lg bg-white p-4">
              <p className="text-xs text-gray-500 mb-1">eventquo.com › blog › {post.slug}</p>
              <p className="text-lg text-blue-700 font-medium leading-snug truncate">{seoTitlePreview || "Post title"}</p>
              <p className="text-sm text-gray-700 line-clamp-2">{seoDescPreview || "Meta description preview"}</p>
            </div>
          </div>
        )}
      </div>

      {/* Publish controls */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Status</label>
          <select
            value={post.status}
            onChange={(e) => update("status", e.target.value as BlogStatus)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          >
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="published">Published</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Publish Date</label>
          <input
            type="datetime-local"
            value={publishedDateValue}
            onChange={(e) => update("published_at", e.target.value ? new Date(e.target.value).toISOString() : null)}
            className="w-full bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/50"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-white/50 uppercase tracking-widest mb-2">Views</label>
          <div className="px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-sm text-white/60">
            {post.view_count}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminBlogEditor;
