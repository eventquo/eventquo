import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Clock, CheckCircle2 } from "lucide-react";

const TrialBanner = () => {
  const { subscription } = useAuth();

  if (subscription.loading) return null;

  // Case 1: Subscribed with a paid plan, still inside Stripe's trial window.
  // Show a positive "your plan is active, first payment on X" banner.
  if (subscription.subscribed && subscription.billingStartsAt) {
    const billingDate = new Date(subscription.billingStartsAt);
    const dateLabel = billingDate.toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    const tierLabel =
      subscription.tier === "package_three"
        ? "Business"
        : subscription.tier === "package_two"
        ? "Professional"
        : subscription.tier === "package_one"
        ? "Starter"
        : "";
    return (
      <div className="bg-emerald-600 text-white px-4 py-2.5 text-center">
        <p className="text-xs md:text-sm font-sans font-medium tracking-wide flex items-center justify-center gap-2 flex-wrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Your {tierLabel} plan is active. First payment on{" "}
          <strong>{dateLabel}</strong>.
          <Link
            to="/admin/billing"
            className="underline underline-offset-2 hover:no-underline font-semibold"
          >
            Manage billing
          </Link>
        </p>
      </div>
    );
  }

  // Case 2: Legacy free-trial (no paid plan attached yet).
  if (!subscription.onTrial || !subscription.trialEnd) return null;

  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(subscription.trialEnd).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  );

  return (
    <div className="bg-accent text-accent-foreground px-4 py-2.5 text-center">
      <p className="text-xs md:text-sm font-sans font-medium tracking-wide flex items-center justify-center gap-2 flex-wrap">
        <Clock className="w-3.5 h-3.5" />
        Your free trial ends in <strong>{daysLeft} day{daysLeft !== 1 ? "s" : ""}</strong>.
        <Link
          to="/admin/billing"
          className="underline underline-offset-2 hover:no-underline font-semibold"
        >
          Upgrade now
        </Link>
      </p>
    </div>
  );
};

export default TrialBanner;
