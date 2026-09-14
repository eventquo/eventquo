import { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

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
 */
const PendingCheckoutBanner = () => {
  const { user, subscription } = useAuth();
  const [starting, setStarting] = useState(false);
  const autoStarted = useRef(false);

  const meta = (user?.user_metadata || {}) as Record<string, any>;
  const packageId: string | undefined = meta.selected_package;
  const interval: string = meta.selected_interval || "monthly";
  const country: string = meta.selected_country || "US";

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

  // A free trial counts as "subscribed" in our auth state, but there is no
  // Stripe subscription behind it — only a real paid plan finishes the hand-off.
  const hasPaidPlan = subscription.subscribed && !subscription.onTrial;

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

  if (!user || subscription.loading || hasPaidPlan || !packageId) return null;

  const label = PLAN_LABELS[packageId] || "selected";

  return (
    <div className="bg-amber-500 text-white px-4 py-2.5 text-center">
      <p className="text-xs md:text-sm font-sans font-medium tracking-wide flex items-center justify-center gap-2 flex-wrap">
        <CreditCard className="w-3.5 h-3.5" />
        {subscription.onTrial ? (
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
          Complete checkout
        </button>
      </p>
    </div>
  );
};

export default PendingCheckoutBanner;
