// Messaging/calling access follows the subscription tier (Professional+, trials, beta),
// with legacy add-on rows still honoured.
const BLOCKED_PLANS = new Set(["canceled", "cancelled", "free", "package_one", "inactive", "expired"]);

export async function hasMessagingAccess(supabaseAdmin: any, orgId: string): Promise<boolean> {
  const [{ data: addon }, { data: org }] = await Promise.all([
    supabaseAdmin.from("org_addons").select("is_active").eq("org_id", orgId).eq("addon_key", "communication_hub").maybeSingle(),
    supabaseAdmin.from("organizations").select("plan, trial_ends_at").eq("id", orgId).maybeSingle(),
  ]);
  if (addon?.is_active) return true;
  if (!org) return false;
  if (org.trial_ends_at && new Date(org.trial_ends_at) > new Date()) return true;
  return !!org.plan && !BLOCKED_PLANS.has(String(org.plan).toLowerCase());
}
