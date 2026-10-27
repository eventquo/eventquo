/** White Glove Onboarding requires a paid plan — trial accounts must subscribe first. */
export const isPaidSubscriber = (org: { plan?: string | null; is_active?: boolean | null; trial_ends_at?: string | null } | null | undefined) => {
  if (!org || org.is_active === false) return false;
  const plan = (org.plan || "").toLowerCase();
  if (!plan || ["trial", "free", "canceled", "cancelled", "inactive"].includes(plan)) return false;
  if (org.trial_ends_at && new Date(org.trial_ends_at).getTime() > Date.now()) return false;
  return true;
};
