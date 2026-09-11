import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { verifySignedState } from "../_shared/signed-state.ts";

function callbackUrl(origin: string, status: "success" | "error", message: string) {
  const safeOrigin = /^https:\/\/(?:app\.eventquo\.com|[a-z0-9-]+\.lovable\.app)$/i.test(origin)
    ? new URL(origin).origin
    : "https://app.eventquo.com";
  const target = new URL("/email-callback", safeOrigin);
  target.searchParams.set("kind", "calendar");
  target.searchParams.set("status", status);
  target.searchParams.set("message", message);
  return target.toString();
}

Deno.serve(async (req) => {
  let callbackOrigin = "https://app.eventquo.com";
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (!stateParam) {
      return Response.redirect(callbackUrl("https://app.eventquo.com", "error", "The connection request expired. Please try again."), 302);
    }

    let state: any;
    try {
      state = await verifySignedState(stateParam);
    } catch (_e) {
      return Response.redirect(callbackUrl("https://app.eventquo.com", "error", "The connection request is invalid or expired. Please try again."), 302);
    }
    const { user_id, org_id, provider, return_origin } = state;
    const appOrigin = typeof return_origin === "string" ? return_origin : "https://app.eventquo.com";
    callbackOrigin = appOrigin;
    if (!user_id || !org_id || !provider) {
      return Response.redirect(callbackUrl(appOrigin, "error", "The connection request is invalid. Please try again."), 302);
    }
    if (error || !code) {
      const description = url.searchParams.get("error_description");
      return Response.redirect(callbackUrl(appOrigin, "error", description || (error === "access_denied" ? "Authorization was cancelled." : "The calendar provider did not authorize the connection.")), 302);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/calendar-oauth-callback`;

    let accessToken: string;
    let refreshToken: string | null = null;
    let expiresAt: string | null = null;
    let accountEmail: string | null = null;

    if (provider === "google") {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
      if (!clientId || !clientSecret) throw new Error("Google Calendar connection is not configured");

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) throw new Error(`Token exchange failed: ${JSON.stringify(tokenData)}`);

      accessToken = tokenData.access_token;
      refreshToken = tokenData.refresh_token || null;
      if (tokenData.expires_in) {
        expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();
      }

      // Get user email
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (userInfoRes.ok) {
        const userInfo = await userInfoRes.json();
        accountEmail = userInfo.email;
      }
    } else {
      // Outlook
      const clientId = Deno.env.get("MICROSOFT_CLIENT_ID");
      const clientSecret = Deno.env.get("MICROSOFT_CLIENT_SECRET");
      if (!clientId || !clientSecret) throw new Error("Outlook Calendar connection is not configured");

      const tokenRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          scope: "offline_access Calendars.Read",
        }),
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok) throw new Error(`Token exchange failed: ${JSON.stringify(tokenData)}`);

      accessToken = tokenData.access_token;
      refreshToken = tokenData.refresh_token || null;
      if (tokenData.expires_in) {
        expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();
      }

      // Get user email
      const meRes = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        accountEmail = meData.mail || meData.userPrincipalName;
      }
    }

    // Upsert calendar connection (one per org+provider+user)
    const { data: existing } = await supabase
      .from("calendar_connections")
      .select("id")
      .eq("org_id", org_id)
      .eq("user_id", user_id)
      .eq("provider", provider)
      .maybeSingle();

    if (existing) {
      const { error: updateError } = await supabase.from("calendar_connections").update({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: expiresAt,
        account_email: accountEmail,
        is_active: true,
        updated_at: new Date().toISOString(),
      }).eq("id", existing.id);
      if (updateError) throw updateError;
    } else {
      const { error: insertError } = await supabase.from("calendar_connections").insert({
        org_id: org_id,
        user_id: user_id,
        provider,
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: expiresAt,
        account_email: accountEmail,
        is_active: true,
      });
      if (insertError) throw insertError;
    }

    // Redirect back to app
    return Response.redirect(callbackUrl(appOrigin, "success", "Calendar connected successfully."), 302);
  } catch (err: unknown) {
    console.error("Calendar OAuth callback error:", err);
    return Response.redirect(callbackUrl(callbackOrigin, "error", "EventQuo could not complete the calendar connection. Please try again."), 302);
  }
});
