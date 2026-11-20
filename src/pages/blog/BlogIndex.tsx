import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import BlogLayout from "./BlogLayout";
import { HCArticle, listAllArticles, fmtDate, SITE } from "@/lib/heycatch";

export default function BlogIndex() {
  const [items, setItems] = useState<HCArticle[] | null>(null);
  useEffect(() => { listAllArticles().then(setItems); }, []);
  return (
    <BlogLayout>
      <Helmet>
        <title>Blog | EventQuo</title>
        <meta name="description" content="Guides and ideas for event professionals from EventQuo." />
        <link rel="canonical" href={`${SITE}/blog`} />
      </Helmet>
      <h1 className="mb-10 text-4xl font-semibold">Blog</h1>
      {items === null ? <p className="text-muted-foreground">Loading…</p>
        : items.length === 0 ? <p className="text-muted-foreground">No articles yet.</p>
        : <ul className="divide-y divide-border">
            {items.map((a) => (
              <li key={a.id} className="py-6">
                <Link to={`/blog/${a.slug}`} className="text-xl font-semibold hover:text-primary" style={{ fontFamily: "Poppins, sans-serif" }}>{a.title}</Link>
                <p className="mt-1 text-sm text-muted-foreground">{fmtDate(a.published)} · {a.read_time} min read</p>
              </li>
            ))}
          </ul>}
    </BlogLayout>
  );
}
