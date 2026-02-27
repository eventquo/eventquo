import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Clock } from "lucide-react";

const TrialBanner = () => {
  const { subscription } = useAuth();

  if (subscription.loading || !subscription.onTrial || !subscription.trialEnd) return null;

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
