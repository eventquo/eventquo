import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkles, Zap, Bot, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuos } from "@/hooks/useQuos";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";

interface AiFlowBuilderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowId: string;
  onFlowGenerated: () => void;
}

const EXAMPLE_PROMPTS = [
  "Welcome sequence for new leads with 3 follow-up emails over 2 weeks",
  "Re-engagement flow for contacts who haven't responded in 30 days",
  "Post-event thank you sequence with feedback request",
  "New inquiry nurture flow: email, wait 3 days, message, wait 2 days, phone call reminder",
  "Onboarding flow after a contract is signed with task assignments",
];

export default function AiFlowBuilderDialog({
  open,
  onOpenChange,
  flowId,
  onFlowGenerated,
}: AiFlowBuilderDialogProps) {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ module_count: number; total_cost: number } | null>(null);
  const [showTopUp, setShowTopUp] = useState(false);
  const { totalQuos, deductQuos, refreshBalance } = useQuos();

  const estimatedModules = Math.max(1, Math.min(15, Math.ceil(description.split(/[,.\n]/).filter(s => s.trim()).length)));
  const estimatedCost = 8 + estimatedModules * 2;

  const getFunctionErrorMessage = async (error: any) => {
    const context = error?.context;
    if (context?.json) {
      try {
        const payload = await context.json();
        if (payload?.error || payload?.message) {
          return payload.error || payload.message;
        }
      } catch {
        // fall through to default message
      }
    }

    return error?.message || "Failed to generate flow";
  };

  const handleGenerate = async () => {
    if (!description.trim()) {
      toast.error("Please describe what you want the flow to do");
      return;
    }

    // Pre-check balance
    const minCost = 10; // 8 base + at least 1 module
    if (totalQuos < minCost) {
      setShowTopUp(true);
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke("generate-flow-ai", {
        body: { description: description.trim(), flow_id: flowId },
      });

      if (error) {
        const detailedMessage = await getFunctionErrorMessage(error);
        if (detailedMessage?.includes("insufficient_quos") || error.message?.includes("402")) {
          setShowTopUp(true);
          return;
        }
        throw new Error(detailedMessage);
      }

      if (data?.error === "insufficient_quos") {
        setShowTopUp(true);
        return;
      }

      if (data?.success) {
        setResult({ module_count: data.module_count, total_cost: data.total_cost });
        refreshBalance();
        toast.success(`Flow created with ${data.module_count} modules!`);
        setTimeout(() => {
          onFlowGenerated();
          onOpenChange(false);
          setDescription("");
          setResult(null);
        }, 1500);
      } else {
        throw new Error(data?.error || "Generation failed");
      }
    } catch (e: any) {
      console.error("AI flow generation failed:", e);
      const detailedMessage = await getFunctionErrorMessage(e);
      toast.error(detailedMessage || "Failed to generate flow");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!loading) { onOpenChange(v); setResult(null); } }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
                <Bot className="w-4 h-4 text-white" />
              </div>
              Create with Quo AI
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Cost badge */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 border border-violet-500/20">
              <Zap className="w-4 h-4 text-violet-500" />
              <span className="text-xs font-medium text-violet-700 dark:text-violet-300">
                8 Quos base + 2 Quos per module
              </span>
              <span className="ml-auto text-xs text-muted-foreground">
                Balance: <span className="font-semibold text-foreground">{totalQuos}</span> Quos
              </span>
            </div>

            {/* Description input */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Describe your flow</label>
              <Textarea
                placeholder="E.g., 'Send a welcome email when a new lead is created, wait 3 days, then send a follow-up email asking about their event, wait 5 days, then create a to-do to call them'"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                disabled={loading}
                className="resize-none"
              />
            </div>

            {/* Example prompts */}
            <div>
              <p className="text-xs text-muted-foreground mb-2">Try an example:</p>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => setDescription(prompt)}
                    disabled={loading}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors truncate max-w-[280px]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Estimate */}
            {description.trim() && (
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/50 border border-border">
                <span className="text-xs text-muted-foreground">Estimated cost</span>
                <span className="text-sm font-semibold flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  ~{estimatedCost} Quos
                </span>
              </div>
            )}

            {/* Result */}
            {result && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                <Sparkles className="w-4 h-4" />
                <span className="text-sm font-medium">
                  Created {result.module_count} modules — {result.total_cost} Quos used
                </span>
              </div>
            )}

            {/* Generate button */}
            <Button
              onClick={handleGenerate}
              disabled={loading || !description.trim()}
              className="w-full gap-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating flow...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Flow
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <QuoTopUpModal
        open={showTopUp}
        onOpenChange={setShowTopUp}
        requiredQuos={estimatedCost}
        onPurchaseComplete={refreshBalance}
      />
    </>
  );
}
