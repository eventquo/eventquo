import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Lock, ArrowUpRight } from "lucide-react";
import { ReactNode } from "react";

const TIER_LEVEL: Record<string, number> = {
  package_one: 1,
  package_two: 2,
  package_three: 3,
};

interface UpgradeGateProps {
  minTier: string;
  featureName: string;
  children: ReactNode;
}

const UpgradeGate = ({ minTier, featureName, children }: UpgradeGateProps) => {
  const { subscription, role } = useAuth();

  // Super admins only bypass if NOT impersonating
  const isImpersonating = typeof window !== "undefined" && !!sessionStorage.getItem("impersonating_as");
  if (role === "super_admin" && !isImpersonating) return <>{children}</>;

  // Trial accounts get full feature access (package_three level)
  const currentLevel = subscription.onTrial
    ? TIER_LEVEL.package_three
    : subscription.tier ? (TIER_LEVEL[subscription.tier] ?? 0) : 0;
  const requiredLevel = TIER_LEVEL[minTier] ?? 0;

  // While subscription is loading, show children to avoid flash of lock screen
  if (subscription.loading) return <>{children}</>;

  if (currentLevel >= requiredLevel) return <>{children}</>;

  return (
    <div className="flex-1 flex items-center justify-center py-24">
      <div className="text-center max-w-md mx-auto px-6">
        <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-6">
          <Lock className="w-7 h-7 text-accent" />
        </div>
        <h2 className="text-xl font-serif font-medium text-foreground mb-2">
          Upgrade to unlock {featureName}
        </h2>
        <p className="text-sm text-muted-foreground mb-6">
          This feature is available on higher-tier plans. Upgrade your account to access {featureName.toLowerCase()} and more powerful tools.
        </p>
        <Link
          to="/admin/billing"
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
        >
          Upgrade Plan <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
};

export default UpgradeGate;
