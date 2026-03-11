import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateRaw = url.searchParams.get("state");

    if (!code || !stateRaw) {
      return new Response(redirectHtml("error", "Missing code or state"), {
        headers: { "Content-Type": "text/html" },
      });
    }

    const state = JSON.parse(stateRaw);
    const { user_id, provider } = state;

    if (!user_id || !provider) {
      return new Response(redirectHtml("error", "Invalid state"), {
        headers: { "Content-Type": "text/html" },
      });
    }

    const UNIFIED_API_BASE = Deno.env.get("EMAIL_API_BASE_URL") || "https://api.unified-email-provider.com";
    const UNIFIED_API_KEY = Deno.env.get("EMAIL_API_KEY") || "";
    const UNIFIED_API_SECRET = Deno.env.get("EMAIL_API_SECRET") || "";

    // Exchange code for tokens via unified API
    const tokenRes = await fetch(`${UNIFIED_API_BASE}/v1/connect/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${btoa(UNIFIED_API_KEY + ":" + UNIFIED_API_SECRET)}`,
      },
      body: JSON.stringify({
        code,
        grant_type: "authorization_code",
        redirect_uri: `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-oauth-callback`,
      }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("Token exchange failed:", tokenData);
      return new Response(redirectHtml("error", "Token exchange failed"), {
        headers: { "Content-Type": "text/html" },
      });
    }

    // Fetch account info from unified API
    const accountRes = await fetch(`${UNIFIED_API_BASE}/v1/accounts/me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const accountData = await accountRes.json();

    // Save to database using service role
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Upsert connected account
    const { error: upsertError } = await supabaseAdmin
      .from("connected_email_accounts")
      .upsert(
        {
          user_id,
          account_id: tokenData.account_id || accountData.id || tokenData.grant_id,
          provider_name: provider,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token || null,
          email_address: accountData.email || accountData.email_address || null,
          display_name: accountData.name || accountData.display_name || null,
          is_active: true,
          last_sync_at: new Date().toISOString(),
        },
        { onConflict: "user_id,account_id", ignoreDuplicates: false }
      );

    if (upsertError) {
      console.error("DB upsert error:", upsertError);
      return new Response(redirectHtml("error", "Failed to save account"), {
        headers: { "Content-Type": "text/html" },
      });
    }

    return new Response(redirectHtml("success", "Email connected successfully!"), {
      headers: { "Content-Type": "text/html" },
    });
  } catch (err) {
    console.error("email-oauth-callback error:", err);
    return new Response(redirectHtml("error", "Internal server error"), {
      headers: { "Content-Type": "text/html" },
    });
  }
});

function redirectHtml(status: string, message: string): string {
  // Redirect back to app settings with status
  const appUrl = Deno.env.get("APP_URL") || "https://eventquo.lovable.app";
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Email Connection</title></head>
<body>
  <p>${message}</p>
  <script>
    window.opener?.postMessage({ type: 'email-oauth-${status}', message: '${message}' }, '*');
    setTimeout(() => { window.location.href = '${appUrl}/admin/settings?section=email_sync'; }, 1500);
  </script>
</body>
</html>`;
}
