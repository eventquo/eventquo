// Returns a minimal HTML page with proper OG meta for a blog post slug.
// Used to serve social-media crawlers (Facebook, LinkedIn, Twitter, etc.)
// so previews show the post's cover image instead of the site default.
//
// Usage from a CDN/Worker rewrite (or direct):
//   GET /functions/v1/blog-meta?slug=my-post
//
// Crawlers will follow the canonical link to the real /blog/:slug for users.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SITE = "https://app.eventquo.com";
const FALLBACK_IMG =
  "https://storage.googleapis.com/gpt-engineer-file-uploads/wg5IxPrPgdbNPHWoihkmwwLaFXi1/social-images/social-1773241723476-3119.webp";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug")?.trim();
    if (!slug) {
      return new Response("Missing slug", { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const { data, error } = await supabase
      .from("blog_posts")
      .select("title, slug, excerpt, cover_image_url, seo_title, seo_description, seo_og_image, seo_canonical, published_at, updated_at, author_name")
      .eq("slug", slug)
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .maybeSingle();

    if (error || !data) {
      return new Response("Not found", { status: 404, headers: corsHeaders });
    }

    const title = data.seo_title || `${data.title} — EventQuo`;
    const description = data.seo_description || data.excerpt || "";
    const image = data.seo_og_image || data.cover_image_url || FALLBACK_IMG;
    const canonical = data.seo_canonical || `${SITE}/blog/${data.slug}`;

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${escapeHtml(canonical)}" />
<meta property="og:type" content="article" />
<meta property="og:url" content="${escapeHtml(canonical)}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:image" content="${escapeHtml(image)}" />
<meta property="og:site_name" content="EventQuo" />
<meta property="article:published_time" content="${data.published_at || ""}" />
<meta property="article:modified_time" content="${data.updated_at || ""}" />
${data.author_name ? `<meta property="article:author" content="${escapeHtml(data.author_name)}" />` : ""}
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(title)}" />
<meta name="twitter:description" content="${escapeHtml(description)}" />
<meta name="twitter:image" content="${escapeHtml(image)}" />
<meta http-equiv="refresh" content="0; url=${escapeHtml(canonical)}" />
</head>
<body>
<h1>${escapeHtml(data.title)}</h1>
<p>${escapeHtml(description)}</p>
<p><a href="${escapeHtml(canonical)}">Read the full post</a></p>
</body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (e) {
    return new Response(`Error: ${e instanceof Error ? e.message : String(e)}`, {
      status: 500,
      headers: corsHeaders,
    });
  }
});
