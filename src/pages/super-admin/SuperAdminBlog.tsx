import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Download, Search, Eye, Edit3, Copy, Trash2, ExternalLink, Power } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { listAllArticles, getArticle } from "@/lib/heycatch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface PostRow {
  id: string;
  slug: string;
  title: string;
  status: string;
  published_at: string | null;
  author_name: string | null;
  view_count: number;
  category: string | null;
  updated_at: string;
}

const statusStyles: Record<string, string> = {
  draft: "bg-white/10 text-white/60",
  scheduled: "bg-amber-500/20 text-amber-300",
  published: "bg-emerald-500/20 text-emerald-300",
};

const SuperAdminBlog = () => {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("blog_posts")
      .select("id,slug,title,status,published_at,author_name,view_count,category,updated_at")
      .order("updated_at", { ascending: false });
    if (error) toast.error(error.message);
    setPosts((data as PostRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (search && !p.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [posts, search, statusFilter]);

  const createNew = async () => {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    let authorName: string | null = null;
    if (userId) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userId)
        .maybeSingle();
      authorName = prof?.full_name || null;
    }
    const slug = `new-post-${Date.now().toString(36)}`;
    const { data, error } = await supabase
      .from("blog_posts")
      .insert({
        slug,
        title: "Untitled Post",
        content_html: "",
        status: "draft",
        author_id: userId,
        author_name: authorName,
      })
      .select("id")
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }
    navigate(`/super-admin/blog/${data.id}`);
  };

  const [importing, setImporting] = useState(false);
  const importFromHeyCatch = async () => {
    setImporting(true);
    try {
      const articles = await listAllArticles();
      const { data: existing } = await supabase.from("blog_posts").select("slug");
      const have = new Set((existing || []).map((r: { slug: string }) => r.slug));
      const fresh = articles.filter((a) => a.slug && !have.has(a.slug));
      const { data: userData } = await supabase.auth.getUser();
      let added = 0;
      for (const a of fresh) {
        const { article } = await getArticle(a.slug);
        const full = article || a;
        const { error } = await supabase.from("blog_posts").insert({
          slug: full.slug,
          title: full.title || "Untitled Post",
          content_html: full.content_html || "",
          excerpt: full.meta_description || "",
          seo_description: full.meta_description || "",
          cover_image_url: full.hero_image_url || full.featured_image || null,
          status: "draft",
          author_id: userData.user?.id,
        });
        if (!error) added++;
      }
      toast.success(added ? `Imported ${added} new post${added === 1 ? "" : "s"} as drafts` : "No new HeyCatch posts to import");
      load();
    } catch (e) {
      toast.error("Could not reach HeyCatch");
    } finally {
      setImporting(false);
    }
  };

  const duplicatePost = async (id: string) => {
    const { data: src, error } = await supabase
      .from("blog_posts")
      .select("*")
      .eq("id", id)
      .single();
    if (error || !src) { toast.error("Could not load post"); return; }
    const newSlug = `${src.slug}-copy-${Date.now().toString(36)}`;
    const { id: _id, created_at, updated_at, view_count, ...rest } = src;
    const { error: insertErr } = await supabase
      .from("blog_posts")
      .insert({ ...rest, slug: newSlug, title: `${src.title} (Copy)`, status: "draft", published_at: null });
    if (insertErr) { toast.error(insertErr.message); return; }
    toast.success("Post duplicated");
    load();
  };

  const togglePublish = async (post: PostRow) => {
    const newStatus = post.status === "published" ? "draft" : "published";
    const updates: Record<string, unknown> = { status: newStatus };
    if (newStatus === "published" && !post.published_at) {
      updates.published_at = new Date().toISOString();
    }
    const { error } = await supabase.from("blog_posts").update(updates).eq("id", post.id);
    if (error) { toast.error(error.message); return; }
    toast.success(newStatus === "published" ? "Post published" : "Post unpublished");
    load();
  };

  const deletePost = async (id: string) => {
    const { error } = await supabase.from("blog_posts").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Post deleted");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Blog</h1>
          <p className="text-sm text-white/50">Write and publish marketing content for the EventQuo blog.</p>
        </div>
        <div className="flex gap-2">
        <button
          onClick={importFromHeyCatch}
          disabled={importing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-white text-sm font-semibold hover:bg-white/10 transition-all disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> {importing ? "Importing…" : "Import from HeyCatch"}
        </button>
        <button
          onClick={createNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-sm font-semibold shadow-lg shadow-blue-500/25 hover:from-blue-400 hover:to-indigo-500 transition-all"
        >
          <Plus className="w-4 h-4" /> New Post
        </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search posts…"
            className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder:text-white/30 text-base sm:text-sm focus:outline-none focus:border-blue-500/50"
          />
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10 overflow-x-auto">
          {[
            { v: "all", label: "All" },
            { v: "draft", label: "Drafts" },
            { v: "scheduled", label: "Scheduled" },
            { v: "published", label: "Published" },
          ].map((opt) => (
            <button
              key={opt.v}
              onClick={() => setStatusFilter(opt.v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === opt.v ? "bg-white/10 text-white" : "text-white/50 hover:text-white/80"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile cards */}
      <div className="lg:hidden space-y-2">
        {loading ? (
          <div className="text-center py-12 text-white/40">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-white/40 rounded-xl border border-white/[0.06]">No posts yet. Click "New Post" to get started.</div>
        ) : filtered.map((p) => (
          <div key={p.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link to={`/super-admin/blog/${p.id}`} className="text-white font-medium hover:text-blue-400 break-words">
                  {p.title}
                </Link>
                <div className="text-[11px] text-white/30 mt-0.5 break-all">/{p.slug}</div>
              </div>
              <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusStyles[p.status] || "bg-white/10 text-white/60"}`}>
                {p.status}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/50">
              <span>{p.category || "No category"}</span>
              <span>{p.published_at ? new Date(p.published_at).toLocaleDateString() : "Not published"}</span>
              <span>{p.author_name || "—"}</span>
              <span>{p.view_count} views</span>
            </div>
            <div className="flex items-center gap-1 pt-2 border-t border-white/[0.06]">
              <Link to={`/super-admin/blog/${p.id}`} className="p-2 rounded-lg hover:bg-white/10 text-white/60" title="Edit">
                <Edit3 className="w-4 h-4" />
              </Link>
              {p.status === "published" && (
                <a href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg hover:bg-white/10 text-white/60" title="View live">
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button onClick={() => togglePublish(p)} className="p-2 rounded-lg hover:bg-white/10 text-white/60" title={p.status === "published" ? "Unpublish" : "Publish"}>
                <Power className="w-4 h-4" />
              </button>
              <button onClick={() => duplicatePost(p.id)} className="p-2 rounded-lg hover:bg-white/10 text-white/60" title="Duplicate">
                <Copy className="w-4 h-4" />
              </button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button className="p-2 rounded-lg hover:bg-red-500/20 text-white/60 ml-auto" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this post?</AlertDialogTitle>
                    <AlertDialogDescription>
                      "{p.title}" will be permanently removed. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => deletePost(p.id)} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="hidden lg:block rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">

            <thead className="bg-white/[0.03] text-white/40 text-[11px] uppercase tracking-widest">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Title</th>
                <th className="text-left px-4 py-3 font-semibold">Status</th>
                <th className="text-left px-4 py-3 font-semibold">Category</th>
                <th className="text-left px-4 py-3 font-semibold">Published</th>
                <th className="text-left px-4 py-3 font-semibold">Author</th>
                <th className="text-right px-4 py-3 font-semibold">Views</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {loading ? (
                <tr><td colSpan={7} className="text-center py-12 text-white/40">Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-12 text-white/40">No posts yet. Click "New Post" to get started.</td></tr>
              ) : filtered.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <Link to={`/super-admin/blog/${p.id}`} className="text-white font-medium hover:text-blue-400">
                      {p.title}
                    </Link>
                    <div className="text-[11px] text-white/30 mt-0.5">/{p.slug}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusStyles[p.status] || "bg-white/10 text-white/60"}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-white/60">{p.category || "—"}</td>
                  <td className="px-4 py-3 text-white/60">
                    {p.published_at ? new Date(p.published_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3 text-white/60">{p.author_name || "—"}</td>
                  <td className="px-4 py-3 text-right text-white/60">{p.view_count}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        to={`/super-admin/blog/${p.id}`}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </Link>
                      {p.status === "published" && (
                        <a
                          href={`/blog/${p.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white"
                          title="View live"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        onClick={() => togglePublish(p)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white"
                        title={p.status === "published" ? "Unpublish" : "Publish"}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => duplicatePost(p.id)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-white/60 hover:text-white"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button className="p-1.5 rounded-lg hover:bg-red-500/20 text-white/60 hover:text-red-400" title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
                            <AlertDialogDescription>
                              "{p.title}" will be permanently removed. This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deletePost(p.id)} className="bg-red-600 hover:bg-red-700">
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminBlog;
