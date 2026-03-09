import { useState, useEffect, useMemo } from "react";
import { useAuth, PLAN_TIERS, PlanTier } from "@/hooks/useAuth";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { supabase } from "@/integrations/supabase/client";
import { CreditCard, CheckCircle2, XCircle, Loader2, ExternalLink, Crown, Clock, Download, AlertTriangle, Receipt } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { toast } from "sonner";
import { format } from "date-fns";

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

const tiers: { key: PlanTier; name: string; price: number; features: string[]; excluded?: string[]; popular?: boolean }[] = [
  {
    key: "package_one",
    name: "Starter",
    price: 15.95,
    features: [
      "Up to 5 events",
      "50 contacts",
      "To-do lists",
      "1 user seat",
      "Overages: $0.10/contact, $0.10/event",
    ],
    excluded: ["Task flows", "Forms", "Payments & invoicing", "Messages & chat", "Staff management", "Custom branding"],
  },
  {
    key: "package_two",
    name: "Professional",
    price: 34.95,
    popular: true,
    features: [
      "Up to 25 events",
      "500 contacts",
      "To-do lists",
      "Task flows",
      "Forms",
      "Payments & invoicing",
      "Messages & chat",
      "2 user seats",
      "Overages: $0.10/contact, $0.10/event",
    ],
    excluded: ["Staff management", "Custom branding"],
  },
  {
    key: "package_three",
    name: "Business",
    price: 49.95,
    features: [
      "Up to 100 events",
      "5,000 contacts",
      "To-do lists",
      "Task flows",
      "Forms",
      "Payments & invoicing",
      "Messages & chat",
      "Staff management",
      "Custom branding",
      "5 user seats",
      "Overages: $0.10/contact, $0.10/event",
    ],
  },
];

const tierOrder: PlanTier[] = ["package_one", "package_two", "package_three"];

const AdminBilling = () => {
  const { subscription, refreshSubscription } = useAuth();
  const { contactCount, eventCount } = usePlanLimits();
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [managingPortal, setManagingPortal] = useState(false);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [invoices, setInvoices] = useState<StripeInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [downgradeTarget, setDowngradeTarget] = useState<PlanTier | null>(null);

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

  const downgradeWarnings = useMemo(() => {
    if (!downgradeTarget) return [];
    const target = PLAN_TIERS[downgradeTarget];
    const warnings: string[] = [];
    if (contactCount > target.contacts) {
      warnings.push(`You currently have ${contactCount} contacts but the new plan only allows ${target.contacts}. Overage charges will apply.`);
    }
    if (eventCount > target.events) {
      warnings.push(`You currently have ${eventCount} events but the new plan only allows ${target.events}. Overage charges will apply.`);
    }
    if (warnings.length === 0) {
      warnings.push("You'll lose access to features included in your current plan.");
    }
    return warnings;
  }, [downgradeTarget, contactCount, eventCount]);

  const handleCheckout = async (tierKey: PlanTier) => {
    if (!tierKey) return;
    // Check for downgrade
    if (subscription.subscribed && isDowngrade(tierKey)) {
      setDowngradeTarget(tierKey);
      return;
    }
    await proceedCheckout(tierKey);
  };

  const proceedCheckout = async (tierKey: PlanTier) => {
    if (!tierKey) return;
    setCheckingOut(tierKey);
    setDowngradeTarget(null);
    try {
      const priceId = billingInterval === "yearly"
        ? PLAN_TIERS[tierKey].yearly_price_id
        : PLAN_TIERS[tierKey].price_id;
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

  const handleRefresh = async () => {
    await refreshSubscription();
    toast.success("Subscription status refreshed");
  };

  return (
    <div>
      <AdminPageHeader title="Billing" backTo="/admin/settings" backLabel="Settings" />
      {/* Downgrade warning modal */}
      {downgradeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-background border border-border rounded-sm p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="w-6 h-6 text-destructive shrink-0" />
              <h3 className="text-lg font-serif font-medium text-foreground">Downgrade to {PLAN_TIERS[downgradeTarget].name}?</h3>
            </div>
            <div className="space-y-3 mb-6">
              {downgradeWarnings.map((w, i) => (
                <p key={i} className="text-sm text-muted-foreground bg-destructive/5 border border-destructive/20 rounded-sm p-3">
                  {w}
                </p>
              ))}
            </div>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDowngradeTarget(null)}
                className="px-4 py-2 text-sm font-sans font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => proceedCheckout(downgradeTarget)}
                className="px-4 py-2 text-sm font-sans font-semibold bg-destructive text-destructive-foreground rounded-sm hover:bg-destructive/90 transition-colors"
              >
                Downgrade Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      <h2 className="text-lg font-serif font-medium text-foreground mb-6">Billing & Plan</h2>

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
            {subscription.subscriptionEnd && !subscription.onTrial && (
              <p className="text-sm text-muted-foreground">
                Next billing: {new Date(subscription.subscriptionEnd).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
            <div className="flex gap-3 mt-4">
              <button
                onClick={handleManageSubscription}
                disabled={managingPortal}
                className="px-4 py-2 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {managingPortal ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                Manage Subscription
              </button>
              <button
                onClick={handleRefresh}
                className="px-4 py-2 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-muted transition-colors"
              >
                Refresh Status
              </button>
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
              <div className="mt-3 mb-1">
                <span className="text-3xl font-serif font-semibold text-foreground">${displayPrice.toFixed(2)}</span>
                <span className="text-muted-foreground font-sans text-sm">/{billingInterval === "yearly" ? "yr" : "mo"}</span>
              </div>
              {billingInterval === "yearly" && (
                <div className="mb-5">
                  <span className="text-xs font-sans text-muted-foreground">
                    ${perMonthYearly.toFixed(2)}/mo · <span className="text-accent font-semibold line-through decoration-muted-foreground/50">${(monthlyPrice * 12).toFixed(2)}</span>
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
                <button
                  onClick={handleManageSubscription}
                  disabled={managingPortal}
                  className="w-full py-2.5 border border-border text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-muted transition-colors disabled:opacity-50"
                >
                  Manage Plan
                </button>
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
                  ) : (
                    "Start Free Trial"
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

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
