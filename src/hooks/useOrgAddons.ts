import { useAuth } from "@/hooks/useAuth";
import { useOrgOverrides } from "@/hooks/useOrgOverrides";

interface AddonStatuses {
  event_todos: boolean;
  event_seating: boolean;
  design_review: boolean;
  communication_hub: boolean;
  [key: string]: boolean;
}

const TIER_LEVEL: Record<string, number> = {
  package_one: 1,
  package_two: 2,
  package_three: 3,
};

/**
 * Features are now gated by subscription tier, not purchased add-ons.
 * Super admin overrides (all_addons) bypass tier checks.
 */
export const useOrgAddons = () => {
  const { subscription, role } = useAuth();
  const { has: hasOverride, loading: overrideLoading } = useOrgOverrides();

  // Super admins always get everything
  if (role === "super_admin") {
    return {
      addons: { event_todos: true, event_seating: true, design_review: true, communication_hub: true },
      loading: false,
    };
  }

  // If "all_addons" override is active, unlock everything
  if (hasOverride("all_addons")) {
    return {
      addons: { event_todos: true, event_seating: true, design_review: true, communication_hub: true },
      loading: overrideLoading || subscription.loading,
    };
  }

  const currentLevel = subscription.onTrial
    ? TIER_LEVEL.package_three
    : subscription.tier ? (TIER_LEVEL[subscription.tier] ?? 0) : 0;

  const addons: AddonStatuses = {
    event_todos: currentLevel >= 1,          // Starter+
    event_seating: currentLevel >= 2,        // Professional+
    design_review: currentLevel >= 2,        // Professional+
    communication_hub: currentLevel >= 2,    // Professional+
  };

  return { addons, loading: subscription.loading || overrideLoading };
};
