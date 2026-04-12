import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Sparkles, Zap, Loader2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";
import ReactMarkdown from "react-markdown";

const QUO_COST = 5;

interface AiSalesCoachDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  clientName: string;
}

export default function AiSalesCoachDialog({ open, onOpenChange, clientId, clientName }: AiSalesCoachDialogProps) {
  const { totalQuos, deductQuos, refreshBalance } = useQuos();
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [showTopUp, setShowTopUp] = useState(false);

  const runAnalysis = async () => {
    if (totalQuos < QUO_COST) {
      setShowTopUp(true);
      return;
    }

    setLoading(true);
    setAnalysis(null);

    try {
      const ok = await deductQuos("ai_sales_coach", QUO_COST);
      if (!ok) {
        setShowTopUp(true);
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.functions.invoke("ai-sales-coach", {
        body: { client_id: clientId },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setAnalysis(data.analysis);

      // Save as a note so the user can revisit without spending credits again
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("client_comments").insert({
          client_id: clientId,
          user_id: user.id,
          comm_type: "note" as any,
          subject: "AI Sales Coach",
          content: data.analysis,
        });
      }
    } catch (e: any) {
      console.error("AI Sales Coach error:", e);
      toast.error(e.message || "Failed to generate analysis");
      refreshBalance();
    } finally {
      setLoading(false);
    }
  };

  const handleClose = (val: boolean) => {
    if (!val) {
      setAnalysis(null);
    }
    onOpenChange(val);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl h-[85vh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Sparkles className="w-5 h-5 text-purple-600" />
              AI Sales Coach — {clientName}
            </DialogTitle>
          </DialogHeader>

          {!analysis && !loading && (
            <div className="space-y-4 pt-2 flex-1 overflow-y-auto">
              <p className="text-sm text-foreground">
                AI will analyze <strong>{clientName}'s</strong> complete profile including notes, emails, engagement (opens & clicks), payments, social activity, and pipeline position to give you specific, actionable advice on how to close this sale.
              </p>

              <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs">
                  AI coaching is generated from your CRM data and publicly available social information. Recommendations are suggestions — always use your best judgment. Results may vary based on available data.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Cost: <strong>{QUO_COST} Quos</strong></span>
                  <span className="text-muted-foreground">• Balance: {totalQuos} Quos</span>
                </div>
                <Button
                  onClick={runAnalysis}
                  className="bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700"
                  disabled={loading}
                >
                  <Sparkles className="w-4 h-4 mr-2" />
                  Analyze & Coach
                </Button>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center flex-1 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
              <p className="text-sm text-muted-foreground">Analyzing {clientName}'s profile & activity...</p>
              <p className="text-xs text-muted-foreground">This may take a few seconds</p>
            </div>
          )}

          {analysis && (
            <div className="prose prose-sm max-w-none pt-2 flex-1 overflow-y-auto text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-li:text-foreground">
              <ReactMarkdown>{analysis}</ReactMarkdown>
              <div className="flex justify-end pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => handleClose(false)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} />
    </>
  );
}
