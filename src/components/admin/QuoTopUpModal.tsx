import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Zap, Minus, Plus, Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface QuoTopUpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPurchaseComplete?: () => void;
  requiredQuos?: number;
}

const QuoTopUpModal = ({ open, onOpenChange, onPurchaseComplete, requiredQuos }: QuoTopUpModalProps) => {
  const [quantity, setQuantity] = useState(1);
  const [purchasing, setPurchasing] = useState(false);
  // Default to USD; could be enhanced with org billing address lookup
  const [currency] = useState<"usd" | "cad">("usd");

  const totalQuos = quantity * 50;
  const totalPrice = quantity * 15;
  const currencySymbol = "$";
  const currencyLabel = currency.toUpperCase();

  const handlePurchase = async () => {
    setPurchasing(true);
    try {
      const { data, error } = await supabase.functions.invoke("purchase-quos", {
        body: { quantity, currency },
      });
      if (error) throw error;
      if (data?.url) {
        window.open(data.url, "_blank");
        toast.info("Complete your purchase in the new tab");
        onOpenChange(false);
      }
    } catch (e: any) {
      console.error("Purchase failed:", e);
      toast.error("Failed to start checkout");
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-blue-500">
              <Zap className="w-5 h-5 text-white" />
            </span>
            Top Up AI Quos
          </DialogTitle>
          <DialogDescription>
            {requiredQuos
              ? `You need ${requiredQuos} Quos for this action. Add more to continue.`
              : "Power up your AI features with additional Quos."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Quantity picker */}
          <div className="rounded-xl border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-blue-50 p-6">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium text-muted-foreground">Quantity</span>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1}
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span className="text-2xl font-bold font-serif w-8 text-center">{quantity}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  onClick={() => setQuantity(quantity + 1)}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-end justify-between border-t border-purple-200/50 pt-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Zap className="w-3.5 h-3.5 text-purple-500" />
                  <span>{totalQuos} Quos</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                  {currencySymbol}{totalPrice}
                </span>
                <span className="text-sm text-muted-foreground ml-1">{currencyLabel}</span>
              </div>
            </div>
          </div>

          {/* Note */}
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-800">
              <strong>Top-Up Quos never expire!</strong> They stay in your account until used, even when your monthly balance resets.
            </p>
          </div>

          <Button
            className="w-full h-12 text-base font-semibold bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-lg"
            onClick={handlePurchase}
            disabled={purchasing}
          >
            {purchasing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Zap className="w-5 h-5" />
                Purchase {totalQuos} Quos — {currencySymbol}{totalPrice} {currencyLabel}
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuoTopUpModal;
