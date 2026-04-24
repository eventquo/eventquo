import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BlogCard, { BlogCardData } from "@/components/blog/BlogCard";
import { supabase } from "@/integrations/supabase/client";
import { ROUTES } from "@/lib/routes";

const POSTS_PER_PAGE = 12;

const Blog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState<BlogCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const { data } = await supabase
        .from("blog_posts")
        .select("slug,title,excerpt,cover_image_url,category,author_name,published_at,read_minutes")
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false });
      setPosts((data as BlogCardData[]) || []);
      setLoading(false);
    };
    load();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => p.category && set.add(p.category));
    return Array.from(set).sort();
  }, [posts]);

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (activeCategory && p.category !== activeCategory) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!p.title.toLowerCase().includes(q) && !(p.excerpt || "").toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [posts, activeCategory, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / POSTS_PER_PAGE));
  const pageItems = filtered.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);

  const goToPage = (n: number) => {
    const params = new URLSearchParams(searchParams);
    if (n <= 1) params.delete("page");
    else params.set("page", String(n));
    setSearchParams(params);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const blogJsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "EventQuo Blog",
    description: "Insights, guides, and stories for event planners, photographers, and entertainment pros.",
    url: "https://eventquo.com/blog",
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="EventQuo Blog — Event Planning Tips, Guides & Industry Insights"
        description="Explore expert advice for event planners, photographers, DJs, and venues. Tips on workflow, client management, marketing, and growing your event business."
        path={ROUTES.blog}
        jsonLd={blogJsonLd}
      />
      <Navbar />

      {/* Hero */}
      <section className="pt-32 pb-12 bg-gradient-to-b from-muted/40 to-background">
        <div className="container mx-auto px-6 max-w-5xl text-center">
          <span className="inline-block text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4">
            The EventQuo Journal
          </span>
          <h1 className="text-4xl md:text-6xl font-display font-semibold text-foreground mb-6 leading-tight">
            Stories, strategies & systems for event pros.
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10">
            Practical guides on running a smarter event business — from client onboarding to floor planning and everything in between.
          </p>

          {/* Search */}
          <div className="max-w-xl mx-auto relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => { setSearch(e.target.value); goToPage(1); }}
              placeholder="Search articles…"
              className="w-full pl-12 pr-4 py-4 bg-background border border-border rounded-full text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent transition-all"
            />
          </div>
        </div>
      </section>

      {/* Categories */}
      {categories.length > 0 && (
        <section className="border-b border-border">
          <div className="container mx-auto px-6 py-6 flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => { setActiveCategory(null); goToPage(1); }}
              className={`px-4 py-1.5 rounded-full text-xs font-sans font-semibold tracking-widest uppercase transition-colors ${
                !activeCategory ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"
              }`}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => { setActiveCategory(c); goToPage(1); }}
                className={`px-4 py-1.5 rounded-full text-xs font-sans font-semibold tracking-widest uppercase transition-colors ${
                  activeCategory === c ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Grid */}
      <section className="py-16">
        <div className="container mx-auto px-6 max-w-6xl">
          {loading ? (
            <div className="text-center text-muted-foreground py-20">Loading articles…</div>
          ) : pageItems.length === 0 ? (
            <div className="text-center text-muted-foreground py-20">
              <p className="text-xl font-display mb-2">No articles found</p>
              <p className="text-sm">Try adjusting your search or category filter.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {pageItems.map((p) => (
                  <BlogCard key={p.slug} post={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-16">
                  <button
                    onClick={() => goToPage(page - 1)}
                    disabled={page === 1}
                    className="px-4 py-2 text-sm font-medium border border-border rounded-md disabled:opacity-40 hover:bg-muted transition-colors"
                  >
                    Previous
                  </button>
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => goToPage(i + 1)}
                      className={`w-10 h-10 rounded-md text-sm font-medium transition-colors ${
                        page === i + 1
                          ? "bg-accent text-accent-foreground"
                          : "border border-border hover:bg-muted"
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}
                  <button
                    onClick={() => goToPage(page + 1)}
                    disabled={page === totalPages}
                    className="px-4 py-2 text-sm font-medium border border-border rounded-md disabled:opacity-40 hover:bg-muted transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Blog;
