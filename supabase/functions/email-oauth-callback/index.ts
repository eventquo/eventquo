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
  const isSuccess = status === "success";
  const icon = isSuccess
    ? `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
    : `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
  const heading = isSuccess ? "Connected!" : "Connection Failed";
  const subtext = isSuccess ? "Your inbox has been linked. Redirecting you back..." : message + ". Redirecting...";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Email Connection – EventQuo</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0f1117;
      color: #e4e4e7;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    .card {
      background: #1a1b23;
      border: 1px solid #27272a;
      border-radius: 12px;
      padding: 48px 40px;
      text-align: center;
      max-width: 400px;
      width: 90%;
      box-shadow: 0 20px 60px rgba(0,0,0,.4);
    }
    .icon { margin-bottom: 20px; }
    h1 { font-size: 22px; font-weight: 600; margin-bottom: 8px; color: #fafafa; }
    p { font-size: 14px; color: #a1a1aa; line-height: 1.5; }
    .spinner {
      margin-top: 24px;
      width: 20px; height: 20px;
      border: 2px solid #27272a;
      border-top-color: #c9a96e;
      border-radius: 50%;
      animation: spin .6s linear infinite;
      display: inline-block;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${icon}</div>
    <h1>${heading}</h1>
    <p>${subtext}</p>
    <div class="spinner"></div>
  </div>
  <script>
    window.opener?.postMessage({ type: 'email-oauth-${status}', message: '${message}' }, '*');
    // Auto-close popup after brief display; fallback redirect if not a popup
    setTimeout(() => {
      if (window.opener) {
        window.close();
      } else {
        window.location.href = '${appUrl}/admin/settings?section=email_sync';
      }
    }, 2000);
  </script>
</body>
</html>`;
}
