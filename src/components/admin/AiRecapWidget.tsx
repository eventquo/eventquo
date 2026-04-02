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
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Sparkles className="w-4 h-4 text-accent" />
          </span>
          While You Were Gone
          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-widest uppercase bg-accent/10 text-accent">Beta</span>
        </h3>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={fetchRecap}
          disabled={loading}
        >
          <RefreshCw className={`w-3.5 h-3.5 text-muted-foreground ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-3 bg-muted rounded w-4/5" />
          <div className="h-3 bg-muted rounded w-3/5" />
          <div className="h-3 bg-muted rounded w-2/3" />
        </div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">{error}</p>
      ) : (
        <div className="prose prose-sm dark:prose-invert max-w-none text-sm text-foreground [&>ul]:space-y-1 [&>ul]:my-0 [&>p]:my-1">
          <ReactMarkdown>{recap || ""}</ReactMarkdown>
        </div>
      )}
    </div>
  );
};

export default AiRecapWidget;
