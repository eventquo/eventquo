// AppSumo OAuth redirect URL. AppSumo sends buyers here with ?code=...
// We exchange the code for the license key, then send the buyer into the app
// with a signed token so they can attach the license to their account.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { signState } from "../_shared/signed-state.ts";

const APP_URL = (Deno.env.get("APP_URL") || "https://app.eventquo.com").replace(/\/+$/, "");
const REDIRECT_URI = `${Deno.env.get("SUPABASE_URL")}/functions/v1/appsumo-oauth`;

const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to } });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  // Portal validation: plain GET with no code must return 200.
  if (!code) return new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } });

  const clientId = Deno.env.get("APPSUMO_CLIENT_ID");
  const clientSecret = Deno.env.get("APPSUMO_CLIENT_SECRET");
  if (!clientId || !clientSecret) return redirect(`${APP_URL}/appsumo/activate?error=not_configured`);

  try {
    const tokenRes = await fetch("https://appsumo.com/openid/token/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });
    const token = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !token.access_token) {
      console.error("AppSumo token exchange failed", tokenRes.status, token?.error);
      return redirect(`${APP_URL}/appsumo/activate?error=token`);
    }

    const licRes = await fetch(`https://appsumo.com/openid/license_key/?access_token=${encodeURIComponent(token.access_token)}`);
    const lic = await licRes.json().catch(() => ({}));
    const licenseKey = String(lic.license_key || "");
    if (!licRes.ok || !/^[0-9a-f-]{36}$/i.test(licenseKey)) {
      console.error("AppSumo license fetch failed", licRes.status);
      return redirect(`${APP_URL}/appsumo/activate?error=license`);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: existing } = await admin.from("appsumo_licenses").select("license_key").eq("license_key", licenseKey).maybeSingle();
    if (!existing) {
      await admin.from("appsumo_licenses").insert({ license_key: licenseKey, status: lic.status === "active" ? "active" : "inactive", last_event: "oauth" });
    }

    const t = await signState({ license_key: licenseKey });
    return redirect(`${APP_URL}/appsumo/activate?t=${encodeURIComponent(t)}`);
  } catch (e) {
    console.error("appsumo-oauth error", e);
    return redirect(`${APP_URL}/appsumo/activate?error=unknown`);
  }
});
