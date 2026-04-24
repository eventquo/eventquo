-- Blog posts table
CREATE TABLE public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL,
  excerpt text,
  cover_image_url text,
  content_html text NOT NULL DEFAULT '',
  content_json jsonb,
  category text,
  tags text[] DEFAULT '{}',
  author_id uuid,
  author_name text,
  status text NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  seo_title text,
  seo_description text,
  seo_canonical text,
  seo_og_image text,
  seo_noindex boolean NOT NULL DEFAULT false,
  read_minutes int NOT NULL DEFAULT 1,
  view_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_blog_posts_status_published_at ON public.blog_posts(status, published_at DESC);
CREATE INDEX idx_blog_posts_slug ON public.blog_posts(slug);
CREATE INDEX idx_blog_posts_category ON public.blog_posts(category);

ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

-- Public can view published posts (whose publish date has arrived)
CREATE POLICY "Public can view published blog posts"
ON public.blog_posts
FOR SELECT
USING (status = 'published' AND published_at IS NOT NULL AND published_at <= now());

-- Super admins can view all posts (drafts, scheduled, etc.)
CREATE POLICY "Super admins can view all blog posts"
ON public.blog_posts
FOR SELECT
USING (public.is_super_admin());

CREATE POLICY "Super admins can insert blog posts"
ON public.blog_posts
FOR INSERT
WITH CHECK (public.is_super_admin());

CREATE POLICY "Super admins can update blog posts"
ON public.blog_posts
FOR UPDATE
USING (public.is_super_admin());

CREATE POLICY "Super admins can delete blog posts"
ON public.blog_posts
FOR DELETE
USING (public.is_super_admin());

-- Auto update updated_at
CREATE TRIGGER trg_blog_posts_updated_at
BEFORE UPDATE ON public.blog_posts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Increment view count RPC
CREATE OR REPLACE FUNCTION public.increment_post_views(_slug text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.blog_posts
  SET view_count = view_count + 1
  WHERE slug = _slug
    AND status = 'published'
    AND published_at IS NOT NULL
    AND published_at <= now();
$$;

-- Public RPC for sitemap
CREATE OR REPLACE FUNCTION public.get_published_blog_posts()
RETURNS TABLE(slug text, updated_at timestamptz, published_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT slug, updated_at, published_at
  FROM public.blog_posts
  WHERE status = 'published'
    AND published_at IS NOT NULL
    AND published_at <= now()
  ORDER BY published_at DESC;
$$;