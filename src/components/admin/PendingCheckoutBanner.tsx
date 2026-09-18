import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, Loader2, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

const PLAN_LABELS: Record<string, string> = {
  package_one: "Starter",
  package_two: "Professional",
  package_three: "Business",
};

/**
 * Users who picked a package on the signup screen have it stored in their
 * auth metadata (selected_package / selected_interval / selected_country) but
 * no Stripe subscription exists until they actually go through checkout.
 * This banner finishes that hand-off: it auto-launches checkout the first time
 * they land in the app, and stays visible until the subscription is live.
 *
 * It also surfaces a promo code captured at signup, which stays claimable for
 * 30 days even after the public code has expired in Stripe.
 */
const PendingCheckoutBanner = () => {
  const { user, subscription } = useAuth();
  const { orgId } = useOrgId();
  const [starting, setStarting] = useState(false);
  const [promo, setPromo] = useState<{ code: string; percent: number | null; deadline: string | null } | null>(null);
  const autoStarted = useRef(false);

  const meta = (user?.user_metadata || {}) as Record<string, any>;
  const packageId: string | undefined = meta.selected_package;
  const interval: string = meta.selected_interval || "monthly";
  const country: string = meta.selected_country || "US";

  // A free trial counts as "subscribed" in our auth state, but there is no
  // Stripe subscription behind it — only a real paid plan finishes the hand-off.
  const hasPaidPlan = subscription.subscribed && !subscription.onTrial;

  useEffect(() => {
    let cancelled = false;
    if (!orgId || hasPaidPlan) { setPromo(null); return; }
    (async () => {
      const { data } = await supabase
        .from("organizations")
        .select("promo_code, promo_percent_off, promo_claim_deadline")
        .eq("id", orgId)
        .maybeSingle();
      if (cancelled || !data?.promo_code) return;
      const deadline = data.promo_claim_deadline as string | null;
      if (deadline && new Date(deadline).getTime() < Date.now()) return;
      setPromo({
        code: data.promo_code as string,
        percent: (data.promo_percent_off as number | null) ?? null,
        deadline,
      });
    })();
    return () => { cancelled = true; };
  }, [orgId, hasPaidPlan]);

  const startCheckout = useCallback(async () => {
    if (!packageId) return;
    setStarting(true);
    try {
      await supabase.auth.updateUser({ data: { signup_checkout_started: true } });
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { packageId, interval, country },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      throw new Error("Could not start checkout");
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
      setStarting(false);
    }
  }, [packageId, interval, country]);

  // Clear the pending flag once a real paid subscription is live.
  useEffect(() => {
    if (!user || subscription.loading) return;
    if (hasPaidPlan && packageId) {
      supabase.auth.updateUser({
        data: { selected_package: null, signup_checkout_started: null },
      });
    }
  }, [user, subscription.loading, hasPaidPlan, packageId]);

  // Auto-launch checkout the first time after signup (only when they are not
  // sitting inside a free trial — trial users get the banner instead).
  useEffect(() => {
    if (autoStarted.current) return;
    if (!user || subscription.loading || hasPaidPlan || subscription.onTrial) return;
    if (!packageId || meta.signup_checkout_started) return;
    autoStarted.current = true;
    startCheckout();
  }, [user, subscription.loading, hasPaidPlan, subscription.onTrial, packageId, meta.signup_checkout_started, startCheckout]);

  if (!user || subscription.loading || hasPaidPlan) return null;

  const deadlineLabel = promo?.deadline
    ? new Date(promo.deadline).toLocaleDateString(undefined, { month: "long", day: "numeric" })
    : null;

  // Promo saved but no plan chosen yet — point them at billing.
  if (!packageId) {
    if (!promo) return null;
    return (
      <div className="bg-violet-600 text-white px-4 py-2.5 text-center">
        <p className="text-xs md:text-sm font-sans font-medium tracking-wide flex items-center justify-center gap-2 flex-wrap">
          <TicketPercent className="w-3.5 h-3.5" />
          Your <strong>{promo.code}</strong> discount{promo.percent ? ` (${promo.percent}% off)` : ""} is saved
          {deadlineLabel ? <> — claim it by <strong>{deadlineLabel}</strong>.</> : "."}
          <Link to="/admin/billing" className="underline underline-offset-2 hover:no-underline font-semibold">
            Choose a plan
          </Link>
        </p>
      </div>
    );
  }

  const label = PLAN_LABELS[packageId] || "selected";

  return (
    <div className={`${promo ? "bg-violet-600" : "bg-amber-500"} text-white px-4 py-2.5 text-center`}>
      <p className="text-xs md:text-sm font-sans font-medium tracking-wide flex items-center justify-center gap-2 flex-wrap">
        {promo ? <TicketPercent className="w-3.5 h-3.5" /> : <CreditCard className="w-3.5 h-3.5" />}
        {promo ? (
          <>
            Lock in your <strong>{promo.code}</strong> discount{promo.percent ? ` (${promo.percent}% off)` : ""} on the{" "}
            <strong>{label}</strong> plan — nothing is charged until your trial ends
            {deadlineLabel ? <>, and the code is held until <strong>{deadlineLabel}</strong>.</> : "."}
          </>
        ) : subscription.onTrial ? (
          <>Add your payment details to keep your <strong>{label}</strong> plan when your trial ends.</>
        ) : (
          <>Finish setting up your <strong>{label}</strong> plan — your subscription isn't active yet.</>
        )}
        <button
          onClick={startCheckout}
          disabled={starting}
          className="underline underline-offset-2 hover:no-underline font-semibold inline-flex items-center gap-1 disabled:opacity-70"
        >
          {starting && <Loader2 className="w-3 h-3 animate-spin" />}
          {promo ? "Lock in your discount" : "Complete checkout"}
        </button>
      </p>
    </div>
  );
};

export default PendingCheckoutBanner;
