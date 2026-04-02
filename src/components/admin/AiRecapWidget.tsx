import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, RefreshCw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";

const AiRecapWidget = () => {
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
    <div className="relative overflow-hidden rounded-xl border border-white/10 p-5 mb-4 bg-gradient-to-br from-[hsl(var(--primary))] via-[hsl(var(--primary)/0.85)] to-[hsl(var(--accent)/0.7)]">
      {/* Glow effects */}
      <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-accent/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-primary/30 blur-2xl pointer-events-none" />
      <div className="absolute inset-0 bg-white/[0.06] backdrop-blur-sm pointer-events-none rounded-xl" />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold tracking-widest uppercase text-white/70 flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/10 backdrop-blur-md border border-white/10 shadow-[0_0_12px_rgba(255,255,255,0.1)]">
              <Sparkles className="w-4 h-4 text-white" />
            </span>
            While You Were Gone
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-widest uppercase bg-white/10 text-white/60 border border-white/10">Beta</span>
          </h3>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-white/50 hover:text-white hover:bg-white/10"
            onClick={fetchRecap}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2">
            <div className="h-3 bg-white/10 rounded w-4/5 animate-pulse" />
            <div className="h-3 bg-white/10 rounded w-3/5 animate-pulse" />
            <div className="h-3 bg-white/10 rounded w-2/3 animate-pulse" />
          </div>
        ) : error ? (
          <p className="text-sm text-white/50">{error}</p>
        ) : (
          <div className="prose prose-sm prose-invert max-w-none text-sm text-white/90 [&>ul]:space-y-1 [&>ul]:my-0 [&>p]:my-1 [&_li]:text-white/90 [&_strong]:text-white [&_a]:text-accent">
            <ReactMarkdown>{recap || ""}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
};

export default AiRecapWidget;
