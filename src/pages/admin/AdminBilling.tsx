import { useState, useEffect, useMemo } from "react";
import { useAuth, PLAN_TIERS, PlanTier, detectUserCountry, getUserCurrencySymbol } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { CreditCard, CheckCircle2, XCircle, Loader2, ExternalLink, Crown, Clock, Download, Receipt } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { usePartnerMembership } from "@/hooks/usePartnerMembership";
import PartnerMemberBanner from "@/components/partner/PartnerMemberBanner";

interface StripeInvoice {
  id: string;
  number: string | null;
  status: string;
  amount_due: number;
  amount_paid: number;
  currency: string;
  created: number;
  period_start: number;
  period_end: number;
  invoice_pdf: string | null;
  hosted_invoice_url: string | null;
}

const tiers: { key: PlanTier; name: string; price: number; tagline: string; features: string[]; excluded?: string[]; popular?: boolean }[] = [
  {
    key: "package_one",
    name: "Starter",
    price: 29,
    tagline: "The essential toolkit for solo planners to manage leads, send contracts, and get paid faster.",
    features: [
      "Up to 3 active projects",
      "Unlimited contacts & leads",
      "1 user seat",
      "Client portal & to-do lists",
      "Booking links (terms, agreements & invoices in one flow)",
      "Stripe payment processing (0% platform markup)",
      "Email sync via Gmail/IMAP",
    ],
    excluded: [
      "CAD seating planner & floorplans",
      "Unified omnichannel inbox (messages & dialer)",
      "Company portals & ratings",
      "Task flow automations",
      "Time-stamped design approvals",
      "Staff portals & shift scheduling",
      "Advanced analytics in every module",
      "Custom branding & white-labeling",
      "Multiple brands in one CRM (unlimited additional)",
    ],
  },
  {
    key: "package_two",
    name: "Professional",
    price: 49,
    popular: true,
    tagline: "The complete all-in-one suite. Centralize logistics, company coordination, and client communication.",
    features: [
      "Unlimited active projects",
      "Up to 3 user seats",
      "Everything in Starter, plus:",
      "CAD seating planner & floorplans",
      "Unified omnichannel inbox (Twilio messaging & dialer)",
      "Dedicated company portals & ratings",
      "Automated management fee processing",
      "Time-stamped design approvals",
    ],
    excluded: [
      "Task flow automations (Triggers & conditional logic)",
      "Advanced analytics in every module",
      "Staff portals & shift scheduling",
      "Custom branding & white-labeling",
      "Custom domain mapping",
      "Mass email outreach",
      "Multiple brands in one CRM (unlimited additional)",
    ],
  },
  {
    key: "package_three",
    name: "Business",
    price: 135,
    tagline: "Enterprise-grade tools for high-volume agencies and venues looking to scale their team and brand.",
    features: [
      "Unlimited active projects",
      "Up to 10 user seats",
      "Everything in Professional, plus:",
      "Task flow automations (Triggers, conditional logic & auto-reminders)",
      "Advanced analytics in every module",
      "Dedicated staff portals & shift scheduling",
      "Full custom branding & white-labeling",
      "Custom domain mapping",
      "Mass email outreach",
      "Unlimited Additional Brands (run multiple QuoModes in one CRM)",
    ],
  },
];

const tierOrder: PlanTier[] = ["package_one", "package_two", "package_three"];

const AdminBilling = () => {
  const { subscription, refreshSubscription } = useAuth();
  const { membership } = usePartnerMembership();
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [managingPortal, setManagingPortal] = useState(false);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [invoices, setInvoices] = useState<StripeInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [resuming, setResuming] = useState(false);

  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("list-invoices");
        if (error) {
          setLoadingInvoices(false);
          return;
        }
        setInvoices(data?.invoices || []);
      } catch (e: any) {
        // Silently handle
      } finally {
        setLoadingInvoices(false);
      }
    };
    fetchInvoices();
  }, []);

  const isDowngrade = (targetKey: PlanTier): boolean => {
    if (!subscription.tier || !targetKey) return false;
    const currentIdx = tierOrder.indexOf(subscription.tier);
    const targetIdx = tierOrder.indexOf(targetKey);
    return targetIdx < currentIdx;
  };

  const country = useMemo(() => detectUserCountry(), []);
  const currencySymbol = useMemo(() => getUserCurrencySymbol(), []);

  const handleCheckout = async (tierKey: PlanTier) => {
    if (!tierKey) return;
    setCheckingOut(tierKey);
    try {
      const isCAD = country === "CA";
      const tier = PLAN_TIERS[tierKey];
      const priceId = billingInterval === "yearly"
        ? (isCAD ? tier.cad_yearly_price_id : tier.yearly_price_id)
        : (isCAD ? tier.cad_price_id : tier.price_id);
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { priceId },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Failed to start checkout");
    }
    setCheckingOut(null);
  };

  const handleManageSubscription = async () => {
    setManagingPortal(true);
    try {
      const { data, error } = await supabase.functions.invoke("customer-portal");
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Failed to open billing portal");
    }
    setManagingPortal(false);
  };

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-my-subscription", {
        body: { action: "cancel", reason: cancelReason || null },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const until = data?.access_until
        ? new Date(data.access_until).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
        : null;
      toast.success(until ? `Cancelled. You keep access until ${until}.` : "Subscription cancelled");
      setShowCancel(false);
      setCancelReason("");
      await refreshSubscription();
    } catch (e: any) {
      toast.error(e.message || "Could not cancel your plan");
    }
    setCancelling(false);
  };

  const handleResumeSubscription = async () => {
    setResuming(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-my-subscription", {
        body: { action: "resume" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Your plan will continue — billing resumed");
      await refreshSubscription();
    } catch (e: any) {
      toast.error(e.message || "Could not resume your plan");
    }
    setResuming(false);
  };

  const handleRefresh = async () => {
    await refreshSubscription();
    toast.success("Subscription status refreshed");
  };

  return (
    <div>
      <h2 className="text-xl font-semibold text-foreground mb-6">Billing & Plan</h2>

      {showCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !cancelling && setShowCancel(false)}>
          <div className="bg-background border border-border rounded-sm p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-serif font-medium text-foreground mb-2">Cancel your plan?</h3>
            <p className="text-sm text-muted-foreground mb-4">
              You'll keep full access until the end of your current billing period, and you won't be charged again.
            </p>
            <label className="block text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">
              Reason (optional)
            </label>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              className="w-full text-base border border-border rounded-sm p-2 bg-background text-foreground mb-4"
              placeholder="Tell us why you're leaving…"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCancel(false)}
                disabled={cancelling}
                className="px-4 py-2 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-muted transition-colors"
              >
                Keep Plan
              </button>
              <button
                onClick={handleCancelSubscription}
                disabled={cancelling}
                className="px-4 py-2 bg-destructive text-destructive-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:opacity-90 transition-opacity flex items-center gap-2 disabled:opacity-50"
              >
                {cancelling && <Loader2 className="w-3 h-3 animate-spin" />}
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {membership && <PartnerMemberBanner membership={membership} />}



      {/* Current status */}
      <div className="bg-background border border-border rounded-sm p-6 mb-8">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-accent" /> Current Plan
        </h3>
        {subscription.loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Checking subscription…
          </div>
        ) : subscription.subscribed ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Crown className="w-5 h-5 text-accent" />
              <span className="text-lg font-serif font-medium text-foreground">
                {subscription.tier ? PLAN_TIERS[subscription.tier].name : "Active"} Plan
              </span>
              {subscription.onTrial && (
                <span className="text-xs font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                  Trial
                </span>
              )}
            </div>
            {subscription.onTrial && subscription.trialEnd && (
              <p className="text-sm text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" /> Trial ends {new Date(subscription.trialEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
            {subscription.billingStartsAt && (
              <p className="text-sm text-muted-foreground flex items-center gap-1">
                <Clock className="w-3 h-3" /> First payment on {new Date(subscription.billingStartsAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
            {subscription.cancelAtPeriodEnd && (
              <p className="text-sm text-destructive flex items-center gap-1">
                <XCircle className="w-3 h-3" /> Cancelled — you keep access until{" "}
                {subscription.subscriptionEnd
                  ? new Date(subscription.subscriptionEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
                  : "the end of your billing period"}
                . You won't be billed again.
              </p>
            )}
            {subscription.subscriptionEnd && !subscription.onTrial && !subscription.billingStartsAt && !subscription.cancelAtPeriodEnd && (
              <p className="text-sm text-muted-foreground">
                Next billing: {new Date(subscription.subscriptionEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
            <div className="flex gap-3 mt-4">
              {subscription.subscribed && !subscription.onTrial && (
                <button
                  onClick={handleManageSubscription}
                  disabled={managingPortal}
                  className="px-4 py-2 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {managingPortal ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                  Manage Subscription
                </button>
              )}
              <button
                onClick={handleRefresh}
                className="px-4 py-2 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-muted transition-colors"
              >
                Refresh Status
              </button>
              {subscription.cancelAtPeriodEnd ? (
                <button
                  onClick={handleResumeSubscription}
                  disabled={resuming}
                  className="px-4 py-2 border border-accent text-accent text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/10 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {resuming && <Loader2 className="w-3 h-3 animate-spin" />}
                  Keep My Plan
                </button>
              ) : (
                <button
                  onClick={() => setShowCancel(true)}
                  className="px-4 py-2 border border-destructive/40 text-destructive text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-destructive/10 transition-colors"
                >
                  Cancel Plan
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm text-muted-foreground mb-2">You don't have an active subscription. Choose a plan below to get started.</p>
            <button onClick={handleRefresh} className="text-xs text-accent hover:underline">
              Refresh status
            </button>
          </div>
        )}
      </div>

      {/* Plan cards */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">
          {subscription.subscribed ? "Change Plan" : "Choose a Plan"}
        </h3>
        <div className="flex items-center gap-2 bg-muted rounded-full p-1">
          <button
            onClick={() => setBillingInterval("monthly")}
            className={`px-4 py-1.5 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors ${
              billingInterval === "monthly"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setBillingInterval("yearly")}
            className={`px-4 py-1.5 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors relative ${
              billingInterval === "yearly"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Yearly
            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-accent text-accent-foreground">
              2 months free
            </span>
          </button>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-6">
        {tiers.map((tier) => {
          const isCurrentPlan = subscription.tier === tier.key && subscription.subscribed;
          const monthlyPrice = tier.price;
          const yearlyPrice = PLAN_TIERS[tier.key!].yearly_price;
          const displayPrice = billingInterval === "yearly" ? yearlyPrice : monthlyPrice;
          const perMonthYearly = yearlyPrice / 12;
          const wouldDowngrade = subscription.subscribed && isDowngrade(tier.key);
          return (
            <div
              key={tier.key}
              className={`relative bg-background border rounded-sm p-6 flex flex-col ${
                tier.popular ? "border-accent shadow-md" : "border-border"
              } ${isCurrentPlan ? "ring-2 ring-accent" : ""}`}
            >
              {tier.popular && !isCurrentPlan && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-accent text-accent-foreground text-[10px] font-sans font-bold tracking-widest uppercase rounded-full">
                  Most Popular
                </span>
              )}
              {isCurrentPlan && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-accent text-accent-foreground text-[10px] font-sans font-bold tracking-widest uppercase rounded-full">
                  Your Plan
                </span>
              )}
              <h3 className="text-lg font-serif font-medium text-foreground">{tier.name}</h3>
              <p className="text-xs text-muted-foreground mt-1 mb-3 leading-relaxed">{tier.tagline}</p>
              <div className="mt-1 mb-1">
                <span className="text-3xl font-serif font-semibold text-foreground">{currencySymbol}{displayPrice.toFixed(2)}</span>
                <span className="text-muted-foreground font-sans text-sm">/{billingInterval === "yearly" ? "yr" : "mo"}</span>
              </div>
              {billingInterval === "yearly" && (
                <div className="mb-5">
                  <span className="text-xs font-sans text-muted-foreground">
                    {currencySymbol}{perMonthYearly.toFixed(2)}/mo · <span className="text-accent font-semibold line-through decoration-muted-foreground/50">{currencySymbol}{(monthlyPrice * 12).toFixed(2)}</span>
                  </span>
                </div>
              )}
              {billingInterval === "monthly" && <div className="mb-5" />}
              <ul className="space-y-2 mb-6 flex-1">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm font-sans text-foreground">
                    <CheckCircle2 className="w-4 h-4 text-accent shrink-0" /> {f}
                  </li>
                ))}
                {tier.excluded?.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm font-sans text-muted-foreground/50">
                    <XCircle className="w-4 h-4 text-muted-foreground/30 shrink-0" /> <span className="line-through">{f}</span>
                  </li>
                ))}
              </ul>
              {isCurrentPlan ? (
                subscription.onTrial ? (
                  <button
                    disabled
                    className="w-full py-2.5 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm bg-muted/50 text-muted-foreground cursor-default"
                  >
                    Current Plan (Trial)
                  </button>
                ) : (
                  <button
                    onClick={handleManageSubscription}
                    disabled={managingPortal}
                    className="w-full py-2.5 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    Manage Plan
                  </button>
                )
              ) : (
                <button
                  onClick={() => handleCheckout(tier.key)}
                  disabled={checkingOut !== null}
                  className={`w-full py-2.5 text-xs font-sans font-semibold tracking-widest uppercase rounded-sm transition-colors disabled:opacity-50 ${
                    wouldDowngrade
                      ? "bg-muted text-muted-foreground hover:bg-muted/80 border border-border"
                      : tier.popular
                      ? "bg-accent text-accent-foreground hover:bg-gold-dark"
                      : "bg-primary text-primary-foreground hover:bg-navy-light"
                  }`}
                >
                  {checkingOut === tier.key ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : wouldDowngrade ? (
                    "Downgrade"
                  ) : subscription.subscribed ? (
                    "Upgrade"
                  ) : subscription.onTrial ? (
                    "Lock In This Plan"
                  
                  ) : (
                    "Subscribe"
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {subscription.onTrial && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          You're on a free trial. Choose a plan now to lock it in — you won't be charged until your trial ends
          {subscription.trialEnd ? ` on ${new Date(subscription.trialEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}.
        </p>
      )}


      {/* Invoices */}
      <div className="mt-10">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-accent" /> Invoice History
        </h3>
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          {loadingInvoices ? (
            <div className="flex items-center gap-2 text-muted-foreground p-6">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading invoices…
            </div>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6">No invoices found.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Invoice</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Date</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Status</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Download</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 font-sans text-foreground">
                      {inv.number || inv.id.slice(0, 12)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {format(new Date(inv.created * 1000), "MMM d, yyyy")}
                    </td>
                    <td className="px-4 py-3 text-foreground font-medium">
                      ${(inv.amount_paid / 100).toFixed(2)} {inv.currency.toUpperCase()}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-bold tracking-widest uppercase ${
                        inv.status === "paid"
                          ? "bg-green-100 text-green-700"
                          : inv.status === "open"
                          ? "bg-yellow-100 text-yellow-700"
                          : "bg-muted text-muted-foreground"
                      }`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {inv.invoice_pdf && (
                          <a
                            href={inv.invoice_pdf}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-accent hover:text-accent/80 transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </a>
                        )}
                        {inv.hosted_invoice_url && (
                          <a
                            href={inv.hosted_invoice_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> View
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminBilling;
