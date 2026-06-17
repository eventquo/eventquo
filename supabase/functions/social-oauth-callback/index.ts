import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

// Normalize APP_URL: ensure it has a scheme and no trailing slash
function getAppUrl(): string {
  let raw = (Deno.env.get("APP_URL") ?? "").trim();
  if (!raw) return "https://app.eventquo.com";
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  return raw.replace(/\/+$/, "");
}

function safeRedirect(target: string): Response {
  try {
    // Validate URL before handing to Response.redirect
    new URL(target);
    return Response.redirect(target, 302);
  } catch (e) {
    console.error("[SOCIAL-OAUTH] Invalid redirect URL:", target, e);
    return new Response(
      `OAuth callback completed but redirect URL is invalid: ${target}`,
      { status: 500, headers: { "Content-Type": "text/plain" } }
    );
  }
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return atob(padded);
}

async function verifySignedState(state: string, secret: string) {
  const [payloadB64, sigB64] = state.split(".");
  if (!payloadB64 || !sigB64) {
    throw new Error("Invalid state");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const sigBinary = Uint8Array.from(fromBase64Url(sigB64), (char) => char.charCodeAt(0));
  const verified = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBinary,
    new TextEncoder().encode(payloadB64)
  );

  if (!verified) {
    throw new Error("Invalid state signature");
  }

  return JSON.parse(fromBase64Url(payloadB64));
}

Deno.serve(async (req) => {
  const appUrl = getAppUrl();
  const settingsUrl = `${appUrl}/admin/settings?section=connections`;

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateRaw = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const oauthErrorCode = url.searchParams.get("error_code");
  const oauthErrorMessage = url.searchParams.get("error_message");
  const oauthErrorReason = url.searchParams.get("error_reason");
  const oauthErrorDescription = url.searchParams.get("error_description");

  console.log("[SOCIAL-OAUTH] Callback hit. Query params:", {
    has_code: !!code,
    has_state: !!stateRaw,
    error: oauthError,
    error_code: oauthErrorCode,
    error_message: oauthErrorMessage,
    error_reason: oauthErrorReason,
    error_description: oauthErrorDescription,
    full_query: url.search,
  });

  try {
    if (oauthError || oauthErrorCode || oauthErrorMessage) {
      const msg = oauthErrorMessage || oauthErrorDescription || oauthErrorReason || oauthError || `OAuth error ${oauthErrorCode}`;
      console.error("[SOCIAL-OAUTH] Meta returned OAuth error:", msg);
      return safeRedirect(`${settingsUrl}&social_error=${encodeURIComponent(msg)}`);
    }

    if (!code || !stateRaw) {
      return safeRedirect(`${settingsUrl}&social_error=${encodeURIComponent("Missing authorization code")}`);
    }

    let state: { platform: string; userId: string; exp: number };
    try {
      const signingSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      if (!signingSecret) throw new Error("OAuth state signing secret missing");
      state = await verifySignedState(stateRaw, signingSecret);
    } catch {
      return safeRedirect(`${settingsUrl}&social_error=${encodeURIComponent("Invalid state")}`);
    }

    const { platform, userId, exp } = state;
    if (!platform || !userId || !exp || Date.now() > exp) {
      throw new Error("Expired state");
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // Get org_id
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) throw new Error("Not an admin");
    const orgId = roleData.org_id;

    // Get Meta app credentials
    const metaAppId = Deno.env.get("META_APP_ID");
    const metaAppSecret = Deno.env.get("META_APP_SECRET");

    if (!metaAppId || !metaAppSecret) {
      throw new Error("Meta App credentials not configured");
    }

    // Build callback URL (must match the one used to start OAuth)
    const callbackUrl = `${supabaseUrl}/functions/v1/social-oauth-callback`;

    // Exchange code for short-lived user token
    const tokenRes = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
      `client_id=${metaAppId}` +
      `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
      `&client_secret=${metaAppSecret}` +
      `&code=${code}`
    );
    const tokenData = await tokenRes.json();
    if (tokenData.error) throw new Error(`Token exchange failed: ${tokenData.error.message}`);

    const shortLivedToken = tokenData.access_token;

    // Exchange for long-lived token
    const longLivedRes = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
      `grant_type=fb_exchange_token` +
      `&client_id=${metaAppId}` +
      `&client_secret=${metaAppSecret}` +
      `&fb_exchange_token=${shortLivedToken}`
    );
    const longLivedData = await longLivedRes.json();
    if (longLivedData.error) throw new Error(`Long-lived token failed: ${longLivedData.error.message}`);

    const longLivedToken = longLivedData.access_token;

    if (platform === "facebook" || platform === "instagram") {
      // Get pages the user manages
      const pagesRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?access_token=${longLivedToken}&fields=id,name,access_token,instagram_business_account`
      );
      const pagesData = await pagesRes.json();
      if (pagesData.error) throw new Error(`Failed to get pages: ${pagesData.error.message}`);

      const pages = pagesData.data || [];
      if (pages.length === 0) throw new Error("No Facebook Pages found. Make sure your account manages at least one Page.");

      const page = pages[0];

      if (platform === "facebook") {
        await supabaseAdmin
          .from("social_integrations")
          .upsert({
            org_id: orgId,
            platform: "facebook",
            page_access_token: page.access_token,
            page_id: page.id,
            page_name: page.name,
            meta_app_id: metaAppId,
            is_connected: true,
            connected_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }, { onConflict: "org_id,platform" });
      }

      if (platform === "instagram") {
        const igPage = pages.find((p: any) => p.instagram_business_account) || page;
        const igAccountId = igPage.instagram_business_account?.id;

        if (!igAccountId) {
          throw new Error("No Instagram Business Account linked to your Facebook Pages. Connect your Instagram account to a Facebook Page first.");
        }

        const igRes = await fetch(
          `https://graph.facebook.com/v21.0/${igAccountId}?fields=name,username&access_token=${igPage.access_token}`
        );
        const igData = await igRes.json();

        await supabaseAdmin
          .from("social_integrations")
          .upsert({
            org_id: orgId,
            platform: "instagram",
            page_access_token: igPage.access_token,
            page_id: igAccountId,
            page_name: igData.username || igData.name || "Instagram",
            meta_app_id: metaAppId,
            is_connected: true,
            connected_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }, { onConflict: "org_id,platform" });
      }
    }

    if (platform === "whatsapp") {
      const wabaRes = await fetch(
        `https://graph.facebook.com/v21.0/me/businesses?access_token=${longLivedToken}`
      );
      const wabaData = await wabaRes.json();

      const businesses = wabaData.data || [];
      let whatsappPhoneId = null;
      let wabAccountId = null;
      let pageName = "WhatsApp Business";

      if (businesses.length > 0) {
        const bizId = businesses[0].id;
        const waAccountsRes = await fetch(
          `https://graph.facebook.com/v21.0/${bizId}/owned_whatsapp_business_accounts?access_token=${longLivedToken}`
        );
        const waAccounts = await waAccountsRes.json();

        if (waAccounts.data && waAccounts.data.length > 0) {
          wabAccountId = waAccounts.data[0].id;

          const phonesRes = await fetch(
            `https://graph.facebook.com/v21.0/${wabAccountId}/phone_numbers?access_token=${longLivedToken}`
          );
          const phonesData = await phonesRes.json();
          if (phonesData.data && phonesData.data.length > 0) {
            whatsappPhoneId = phonesData.data[0].id;
            pageName = phonesData.data[0].display_phone_number || pageName;
          }
        }
      }

      await supabaseAdmin
        .from("social_integrations")
        .upsert({
          org_id: orgId,
          platform: "whatsapp",
          page_access_token: longLivedToken,
          whatsapp_phone_number_id: whatsappPhoneId,
          whatsapp_business_account_id: wabAccountId,
          page_name: pageName,
          meta_app_id: metaAppId,
          is_connected: true,
          connected_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, { onConflict: "org_id,platform" });
    }

    return safeRedirect(`${settingsUrl}&social_connected=${platform}`);
  } catch (err: any) {
    console.error("[SOCIAL-OAUTH] Error:", err?.message ?? err);
    return safeRedirect(`${settingsUrl}&social_error=${encodeURIComponent(err?.message ?? "Unknown error")}`);
  }
});
