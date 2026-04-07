import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

function getAppUrl(): string {
  const raw = Deno.env.get("APP_URL") || "https://eventquo.com";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return `https://${raw}`;
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateRaw = url.searchParams.get("state");

    if (!code || !stateRaw) {
      const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
      return Response.redirect(`${appUrl}/email-callback?status=error&message=${encodeURIComponent("Missing code or state")}`, 302);
    }

    const state = JSON.parse(stateRaw);
    const { user_id, provider } = state;

    if (!user_id || !provider) {
      const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
      return Response.redirect(`${appUrl}/email-callback?status=error&message=${encodeURIComponent("Invalid state")}`, 302);
    }

    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    const NYLAS_CLIENT_ID = Deno.env.get("NYLAS_CLIENT_ID");

    if (!NYLAS_API_KEY || !NYLAS_CLIENT_ID) {
      const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
      return Response.redirect(`${appUrl}/email-callback?status=error&message=${encodeURIComponent("Nylas not configured")}`, 302);
    }

    const CALLBACK_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-oauth-callback`;

    // Exchange authorization code for a grant via Nylas v3
    const tokenRes = await fetch("https://api.us.nylas.com/v3/connect/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${btoa(`${NYLAS_CLIENT_ID}:${NYLAS_API_KEY}`)}`,
      },
      body: JSON.stringify({
        code,
        grant_type: "authorization_code",
        redirect_uri: CALLBACK_URL,
      }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.grant_id) {
      console.error("Nylas token exchange failed:", tokenData);
      const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
      return Response.redirect(`${appUrl}/email-callback?status=error&message=${encodeURIComponent("Token exchange failed")}`, 302);
    }

    // Save to database using service role
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { error: upsertError } = await supabaseAdmin
      .from("connected_email_accounts")
      .upsert(
        {
          user_id,
          account_id: tokenData.grant_id,
          provider_name: provider,
          access_token: tokenData.access_token || tokenData.grant_id,
          refresh_token: tokenData.grant_id, // Store grant_id for future API calls
          email_address: tokenData.email || null,
          display_name: tokenData.email || null,
          is_active: true,
          last_sync_at: new Date().toISOString(),
        },
        { onConflict: "user_id,account_id", ignoreDuplicates: false }
      );

    if (upsertError) {
      console.error("DB upsert error:", upsertError);
      const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
      return Response.redirect(`${appUrl}/email-callback?status=error&message=${encodeURIComponent("Failed to save account")}`, 302);
    }

    const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
    const redirectUrl = `${appUrl}/email-callback?status=success&message=${encodeURIComponent("Email connected successfully!")}`;
    return Response.redirect(redirectUrl, 302);
  } catch (err) {
    console.error("email-oauth-callback error:", err);
    const appUrl = Deno.env.get("APP_URL") || Deno.env.get("APP_URL") || "https://eventquo.com";
    const redirectUrl = `${appUrl}/email-callback?status=error&message=${encodeURIComponent("Internal server error")}`;
    return Response.redirect(redirectUrl, 302);
  }
});
