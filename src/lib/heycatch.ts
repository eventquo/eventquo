// HeyCatch blog key is publishable (read-only, published articles only).
export const HEYCATCH_KEY = "hck_lv_1603b8f3a9e86bcc8338fd87";
const BASE = "https://api.heycatch.ai/v1";
export const SITE = "https://app.eventquo.com";

export interface HCArticle {
  id: string; slug: string; title: string; meta_description: string;
  published: string; updated: string; read_time: number; language: string;
  featured_image: string; hero_image_url: string;
  content_html?: string; jsonLd?: Record<string, unknown>;
}

const cache = new Map<string, { t: number; v: unknown }>();
async function get<T>(path: string): Promise<{ status: number; data?: T }> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < 120_000) return { status: 200, data: hit.v as T };
  try {
    const sep = path.includes("?") ? "&" : "?";
    const r = await fetch(`${BASE}${path}${sep}key=${HEYCATCH_KEY}`);
    if (!r.ok) return { status: r.status, data: hit?.v as T | undefined };
    const v = (await r.json()) as T;
    cache.set(path, { t: Date.now(), v });
    return { status: 200, data: v };
  } catch {
    return { status: 0, data: hit?.v as T | undefined };
  }
}

export async function listAllArticles(): Promise<HCArticle[]> {
  const all: HCArticle[] = [];
  for (let offset = 0; offset < 5000; offset += 50) {
    const { data } = await get<{ articles: HCArticle[]; total: number }>(`/articles?limit=50&offset=${offset}`);
    if (!data) break;
    all.push(...data.articles);
    if (all.length >= data.total || data.articles.length === 0) break;
  }
  return all;
}

export async function getArticle(slug: string) {
  const { status, data } = await get<{ article: HCArticle }>(`/articles/${encodeURIComponent(slug)}`);
  return { status, article: data?.article };
}

export const fmtDate = (d: string) =>
  d ? new Date(d + (d.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";
