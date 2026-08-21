import { verifySignedState } from "../_shared/signed-state.ts";
import {
  adminClient,
  basicAuthHeader,
  redirectUri,
  XERO_CONNECTIONS_URL,
  XERO_TOKEN_URL,
} from "../_shared/xero.ts";

function fail(message: string, status = 400) {
  return new Response(
    `<html><body style="font-family:system-ui;padding:40px"><h2>Xero connection failed</h2><p>${message}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html" } },
  );
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state");
    if (url.searchParams.get("error") || !code || !stateParam) {
      return fail("Authorization was cancelled or returned no code.");
    }

    let state: any;
    try {
      state = await verifySignedState(stateParam);
    } catch {
      return fail("Invalid or expired authorization request.");
    }

    const { user_id, org_id, email, return_url } = state;
    if (!user_id || !org_id) return fail("Invalid authorization state.");

    // Exchange the code for tokens
    const tokenRes = await fetch(XERO_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuthHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri(),
      }),
    });
    const tokens = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokens.access_token) {
      return fail(`Token exchange failed: ${tokens?.error_description || tokens?.error || tokenRes.status}`);
    }

    // Which Xero organisations did they authorise?
    const connRes = await fetch(XERO_CONNECTIONS_URL, {
      headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" },
    });
    const tenants = connRes.ok ? await connRes.json() : [];
    const available = (Array.isArray(tenants) ? tenants : [])
      .filter((t: any) => t.tenantType === "ORGANISATION")
      .map((t: any) => ({ tenantId: t.tenantId, tenantName: t.tenantName }));

    const supabase = adminClient();
    const { data: existing } = await supabase
      .from("org_xero_connections")
      .select("tenant_id")
      .eq("org_id", org_id)
      .maybeSingle();

    const keepTenant = existing?.tenant_id && available.some((t: any) => t.tenantId === existing.tenant_id)
      ? existing.tenant_id
      : available[0]?.tenantId || null;
    const tenantName = available.find((t: any) => t.tenantId === keepTenant)?.tenantName || null;

    const payload = {
      org_id,
      tenant_id: keepTenant,
      tenant_name: tenantName,
      available_tenants: available,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_expires_at: new Date(Date.now() + (tokens.expires_in ?? 1800) * 1000).toISOString(),
      status: "connected",
      last_error: null,
      connected_by: user_id,
      connected_email: email || null,
      updated_at: new Date().toISOString(),
    };

    await supabase.from("org_xero_connections").upsert(payload, { onConflict: "org_id" });

    // Pull base currency + reference data in the background so the mapping screen is ready
    if (keepTenant) {
      try {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/xero-sync-pull`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({ org_id, scope: "reference", internal: true }),
        });
      } catch (_e) { /* non-fatal */ }
    }

    return new Response(null, {
      status: 302,
      headers: { Location: return_url || "/admin/settings?section=connections" },
    });
  } catch (err) {
    console.error("xero-oauth-callback error:", err);
    return fail(err instanceof Error ? err.message : "Unknown error", 500);
  }
});
