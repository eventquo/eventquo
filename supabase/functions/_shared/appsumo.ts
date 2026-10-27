// Shared AppSumo licensing helpers: tier → EventQuo plan mapping and org plan application.
// deno-lint-ignore-file no-explicit-any

export const APPSUMO_TIER_PLAN: Record<number, string> = {
  1: "package_one", // Starter
  2: "package_two", // Professional
  3: "package_three", // Business
};

export function planForTier(tier: number | null | undefined): string {
  const t = Math.max(1, Math.min(3, Number(tier) || 1));
  return APPSUMO_TIER_PLAN[t];
}

/** Apply (or revoke) an AppSumo plan on an organization. */
export async function applyLicenseToOrg(admin: any, orgId: string, tier: number | null, active: boolean) {
  if (active) {
    await admin.from("organizations").update({
      plan: planForTier(tier),
      is_active: true,
      trial_ends_at: null,
    }).eq("id", orgId);
    return;
  }
  // Only revoke when the org has no other active AppSumo license.
  const { data: others } = await admin
    .from("appsumo_licenses")
    .select("license_key, tier")
    .eq("org_id", orgId)
    .eq("status", "active")
    .is("parent_license_key", null);
  if (others && others.length > 0) {
    const best = Math.max(...others.map((o: any) => o.tier || 1));
    await admin.from("organizations").update({ plan: planForTier(best), is_active: true }).eq("id", orgId);
    return;
  }
  await admin.from("organizations").update({ plan: "canceled" }).eq("id", orgId);
}
