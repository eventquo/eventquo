import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import BlogCard, { BlogCardData } from "./BlogCard";

interface RelatedPostsProps {
  currentSlug: string;
  category: string | null;
}

const RelatedPosts = ({ currentSlug, category }: RelatedPostsProps) => {
  const [posts, setPosts] = useState<BlogCardData[]>([]);

  useEffect(() => {
    const load = async () => {
      let query = supabase
        .from("blog_posts")
        .select("slug,title,excerpt,cover_image_url,category,author_name,published_at,read_minutes")
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .neq("slug", currentSlug)
        .order("published_at", { ascending: false })
        .limit(3);

      if (category) {
        query = query.eq("category", category);
      }

      const { data } = await query;
      if (data && data.length > 0) {
        setPosts(data as BlogCardData[]);
        return;
      }
      // fallback: latest posts regardless of category
      const { data: fallback } = await supabase
        .from("blog_posts")
        .select("slug,title,excerpt,cover_image_url,category,author_name,published_at,read_minutes")
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .neq("slug", currentSlug)
        .order("published_at", { ascending: false })
        .limit(3);
      setPosts((fallback as BlogCardData[]) || []);
    };
    load();
  }, [currentSlug, category]);

  if (posts.length === 0) return null;

  return (
    <section className="py-16 bg-muted/30 border-t border-border">
      <div className="container mx-auto px-6 max-w-6xl">
        <h2 className="text-3xl font-display font-semibold text-foreground mb-10 text-center">
          Continue Reading
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {posts.map((p) => (
            <BlogCard key={p.slug} post={p} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default RelatedPosts;
