import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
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

    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    const NYLAS_CLIENT_ID = Deno.env.get("NYLAS_CLIENT_ID");

    if (!NYLAS_API_KEY || !NYLAS_CLIENT_ID) {
      return new Response(redirectHtml("error", "Nylas not configured"), {
        headers: { "Content-Type": "text/html" },
      });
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
      return new Response(redirectHtml("error", "Token exchange failed"), {
        headers: { "Content-Type": "text/html" },
      });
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
          access_token: tokenData.access_token || NYLAS_API_KEY,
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
