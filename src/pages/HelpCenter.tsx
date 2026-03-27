import { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import SEO from "@/components/SEO";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Search, BookOpen, ChevronRight, ArrowLeft, Clock, Loader2,
  FileText, Lightbulb, Settings, CreditCard, Users, Zap, HelpCircle,
  LayoutDashboard, Mail, Calendar,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  "book-open": BookOpen,
  "file-text": FileText,
  "lightbulb": Lightbulb,
  "settings": Settings,
  "credit-card": CreditCard,
  "users": Users,
  "zap": Zap,
  "help-circle": HelpCircle,
  "layout-dashboard": LayoutDashboard,
  "mail": Mail,
  "calendar": Calendar,
};

interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
}

interface Article {
  id: string;
  title: string;
  slug: string;
  body: string;
  excerpt: string | null;
  category_id: string | null;
  created_at: string;
  updated_at: string;
}

const HelpCenter = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get("category");
  const activeArticle = searchParams.get("article");

  const [categories, setCategories] = useState<Category[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      const [{ data: cats }, { data: arts }] = await Promise.all([
        supabase.from("help_categories").select("*").order("sort_order"),
        supabase.from("help_articles").select("*").eq("is_published", true).order("sort_order"),
      ]);
      setCategories((cats as Category[]) || []);
      setArticles((arts as Article[]) || []);
      setLoading(false);
    };
    fetchData();
  }, []);

  const q = search.toLowerCase().trim();

  const filtered = useMemo(() => {
    let list = articles;
    if (activeCategory) {
      const cat = categories.find(c => c.slug === activeCategory);
      if (cat) list = list.filter(a => a.category_id === cat.id);
    }
    if (q) {
      list = list.filter(a =>
        a.title.toLowerCase().includes(q) ||
        (a.excerpt && a.excerpt.toLowerCase().includes(q)) ||
        a.body.toLowerCase().includes(q)
      );
    }
    return list;
  }, [articles, categories, activeCategory, q]);

  const currentArticle = activeArticle
    ? articles.find(a => a.slug === activeArticle)
    : null;

  const currentCategory = activeCategory
    ? categories.find(c => c.slug === activeCategory)
    : null;

  const getCategoryName = (catId: string | null) => {
    if (!catId) return null;
    return categories.find(c => c.id === catId)?.name;
  };

  const formatDate = (ts: string) =>
    new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  if (loading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </>
    );
  }

  return (
    <>
      <SEO
        title="Help Center | EventQuo"
        description="Find answers and walkthroughs for using EventQuo. Search our help center for guides on contacts, events, invoicing, and more."
        path="/help-center-for-event-planners"
      />
      
      <Navbar />

      <main className="min-h-screen bg-background">
        {/* Hero */}
        <div className="bg-primary text-primary-foreground py-16 px-4">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-3xl md:text-4xl font-bold font-heading mb-3">How can we help?</h1>
            <p className="text-sm opacity-80 mb-6">Search our knowledge base for guides and walkthroughs</p>
            <div className="relative max-w-xl mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 opacity-60" />
              <Input
                placeholder="Search for answers…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-12 h-12 text-base bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground placeholder:text-primary-foreground/50 rounded-xl"
              />
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 py-10">
          {/* ── ARTICLE VIEW ── */}
          {currentArticle ? (
            <div>
              <button
                onClick={() => {
                  const params = new URLSearchParams(searchParams);
                  params.delete("article");
                  setSearchParams(params);
                }}
                className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Back to articles
              </button>

              <article className="max-w-3xl">
                {currentArticle.category_id && (
                  <Badge variant="secondary" className="mb-3 text-xs">
                    {getCategoryName(currentArticle.category_id)}
                  </Badge>
                )}
                <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">{currentArticle.title}</h1>
                <p className="text-xs text-muted-foreground mb-8 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" /> Updated {formatDate(currentArticle.updated_at)}
                </p>
                <div
                  className="prose prose-sm max-w-none text-foreground
                    prose-headings:text-foreground prose-headings:font-semibold
                    prose-a:text-primary prose-strong:text-foreground
                    prose-ul:text-foreground prose-ol:text-foreground
                    prose-img:rounded-lg"
                  dangerouslySetInnerHTML={{ __html: currentArticle.body }}
                />
              </article>
            </div>
          ) : (
            <>
              {/* ── CATEGORY GRID (when no search and no category filter) ── */}
              {!q && !activeCategory && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
                  {categories.map(cat => {
                    const Icon = ICON_MAP[cat.icon || "book-open"] || BookOpen;
                    const count = articles.filter(a => a.category_id === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setSearchParams({ category: cat.slug })}
                        className="flex items-start gap-4 p-5 rounded-xl border bg-card hover:border-primary/30 hover:shadow-sm transition-all text-left group"
                      >
                        <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-foreground" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-foreground group-hover:text-primary transition-colors">{cat.name}</p>
                          {cat.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{cat.description}</p>
                          )}
                          <p className="text-[11px] text-muted-foreground mt-1.5">{count} article{count !== 1 ? "s" : ""}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1 group-hover:text-primary transition-colors" />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ── CATEGORY HEADER ── */}
              {activeCategory && currentCategory && (
                <div className="mb-6">
                  <button
                    onClick={() => setSearchParams({})}
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" /> All categories
                  </button>
                  <h2 className="text-xl font-bold text-foreground">{currentCategory.name}</h2>
                  {currentCategory.description && (
                    <p className="text-sm text-muted-foreground mt-1">{currentCategory.description}</p>
                  )}
                </div>
              )}

              {/* ── SEARCH RESULTS HEADER ── */}
              {q && (
                <p className="text-sm text-muted-foreground mb-4">
                  <span className="font-semibold text-foreground">{filtered.length}</span> result{filtered.length !== 1 ? "s" : ""} for "{search}"
                </p>
              )}

              {/* ── ARTICLE LIST ── */}
              {(q || activeCategory) && (
                <div className="space-y-2">
                  {filtered.length === 0 ? (
                    <div className="text-center py-16 text-muted-foreground">
                      <HelpCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
                      <p className="text-sm font-medium">No articles found</p>
                      <p className="text-xs mt-1 opacity-60">Try a different search term</p>
                    </div>
                  ) : (
                    filtered.map(article => (
                      <button
                        key={article.id}
                        onClick={() => {
                          const params = new URLSearchParams(searchParams);
                          params.set("article", article.slug);
                          setSearchParams(params);
                        }}
                        className="w-full flex items-center gap-3 p-4 rounded-lg border bg-card hover:border-primary/30 hover:shadow-sm transition-all text-left group"
                      >
                        <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors truncate">
                            {article.title}
                          </p>
                          {article.excerpt && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{article.excerpt}</p>
                          )}
                        </div>
                        {!activeCategory && article.category_id && (
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            {getCategoryName(article.category_id)}
                          </Badge>
                        )}
                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* ── ALL ARTICLES BY CATEGORY (no search, no filter) ── */}
              {!q && !activeCategory && categories.length > 0 && (
                <div className="space-y-8">
                  {categories.map(cat => {
                    const catArticles = articles.filter(a => a.category_id === cat.id);
                    if (catArticles.length === 0) return null;
                    return (
                      <div key={cat.id}>
                        <h3 className="text-sm font-semibold text-foreground mb-2">{cat.name}</h3>
                        <div className="space-y-1.5">
                          {catArticles.slice(0, 5).map(article => (
                            <button
                              key={article.id}
                              onClick={() => setSearchParams({ article: article.slug })}
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-muted transition-colors text-left group"
                            >
                              <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              <span className="text-sm text-foreground group-hover:text-primary transition-colors truncate">
                                {article.title}
                              </span>
                            </button>
                          ))}
                          {catArticles.length > 5 && (
                            <button
                              onClick={() => setSearchParams({ category: cat.slug })}
                              className="text-xs text-primary hover:underline ml-6"
                            >
                              View all {catArticles.length} articles →
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default HelpCenter;
