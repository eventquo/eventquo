import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import DOMPurify from "dompurify";
import BlogLayout from "./BlogLayout";
import NotFound from "@/pages/NotFound";
import { HCArticle, getArticle, fmtDate, SITE } from "@/lib/heycatch";

const RTL = ["ar", "he", "fa", "ur"];

function buildHtml(raw: string) {
  const clean = DOMPurify.sanitize(raw, { FORBID_TAGS: ["style", "script", "iframe"], ADD_ATTR: ["id"] });
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, "text/html");
  const root = doc.body.firstElementChild as HTMLElement;
  const heads = Array.from(root.querySelectorAll("h2[id]")).filter((h) => h.id !== "faq");
  if (heads.length) {
    const toc = doc.createElement("nav");
    toc.className = "blog-toc";
    toc.innerHTML = "<h2>Table of contents</h2><ul></ul>";
    const ul = toc.querySelector("ul")!;
    heads.forEach((h) => { const li = doc.createElement("li"); const a = doc.createElement("a"); a.href = `#${h.id}`; a.textContent = h.textContent; li.appendChild(a); ul.appendChild(li); });
    const kt = Array.from(root.querySelectorAll("h2")).find((h) => !h.id && /key takeaways/i.test(h.textContent || ""));
    const list = kt?.nextElementSibling;
    if (kt && list && /^(UL|OL)$/.test(list.tagName)) list.after(toc); else root.prepend(toc);
  }
  return root.innerHTML;
}

export default function BlogPost() {
  const { slug = "" } = useParams();
  const [state, setState] = useState<{ loading: boolean; article?: HCArticle; notFound?: boolean }>({ loading: true });
  useEffect(() => {
    setState({ loading: true });
    getArticle(slug).then(({ status, article }) => setState({ loading: false, article, notFound: status === 404 }));
  }, [slug]);
  const html = useMemo(() => (state.article?.content_html ? buildHtml(state.article.content_html) : ""), [state.article]);

  if (state.notFound) return <NotFound />;
  const a = state.article;
  const canonical = `${SITE}/blog/${slug}`;
  const ld = a?.jsonLd && Object.keys(a.jsonLd).length
    ? JSON.stringify({ ...(a.jsonLd.url ? {} : { url: canonical, mainEntityOfPage: canonical }), ...a.jsonLd }).replace(/</g, "\\u003c")
    : null;

  return (
    <BlogLayout>
      {a && (
        <Helmet>
          <title>{a.title}</title>
          <meta name="description" content={a.meta_description} />
          <meta property="og:title" content={a.title} />
          <meta property="og:description" content={a.meta_description} />
          <meta property="og:type" content="article" />
          <meta name="twitter:description" content={a.meta_description} />
          <link rel="canonical" href={canonical} />
          {ld && <script type="application/ld+json">{ld}</script>}
        </Helmet>
      )}
      {state.loading ? <p className="text-muted-foreground">Loading…</p>
        : !a ? <p className="text-muted-foreground">This article couldn't be loaded right now.</p>
        : <article lang={a.language && a.language !== "en" ? a.language : undefined} dir={RTL.includes(a.language) ? "rtl" : undefined}>
            <h1 className="text-4xl font-semibold leading-tight">{a.title}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{fmtDate(a.published)} · {a.read_time} min read</p>
            {(a.hero_image_url || a.featured_image) && <img src={a.hero_image_url || a.featured_image} alt="" className="mt-8 w-full rounded-lg object-cover" />}
            <div className="prose prose-neutral mt-10 max-w-none prose-headings:font-semibold prose-a:text-primary [&_.blog-toc]:rounded-lg [&_.blog-toc]:border [&_.blog-toc]:border-border [&_.blog-toc]:p-5" dangerouslySetInnerHTML={{ __html: html }} />
          </article>}
    </BlogLayout>
  );
}
