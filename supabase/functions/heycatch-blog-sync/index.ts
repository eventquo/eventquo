// Pulls newly published HeyCatch articles into blog_posts as drafts.
// Safe to call publicly: it only reads from a fixed read-only HeyCatch feed and inserts drafts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const KEY = "hck_lv_1603b8f3a9e86bcc8338fd87";
const BASE = "https://api.heycatch.ai/v1";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const articles: any[] = [];
    for (let offset = 0; offset < 2000; offset += 50) {
      const r = await fetch(`${BASE}/articles?limit=50&offset=${offset}&key=${KEY}&_=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HeyCatch ${r.status}`);
      const d = await r.json();
      articles.push(...(d.articles || []));
      if (articles.length >= (d.total ?? 0) || !d.articles?.length) break;
    }
    const { data: existing } = await sb.from("blog_posts").select("slug,title");
    const slugs = new Set((existing || []).map((p) => p.slug));
    const titles = new Set((existing || []).map((p) => norm(p.title)));
    const added: string[] = [];
    const errors: string[] = [];
    for (const a of articles) {
      if (!a.slug || slugs.has(a.slug) || titles.has(norm(a.title))) continue;
      const r = await fetch(`${BASE}/articles/${encodeURIComponent(a.slug)}?key=${KEY}`);
      const full = r.ok ? (await r.json()).article || a : a;
      const { error } = await sb.from("blog_posts").insert({
        slug: full.slug,
        title: full.title || "Untitled Post",
        content_html: full.content_html || "",
        excerpt: full.meta_description || "",
        seo_description: full.meta_description || "",
        cover_image_url: full.hero_image_url || full.featured_image || null,
        read_minutes: full.read_time || 1,
        status: "draft",
      });
      if (error) errors.push(`${a.slug}: ${error.message}`); else added.push(full.title);
    }
    return new Response(JSON.stringify({ added, errors, checked: articles.length }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
