import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import ShareBar from "@/components/blog/ShareBar";

interface SidePost {
  slug: string;
  title: string;
  cover_image_url: string | null;
  read_minutes: number;
  category: string | null;
}

interface Props {
  currentSlug: string;
  category: string | null;
  shareUrl: string;
  shareTitle: string;
  shareDescription: string;
}

const BlogSidebar = ({ currentSlug, category, shareUrl, shareTitle, shareDescription }: Props) => {
  const [posts, setPosts] = useState<SidePost[]>([]);

  useEffect(() => {
    const load = async () => {
      let q = supabase
        .from("blog_posts")
        .select("slug,title,cover_image_url,read_minutes,category")
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .neq("slug", currentSlug)
        .order("published_at", { ascending: false })
        .limit(4);
      if (category) q = q.eq("category", category);
      const { data } = await q;
      let list = (data as SidePost[]) || [];
      if (list.length < 4) {
        const { data: more } = await supabase
          .from("blog_posts")
          .select("slug,title,cover_image_url,read_minutes,category")
          .eq("status", "published")
          .lte("published_at", new Date().toISOString())
          .neq("slug", currentSlug)
          .order("published_at", { ascending: false })
          .limit(4);
        const seen = new Set(list.map((p) => p.slug));
        for (const p of (more as SidePost[]) || []) {
          if (!seen.has(p.slug) && list.length < 4) list.push(p);
        }
      }
      setPosts(list);
    };
    load();
  }, [currentSlug, category]);

  return (
    <aside className="space-y-6 lg:sticky lg:top-24">
      {/* CTA */}
      <div className="rounded-2xl bg-gradient-to-br from-accent to-accent/80 text-accent-foreground p-6">
        <h3 className="text-xl font-display font-semibold mb-2 leading-tight">
          Try EventQuo free
        </h3>
        <p className="text-sm opacity-90 mb-4">
          14-day trial. No credit card. Built for planners, photographers, DJs &amp; venues.
        </p>
        <Link
          to="/auth?tab=signup"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-background text-foreground rounded-full text-xs font-sans font-semibold tracking-widest uppercase hover:bg-background/90 transition-colors"
        >
          Start free trial
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Similar posts */}
      {posts.length > 0 && (
        <div className="rounded-2xl bg-muted/40 border border-border p-5">
          <h4 className="text-xs font-sans font-semibold tracking-[0.2em] uppercase text-muted-foreground mb-4">
            {category ? `More in ${category}` : "Continue reading"}
          </h4>
          <ul className="space-y-4">
            {posts.map((p) => (
              <li key={p.slug}>
                <Link
                  to={`/blog/${p.slug}`}
                  className="flex items-start gap-3 group"
                >
                  {p.cover_image_url ? (
                    <img
                      src={p.cover_image_url}
                      alt={p.title}
                      loading="lazy"
                      className="w-16 h-16 rounded-md object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-md bg-accent/20 flex items-center justify-center shrink-0">
                      <span className="text-accent/60 font-display text-lg">EQ</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-display font-semibold text-foreground leading-snug line-clamp-2 group-hover:text-accent transition-colors">
                      {p.title}
                    </p>
                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground mt-1">
                      <Clock className="w-3 h-3" />
                      {p.read_minutes || 1} min read
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Share */}
      <div className="rounded-2xl border border-border p-5">
        <h4 className="text-xs font-sans font-semibold tracking-[0.2em] uppercase text-muted-foreground mb-3">
          Share this post
        </h4>
        <ShareBar url={shareUrl} title={shareTitle} description={shareDescription} />
      </div>
    </aside>
  );
};

export default BlogSidebar;
