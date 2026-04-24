import { useEffect, useState } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { ArrowLeft, Calendar, Clock, ArrowRight } from "lucide-react";
import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ShareBar from "@/components/blog/ShareBar";
import RelatedPosts from "@/components/blog/RelatedPosts";
import { supabase } from "@/integrations/supabase/client";
import { ROUTES } from "@/lib/routes";

interface FullPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image_url: string | null;
  content_html: string;
  category: string | null;
  tags: string[] | null;
  author_name: string | null;
  published_at: string | null;
  updated_at: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_canonical: string | null;
  seo_og_image: string | null;
  seo_noindex: boolean;
  read_minutes: number;
}

const formatDate = (iso: string | null) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
};

const BlogPost = () => {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<FullPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const load = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("blog_posts")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .maybeSingle();

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setPost(data as FullPost);
      setLoading(false);

      // increment view count (fire and forget)
      supabase.rpc("increment_post_views", { _slug: slug });
    };
    load();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-32 text-center text-muted-foreground">Loading…</div>
      </div>
    );
  }

  if (notFound || !post) {
    return <Navigate to="/blog" replace />;
  }

  const canonical = post.seo_canonical || `https://eventquo.com/blog/${post.slug}`;
  const ogImage = post.seo_og_image || post.cover_image_url || undefined;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.seo_description || post.excerpt || "",
    image: ogImage ? [ogImage] : undefined,
    datePublished: post.published_at,
    dateModified: post.updated_at,
    author: post.author_name
      ? { "@type": "Person", name: post.author_name }
      : { "@type": "Organization", name: "EventQuo" },
    publisher: {
      "@type": "Organization",
      name: "EventQuo",
      logo: {
        "@type": "ImageObject",
        url: "https://eventquo.com/logo.png",
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonical,
    },
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title={post.seo_title || `${post.title} — EventQuo`}
        description={post.seo_description || post.excerpt || ""}
        path={`/blog/${post.slug}`}
        ogImage={ogImage}
        ogType="article"
        noindex={post.seo_noindex}
        jsonLd={jsonLd}
      />
      <Navbar />

      {/* Cover */}
      {post.cover_image_url && (
        <div className="pt-20">
          <div className="w-full h-[40vh] md:h-[55vh] overflow-hidden bg-muted">
            <img
              src={post.cover_image_url}
              alt={post.title}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}

      {/* Article header */}
      <article className={`container mx-auto px-6 max-w-3xl ${post.cover_image_url ? "pt-12" : "pt-32"} pb-12`}>
        <Link
          to="/blog"
          className="inline-flex items-center gap-2 text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground hover:text-accent mb-8 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Blog
        </Link>

        {post.category && (
          <span className="inline-block text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4">
            {post.category}
          </span>
        )}

        <h1 className="text-4xl md:text-5xl font-display font-semibold text-foreground leading-tight mb-6">
          {post.title}
        </h1>

        {post.excerpt && (
          <p className="text-lg text-muted-foreground leading-relaxed mb-8">
            {post.excerpt}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-6 pb-8 mb-10 border-b border-border text-sm text-muted-foreground">
          {post.author_name && (
            <span className="font-semibold text-foreground">{post.author_name}</span>
          )}
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>{formatDate(post.published_at)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            <span>{post.read_minutes} min read</span>
          </div>
        </div>

        {/* Body */}
        <div
          className="blog-prose"
          dangerouslySetInnerHTML={{ __html: post.content_html }}
        />

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-12 pt-8 border-t border-border">
            {post.tags.map((t) => (
              <span
                key={t}
                className="px-3 py-1 bg-muted rounded-full text-xs text-muted-foreground"
              >
                #{t}
              </span>
            ))}
          </div>
        )}

        {/* Share */}
        <div className="mt-12 pt-8 border-t border-border">
          <ShareBar
            url={canonical}
            title={post.title}
            description={post.excerpt || ""}
          />
        </div>
      </article>

      {/* CTA */}
      <section className="container mx-auto px-6 max-w-3xl pb-16">
        <div className="rounded-2xl bg-gradient-to-br from-accent to-accent/80 text-accent-foreground p-10 md:p-14 text-center">
          <h3 className="text-2xl md:text-3xl font-display font-semibold mb-3">
            Run your event business smarter.
          </h3>
          <p className="text-base opacity-90 mb-8 max-w-xl mx-auto">
            Try EventQuo free for 14 days — no credit card required. Built for planners, photographers, DJs, and venues.
          </p>
          <Link
            to="/auth?tab=signup"
            className="inline-flex items-center gap-2 px-8 py-3 bg-background text-foreground rounded-full text-sm font-sans font-semibold tracking-widest uppercase hover:bg-background/90 transition-colors"
          >
            Start Free Trial
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      <RelatedPosts currentSlug={post.slug} category={post.category} />
      <Footer />
    </div>
  );
};

export default BlogPost;
