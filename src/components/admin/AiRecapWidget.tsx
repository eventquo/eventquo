import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, RefreshCw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";

const AiRecapWidget = () => {
  const navigate = useNavigate();
  const [recap, setRecap] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRecap = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke("ai-recap");
      if (fnError) throw fnError;
      setRecap(data?.recap || "Welcome back! Everything looks good.");
    } catch (e: any) {
      console.error("AI recap error:", e);
      setError("Couldn't load your recap right now.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecap();
  }, []);

  return (
    <div className="relative overflow-hidden rounded-xl border border-white/20 p-5 mb-4 bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400">
      {/* Glow orbs */}
      <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-cyan-400/30 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-rose-400/30 blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-32 rounded-full bg-amber-300/15 blur-3xl pointer-events-none" />
      <div className="absolute inset-0 bg-white/[0.08] backdrop-blur-sm pointer-events-none rounded-xl" />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold tracking-widest uppercase text-white/80 flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/15 backdrop-blur-md border border-white/20 shadow-[0_0_16px_rgba(255,255,255,0.15)]">
              <Sparkles className="w-4 h-4 text-yellow-200" />
            </span>
            While You Were Gone
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-widest uppercase bg-white/15 text-white/70 border border-white/20">Beta</span>
          </h3>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-white/60 hover:text-white hover:bg-white/15"
            onClick={fetchRecap}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2">
            <div className="h-3 bg-white/15 rounded w-4/5 animate-pulse" />
            <div className="h-3 bg-white/15 rounded w-3/5 animate-pulse" />
            <div className="h-3 bg-white/15 rounded w-2/3 animate-pulse" />
          </div>
        ) : error ? (
          <p className="text-sm text-white/60">{error}</p>
        ) : (
          <div className="prose prose-sm prose-invert max-w-none text-sm text-white/95 [&>ul]:space-y-1 [&>ul]:my-0 [&>p]:my-1 [&_li]:text-white/95 [&_strong]:text-white [&_a]:text-yellow-200 [&_a]:underline [&_a]:decoration-yellow-200/40 hover:[&_a]:decoration-yellow-200">
            <ReactMarkdown
              components={{
                a: ({ href, children, ...props }) => {
                  if (href?.startsWith("/")) {
                    return (
                      <a
                        {...props}
                        href={href}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(href);
                        }}
                        className="text-yellow-200 underline decoration-yellow-200/40 hover:decoration-yellow-200 cursor-pointer"
                      >
                        {children}
                      </a>
                    );
                  }
                  return <a href={href} {...props} target="_blank" rel="noopener noreferrer">{children}</a>;
                },
              }}
            >
              {recap || ""}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
};

export default AiRecapWidget;
