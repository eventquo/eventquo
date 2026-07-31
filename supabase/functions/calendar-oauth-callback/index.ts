import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { verifySignedState } from "../_shared/signed-state.ts";

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error || !code || !stateParam) {
      return new Response("Authorization failed or was cancelled.", {
        status: 400,
        headers: { "Content-Type": "text/html" },
      });
    }

    let state: any;
    try {
      state = await verifySignedState(stateParam);
    } catch (_e) {
      return new Response("Invalid or expired authorization request.", {
        status: 400,
        headers: { "Content-Type": "text/html" },
      });
    }
    const { user_id, org_id, provider, return_url } = state;
    if (!user_id || !org_id || !provider) {
      return new Response("Invalid authorization state.", {
        status: 400,
        headers: { "Content-Type": "text/html" },
      });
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
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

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
      const clientId = Deno.env.get("MICROSOFT_CLIENT_ID")!;
      const clientSecret = Deno.env.get("MICROSOFT_CLIENT_SECRET")!;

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
      await supabase.from("calendar_connections").update({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: expiresAt,
        account_email: accountEmail,
        is_active: true,
        updated_at: new Date().toISOString(),
      }).eq("id", existing.id);
    } else {
      await supabase.from("calendar_connections").insert({
        org_id: org_id,
        user_id: user_id,
        provider,
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: expiresAt,
        account_email: accountEmail,
        is_active: true,
      });
    }

    // Redirect back to app
    return new Response(null, {
      status: 302,
      headers: { Location: return_url || "/" },
    });
  } catch (err: unknown) {
    console.error("Calendar OAuth callback error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(`<html><body><h2>Calendar connection failed</h2><p>${message}</p></body></html>`, {
      status: 500,
      headers: { "Content-Type": "text/html" },
    });
  }
});
