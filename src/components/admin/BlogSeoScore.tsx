import { useMemo } from "react";
import { Check, X, AlertTriangle } from "lucide-react";

interface Props {
  keyword: string;
  onKeywordChange: (v: string) => void;
  title: string;
  slug: string;
  metaDescription: string;
  metaTitle: string;
  excerpt: string;
  contentHtml: string;
}

interface ScoreCheck {
  label: string;
  status: "pass" | "warn" | "fail";
  weight: number;
  hint?: string;
}

const stripHtml = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const BlogSeoScore = ({ keyword, onKeywordChange, title, slug, metaDescription, metaTitle, excerpt, contentHtml }: Props) => {
  const kw = keyword.trim().toLowerCase();
  const checks: ScoreCheck[] = useMemo(() => {
    const text = stripHtml(contentHtml);
    const lower = text.toLowerCase();
    const wordCount = text ? text.split(/\s+/).length : 0;
    const first100 = lower.split(/\s+/).slice(0, 100).join(" ");
    const headingMatches = (contentHtml.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi) || [])
      .map((h) => stripHtml(h).toLowerCase());
    const altMatches = (contentHtml.match(/alt="([^"]*)"/gi) || []).map((a) => a.toLowerCase());
    const internalLinks = (contentHtml.match(/<a [^>]*href="(?!https?:|mailto:)[^"]*"/gi) || []).length
      + (contentHtml.match(/<a [^>]*href="https?:\/\/(?:www\.)?eventquo\.com[^"]*"/gi) || []).length;
    const externalLinks = (contentHtml.match(/<a [^>]*href="https?:\/\/(?!(?:www\.)?eventquo\.com)[^"]*"/gi) || []).length;
    const occurrences = kw ? (lower.match(new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g")) || []).length : 0;
    const density = wordCount > 0 ? (occurrences / wordCount) * 100 : 0;
    const effectiveMetaTitle = metaTitle || title;
    const effectiveMetaDesc = metaDescription || excerpt;

    const list: ScoreCheck[] = [];

    if (!kw) {
      return [];
    }

    list.push({
      label: "Keyword in title",
      status: title.toLowerCase().includes(kw) ? "pass" : "fail",
      weight: 15,
    });
    list.push({
      label: "Keyword in URL slug",
      status: slug.toLowerCase().includes(kw.replace(/\s+/g, "-")) ? "pass" : "fail",
      weight: 10,
    });
    list.push({
      label: "Keyword in meta description",
      status: effectiveMetaDesc.toLowerCase().includes(kw) ? "pass" : "fail",
      weight: 10,
    });
    list.push({
      label: "Keyword in first 100 words",
      status: first100.includes(kw) ? "pass" : "fail",
      weight: 10,
    });
    list.push({
      label: "Keyword in a subheading (H2/H3)",
      status: headingMatches.some((h) => h.includes(kw)) ? "pass" : (headingMatches.length === 0 ? "warn" : "fail"),
      weight: 10,
    });
    list.push({
      label: "Keyword in image alt text",
      status: altMatches.some((a) => a.includes(kw)) ? "pass" : (altMatches.length === 0 ? "warn" : "fail"),
      weight: 5,
    });
    list.push({
      label: `Keyword density ${density.toFixed(1)}% (target 0.5–2.5%)`,
      status: density >= 0.5 && density <= 2.5 ? "pass" : (density > 0 && density < 4 ? "warn" : "fail"),
      weight: 10,
    });
    list.push({
      label: `Content length ${wordCount} words`,
      status: wordCount >= 600 ? "pass" : wordCount >= 300 ? "warn" : "fail",
      weight: 10,
      hint: "Aim for 600+ words",
    });
    list.push({
      label: `Meta title length ${effectiveMetaTitle.length}/60`,
      status: effectiveMetaTitle.length >= 30 && effectiveMetaTitle.length <= 60 ? "pass" : "warn",
      weight: 5,
    });
    list.push({
      label: `Meta description ${effectiveMetaDesc.length}/160`,
      status: effectiveMetaDesc.length >= 70 && effectiveMetaDesc.length <= 160 ? "pass" : "warn",
      weight: 5,
    });
    list.push({
      label: `Internal links: ${internalLinks}`,
      status: internalLinks >= 1 ? "pass" : "warn",
      weight: 5,
    });
    list.push({
      label: `External links: ${externalLinks}`,
      status: externalLinks >= 1 ? "pass" : "warn",
      weight: 5,
    });
    return list;
  }, [kw, title, slug, metaTitle, metaDescription, excerpt, contentHtml]);

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const earned = checks.reduce((s, c) => s + (c.status === "pass" ? c.weight : c.status === "warn" ? c.weight * 0.5 : 0), 0);
  const score = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0;

  const ringColor = score >= 75 ? "text-emerald-400" : score >= 50 ? "text-amber-400" : "text-red-400";
  const ringStroke = score >= 75 ? "#34d399" : score >= 50 ? "#fbbf24" : "#f87171";
  const circumference = 2 * Math.PI * 26;
  const dash = (score / 100) * circumference;

  return (
    <div className="rounded-lg bg-white/[0.02] border border-white/[0.06] p-3 space-y-3">
      <div>
        <label className="block text-[11px] font-semibold text-white/50 uppercase tracking-widest mb-1.5">
          Focus keyword
        </label>
        <input
          type="text"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          placeholder="e.g. wedding planner CRM"
          className="w-full bg-white/[0.04] border border-white/10 rounded-md px-2.5 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50"
        />
      </div>

      {kw ? (
        <>
          <div className="flex items-center gap-3">
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
                <circle cx="32" cy="32" r="26" stroke="rgba(255,255,255,0.08)" strokeWidth="6" fill="none" />
                <circle
                  cx="32" cy="32" r="26"
                  stroke={ringStroke}
                  strokeWidth="6"
                  fill="none"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className={`absolute inset-0 flex items-center justify-center text-sm font-bold ${ringColor}`}>
                {score}
              </div>
            </div>
            <div className="text-xs text-white/60 leading-relaxed">
              {score >= 75 ? "Great — well optimized." : score >= 50 ? "Decent. Address the warnings below." : "Needs work. Fix the failing checks."}
            </div>
          </div>

          <ul className="space-y-1.5">
            {checks.map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <span className="mt-0.5 shrink-0">
                  {c.status === "pass" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> :
                   c.status === "warn" ? <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> :
                   <X className="w-3.5 h-3.5 text-red-400" />}
                </span>
                <span className={c.status === "pass" ? "text-white/70" : c.status === "warn" ? "text-amber-200/80" : "text-red-200/80"}>
                  {c.label}
                  {c.hint && c.status !== "pass" && <span className="text-white/30 ml-1">— {c.hint}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-xs text-white/40">Enter a focus keyword to score this post.</p>
      )}
    </div>
  );
};

export default BlogSeoScore;
