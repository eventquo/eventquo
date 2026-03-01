import { Link } from "react-router-dom";
import { useAuth, PLAN_TIERS } from "@/hooks/useAuth";
import { Users, AlertTriangle, ArrowUpRight } from "lucide-react";

interface UsageLimitsProps {
  contactCount: number;
}

const UsageLimits = ({ contactCount }: UsageLimitsProps) => {
  const { subscription } = useAuth();

  if (subscription.loading) return null;

  const tier = subscription.tier ? PLAN_TIERS[subscription.tier] : (subscription.onTrial ? PLAN_TIERS.package_one : null);
  if (!tier) return null;

  const tierName = subscription.tier ? tier.name : "Free Trial";
  const contactLimit = tier.contacts;
  const isUnlimited = contactLimit === -1;

  if (isUnlimited) return null;

  const contactPct = Math.min((contactCount / contactLimit) * 100, 100);
  const contactWarning = contactPct >= 75;

  return (
    <div className={`bg-background border rounded-sm p-5 ${contactWarning ? "border-destructive/50" : "border-border"}`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          {contactWarning && <AlertTriangle className="w-4 h-4 text-destructive" />}
          Plan Usage — {tierName}
        </h3>
        <Link
          to="/admin/billing"
          className="text-xs font-sans font-semibold text-accent hover:underline flex items-center gap-1"
        >
          Upgrade <ArrowUpRight className="w-3 h-3" />
        </Link>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-sm font-sans text-foreground flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-muted-foreground" /> Contacts
          </span>
          <span className={`text-sm font-semibold font-sans ${contactWarning ? "text-destructive" : "text-foreground"}`}>
            {contactCount}/{contactLimit}
          </span>
        </div>
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              contactPct >= 100 ? "bg-destructive" : contactWarning ? "bg-amber-500" : "bg-accent"
            }`}
            style={{ width: `${contactPct}%` }}
          />
        </div>
        {contactWarning && (
          <p className="text-xs text-destructive mt-1.5 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            {contactPct >= 100 ? "Limit reached!" : "Approaching limit"} —{" "}
            <Link to="/admin/billing" className="underline hover:no-underline font-semibold">
              upgrade now
            </Link>
          </p>
        )}
      </div>
    </div>
  );
};

export default UsageLimits;
