import { useAuth } from "@/hooks/useAuth";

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
 * - event_todos: Starter+ (all tiers)
 * - event_seating: Professional+
 * - communication_hub: Professional+
 * - design_review: Professional+
 */
export const useOrgAddons = () => {
  const { subscription, role } = useAuth();

  // Super admins always get everything
  if (role === "super_admin") {
    return {
      addons: { event_todos: true, event_seating: true, design_review: true, communication_hub: true },
      loading: false,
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

  return { addons, loading: subscription.loading };
};
