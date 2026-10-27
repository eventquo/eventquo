import { useEffect, useMemo, useState } from "react";
import { useAuth, PLAN_TIERS, PlanTier, detectUserCountry } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Sparkles, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isPaidSubscriber } from "@/lib/whiteGloveEligibility";

const PLANS: { key: PlanTier; name: string; price: number; blurb: string; popular?: boolean }[] = [
  { key: "package_one", name: "Starter", price: 29, blurb: "Up to 3 projects, 1 seat" },
  { key: "package_two", name: "Professional", price: 49, blurb: "Unlimited projects, 3 seats", popular: true },
  { key: "package_three", name: "Business", price: 135, blurb: "10 seats, automations, unlimited QuoModes" },
];

/**
 * Inline upgrade shown inside the White Glove step-by-step guide when the
 * subscriber is still on a trial — picks a plan and starts Stripe checkout
 * without leaving the page.
 */
const WhiteGloveUpgradeInline = ({ onPaid }: { onPaid: () => void }) => {
  const { user } = useAuth();
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const country = useMemo(() => detectUserCountry(), []);

  const recheckPaid = async () => {
    if (!user) return;
    setRechecking(true);
    try {
      const { data: orgs } = await supabase.from("user_org_memberships").select("org_id").eq("user_id", user.id);
      const ids = (orgs || []).map((o: any) => o.org_id);
      if (!ids.length) return;
      const { data: orgsData } = await supabase.from("organizations").select("id, plan, is_active, trial_ends_at").in("id", ids);
      const paid = (orgsData || []).some((o: any) => o.plan && o.plan !== "trial" && o.is_active !== false);
      if (paid) onPaid();
    } catch {
      // ignore — the listener retries on next focus
    } finally {
      setRechecking(false);
    }
  };

  // Checkout opens in a new tab; when the user comes back, re-check their plan.
  useEffect(() => {
    const onFocus = () => { recheckPaid(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const startCheckout = async (tierKey: PlanTier) => {
    setCheckingOut(tierKey);
    try {
      const isCAD = country === "CA";
      const tier = PLAN_TIERS[tierKey];
      const priceId = interval === "yearly"
        ? (isCAD ? tier.cad_yearly_price_id : tier.yearly_price_id)
        : (isCAD ? tier.cad_price_id : tier.price_id);
      const { data, error } = await supabase.functions.invoke("create-checkout", { body: { priceId } });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
      toast.success("Finish checkout in the new tab — this page updates when you're back.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to start checkout");
    } finally {
      setCheckingOut(null);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-6 md:p-10 space-y-6">
      <div className="rounded-2xl border bg-card p-8 text-center space-y-3">
        <Sparkles className="w-12 h-12 mx-auto text-accent" />
        <h1 className="text-2xl font-semibold">Subscribe to unlock White Glove Onboarding</h1>
        <p className="text-muted-foreground">Free White Glove Onboarding is included with any paid plan. Pick your package below — no need to leave this page.</p>
      </div>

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
          <div key={p.key} className={cn("rounded-2xl border bg-card p-5 flex items-center justify-between gap-4",
            p.popular && "border-primary ring-2 ring-primary/30")}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{p.name}</span>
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

      <div className="text-center space-y-2">
        <Button variant="ghost" size="sm" onClick={recheckPaid} disabled={rechecking}>
          <RefreshCw className={cn("w-4 h-4 mr-2", rechecking && "animate-spin")} /> I've subscribed — continue
        </Button>
        <p className="text-xs text-muted-foreground">After checkout this page unlocks automatically once you come back to this tab.</p>
      </div>
    </div>
  );
};

export default WhiteGloveUpgradeInline;
