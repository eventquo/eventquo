// Attaches an AppSumo license (from a signed token issued by appsumo-oauth)
// to the signed-in user's organization and applies the matching plan.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { verifySignedState } from "../_shared/signed-state.ts";
import { applyLicenseToOrg, planForTier } from "../_shared/appsumo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (o: unknown, status = 200) =>
    new Response(JSON.stringify(o), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Please sign in first." }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u, error: uErr } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (uErr || !u?.user) return json({ error: "Please sign in first." }, 401);

    const body = await req.json().catch(() => ({}));
    const t = typeof body?.t === "string" ? body.t : "";
    if (!t || t.length > 2000) return json({ error: "Missing activation token." }, 400);

    let licenseKey = "";
    try {
      const s = await verifySignedState<{ license_key: string }>(t, 7 * 24 * 60 * 60 * 1000);
      licenseKey = s.license_key;
    } catch {
      return json({ error: "This activation link is invalid or expired. Please click Redeem again on AppSumo." }, 400);
    }

    const { data: role } = await admin.from("user_roles").select("org_id")
      .eq("user_id", u.user.id).eq("role", "admin").not("org_id", "is", null).limit(1).maybeSingle();
    if (!role?.org_id) return json({ error: "Finish setting up your account, then try again." }, 400);
    const orgId = role.org_id as string;

    const { data: lic } = await admin.from("appsumo_licenses").select("*").eq("license_key", licenseKey).maybeSingle();
    if (!lic) return json({ error: "License not found yet. Please wait a minute and try again." }, 404);
    if (lic.status === "deactivated") return json({ error: "This AppSumo license has been deactivated." }, 400);
    if (lic.org_id && lic.org_id !== orgId) return json({ error: "This license is already linked to another EventQuo account." }, 409);

    await admin.from("appsumo_licenses").update({
      org_id: orgId,
      status: "active",
      redeemed_by: u.user.id,
      redeemed_at: lic.redeemed_at ?? new Date().toISOString(),
    }).eq("license_key", licenseKey);

    await applyLicenseToOrg(admin, orgId, lic.tier, true);
    return json({ success: true, tier: lic.tier, plan: planForTier(lic.tier) });
  } catch (e) {
    console.error("appsumo-redeem error", e);
    return json({ error: "Something went wrong activating your license." }, 500);
  }
});
