import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const DEFAULT_APP_URL = "https://eventquo.lovable.app";

function getAppUrl() {
  const rawAppUrl = Deno.env.get("APP_URL")?.trim();
  if (!rawAppUrl) return DEFAULT_APP_URL;
  const normalizedAppUrl = /^https?:\/\//i.test(rawAppUrl) ? rawAppUrl : `https://${rawAppUrl}`;
  try { return new URL(normalizedAppUrl).origin; } catch { return DEFAULT_APP_URL; }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const appUrl = getAppUrl();

  if (error || !code || !stateParam) {
    return Response.redirect(`${appUrl}/admin/settings?section=connections&dropbox=error`, 302);
  }

  try {
    const state = JSON.parse(atob(stateParam));
    const { org_id } = state;

    const clientId = Deno.env.get("DROPBOX_APP_KEY")!;
    const clientSecret = Deno.env.get("DROPBOX_APP_SECRET")!;
    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/dropbox-oauth-callback`;

    // Exchange code for tokens
    const tokenRes = await fetch("https://api.dropboxapi.com/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
    });

    const tokens = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(tokens.error_description || "Token exchange failed");

    // Get account email
    const accountRes = await fetch("https://api.dropboxapi.com/2/users/get_current_account", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const account = await accountRes.json();

    const expiresAt = new Date(Date.now() + (tokens.expires_in || 14400) * 1000).toISOString();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { error: upsertError } = await supabase
      .from("dropbox_connections")
      .upsert({
        org_id,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_expires_at: expiresAt,
        connected_email: account?.email || null,
      }, { onConflict: "org_id" });

    if (upsertError) throw upsertError;

    return Response.redirect(`${appUrl}/admin/settings?section=connections&dropbox=success`, 302);
  } catch (e) {
    console.error("Dropbox OAuth callback error:", e);
    return Response.redirect(`${appUrl}/admin/settings?section=connections&dropbox=error`, 302);
  }
});
