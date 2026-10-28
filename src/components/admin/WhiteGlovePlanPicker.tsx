import { useEffect, useMemo, useState } from "react";
import { PLAN_TIERS, PlanTier, detectUserCountry } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isPaidSubscriber } from "@/lib/whiteGloveEligibility";

const PLANS: { key: PlanTier; name: string; price: number; blurb: string; popular?: boolean }[] = [
  { key: "package_one", name: "Starter", price: 29, blurb: "Up to 3 projects, 1 seat" },
  { key: "package_two", name: "Professional", price: 49, blurb: "Unlimited projects, 3 seats", popular: true },
  { key: "package_three", name: "Business", price: 135, blurb: "10 seats, automations, unlimited QuoModes" },
];

/**
 * Step-1 plan picker for the White Glove wizard (trial subscribers).
 * Starts Stripe checkout; calls onPaid once the account is on a paid plan.
 */
const WhiteGlovePlanPicker = ({ onPaid, preferred }: { onPaid: () => void; preferred?: string }) => {
  const { orgId } = useOrgId();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const country = useMemo(() => detectUserCountry(), []);

  const recheckPaid = async () => {
    if (!orgId) return;
    try {
      try { await supabase.functions.invoke("check-subscription"); } catch { /* best effort */ }
      const { data: org } = await supabase
        .from("organizations")
        .select("white_glove_enabled, plan, is_active, trial_ends_at, stripe_subscription_id")
        .eq("id", orgId)
        .maybeSingle();
      if (isPaidSubscriber(org as any)) onPaid();
    } catch {
      // ignore — the listener retries on next focus
    }
  };

  // Checkout opens in a new tab; when the user comes back, re-check their plan.
  useEffect(() => {
    const onFocus = () => { recheckPaid(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const startCheckout = async (tierKey: PlanTier) => {
    setCheckingOut(tierKey);
    try {
      const isCAD = country === "CA";
      const tier = PLAN_TIERS[tierKey];
      const priceId = interval === "yearly"
        ? (isCAD ? tier.cad_yearly_price_id : tier.yearly_price_id)
        : (isCAD ? tier.cad_price_id : tier.price_id);
      const { data, error } = await supabase.functions.invoke("create-checkout", { body: { priceId, returnPath: "white-glove" } });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
      toast.success("Finish checkout in the new tab — this page continues when you're back.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to start checkout");
    } finally {
      setCheckingOut(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-2 text-sm">
        {(["monthly", "yearly"] as const).map((opt) => (
          <button key={opt} type="button" onClick={() => setInterval(opt)}
            className={cn("rounded-full border px-4 py-1.5 font-medium capitalize",
              interval === opt ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")}>
            {opt}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {PLANS.map((p) => (
          <div key={p.key} className={cn("rounded-2xl border bg-card p-4 md:p-5 flex items-center justify-between gap-4",
            (preferred ? p.key === preferred : p.popular) && "border-primary ring-2 ring-primary/30")}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{p.name}</span>
                {preferred === p.key && <span className="rounded-full bg-accent text-accent-foreground text-[10px] font-semibold px-2 py-0.5">YOUR PICK</span>}
                {p.popular && <span className="rounded-full bg-primary/10 text-primary text-[10px] font-semibold px-2 py-0.5">MOST POPULAR</span>}
              </div>
              <p className="text-xs text-muted-foreground truncate">{p.blurb}</p>
              <p className="text-sm mt-1">${p.price}<span className="text-muted-foreground text-xs">/{interval === "yearly" ? "yr" : "mo"}</span></p>
            </div>
            <Button onClick={() => startCheckout(p.key)} disabled={checkingOut !== null}>
              {checkingOut === p.key ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Choose {p.name}
            </Button>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground text-center">After checkout, come back to this tab and the next step unlocks automatically.</p>
    </div>
  );
};

export default WhiteGlovePlanPicker;
