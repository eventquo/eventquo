import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles, RefreshCw, ChevronDown, Zap } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";
import { toast } from "sonner";

const AiRecapWidget = () => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [recap, setRecap] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasFetched, setHasFetched] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const { deductQuos, refreshBalance } = useQuos();

  const fetchRecap = async () => {
    setLoading(true);
    setError(null);
    try {
      // Deduct 1 Quo
      const canProceed = await deductQuos("ai_executive_assistant", 1);
      if (!canProceed) {
        setShowTopUp(true);
        setLoading(false);
        return;
      }
      const { data, error: fnError } = await supabase.functions.invoke("ai-recap");
      if (fnError) throw fnError;
      setRecap(data?.recap || "Welcome back! Everything looks good.");
    } catch (e: any) {
      console.error("AI recap error:", e);
      setError("Couldn't load your recap right now.");
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  const handleToggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !hasFetched) {
      fetchRecap();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl mb-4 bg-gradient-to-r from-[#6366f1] via-[#a855f7] to-[#3b82f6]">
      <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-white/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-white/10 blur-3xl pointer-events-none" />

      <div className="relative z-10">
        <button
          onClick={handleToggle}
          className="w-full flex items-center justify-between px-6 py-4 text-left"
        >
          <h3 className="text-base font-semibold text-white flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/15 backdrop-blur-md border border-white/20">
              <Sparkles className="w-4 h-4 text-white" />
            </span>
            AI Executive Assistant
            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-widest uppercase bg-white/15 text-white/70 border border-white/20">Beta</span>
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-yellow-400/30 text-yellow-200 border border-yellow-300/40 backdrop-blur-md shadow-inner">
              <Zap className="w-2.5 h-2.5" /> 1
            </span>
          </h3>
          <ChevronDown className={`w-4 h-4 text-white/60 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>

        {expanded && (
          <div className="px-6 pb-6">
            <div className="flex justify-end mb-3">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-white/60 hover:text-white hover:bg-white/15"
                onClick={(e) => { e.stopPropagation(); fetchRecap(); }}
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </Button>
            </div>

            {loading ? (
              <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="h-3 bg-white/20 rounded w-1/3 mb-3 animate-pulse" />
                <div className="space-y-2">
                  <div className="h-3 bg-white/15 rounded w-full animate-pulse" />
                  <div className="h-3 bg-white/15 rounded w-4/5 animate-pulse" />
                  <div className="h-3 bg-white/15 rounded w-3/5 animate-pulse" />
                </div>
              </div>
            ) : error ? (
              <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <p className="text-sm text-white/60">{error}</p>
              </div>
            ) : (
              <div className="rounded-xl bg-white/10 backdrop-blur-md border border-white/15 p-5">
                <div className="prose prose-sm prose-invert max-w-none text-sm text-white/95 [&>ul]:space-y-1 [&>ul]:my-1 [&>ol]:space-y-1 [&>ol]:my-1 [&>p]:my-1.5 [&_li]:text-white/90 [&_strong]:text-white [&_strong]:font-semibold [&_a]:text-yellow-200 [&_a]:underline [&_a]:decoration-yellow-200/40 hover:[&_a]:decoration-yellow-200 [&_h1]:text-white [&_h1]:text-sm [&_h1]:font-bold [&_h1]:uppercase [&_h1]:tracking-wide [&_h1]:mb-2 [&_h2]:text-white [&_h2]:text-sm [&_h2]:font-bold [&_h2]:uppercase [&_h2]:tracking-wide [&_h2]:mb-2 [&_h3]:text-white [&_h3]:text-sm [&_h3]:font-bold [&_h3]:uppercase [&_h3]:tracking-wide [&_h3]:mb-2">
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
              </div>
            )}
          </div>
        )}
      </div>
      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} requiredQuos={1} onPurchaseComplete={refreshBalance} />
    </div>
  );
};

export default AiRecapWidget;
