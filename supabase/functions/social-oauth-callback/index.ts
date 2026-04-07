import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const appUrl = Deno.env.get("APP_URL") ?? "";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateRaw = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  const settingsUrl = `${appUrl}/admin/settings?section=connections`;

  if (error) {
    console.error("[SOCIAL-OAUTH] OAuth error:", error, errorDescription);
    return Response.redirect(`${settingsUrl}&social_error=${encodeURIComponent(errorDescription || error)}`, 302);
  }

  if (!code || !stateRaw) {
    return Response.redirect(`${settingsUrl}&social_error=${encodeURIComponent("Missing authorization code")}`, 302);
  }

  let state: { platform: string; userId: string; token: string };
  try {
    state = JSON.parse(atob(stateRaw));
  } catch {
    return Response.redirect(`${settingsUrl}&social_error=${encodeURIComponent("Invalid state")}`, 302);
  }

  const { platform, userId, token } = state;

  try {
    // Verify user
    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: authError } = await anonClient.auth.getUser();
    if (authError || !userData?.user || userData.user.id !== userId) {
      throw new Error("Authentication failed");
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

    // Get Meta app credentials from social_integrations or secrets
    const metaAppId = Deno.env.get("META_APP_ID");
    const metaAppSecret = Deno.env.get("META_APP_SECRET");

    if (!metaAppId || !metaAppSecret) {
      throw new Error("Meta App credentials not configured");
    }

    // Build callback URL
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

      // Use first page (users can change later)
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
        // Find page with Instagram business account
        const igPage = pages.find((p: any) => p.instagram_business_account) || page;
        const igAccountId = igPage.instagram_business_account?.id;

        if (!igAccountId) {
          throw new Error("No Instagram Business Account linked to your Facebook Pages. Connect your Instagram account to a Facebook Page first.");
        }

        // Get IG account info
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
      // For WhatsApp, get WABA info
      const wabaRes = await fetch(
        `https://graph.facebook.com/v21.0/me/businesses?access_token=${longLivedToken}`
      );
      const wabaData = await wabaRes.json();

      // Get WhatsApp Business Accounts
      const businesses = wabaData.data || [];
      let whatsappPhoneId = null;
      let wabAccountId = null;
      let pageName = "WhatsApp Business";

      if (businesses.length > 0) {
        // Try to find WABA under the first business
        const bizId = businesses[0].id;
        const waAccountsRes = await fetch(
          `https://graph.facebook.com/v21.0/${bizId}/owned_whatsapp_business_accounts?access_token=${longLivedToken}`
        );
        const waAccounts = await waAccountsRes.json();

        if (waAccounts.data && waAccounts.data.length > 0) {
          wabAccountId = waAccounts.data[0].id;

          // Get phone numbers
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

    return Response.redirect(`${settingsUrl}&social_connected=${platform}`, 302);
  } catch (err) {
    console.error("[SOCIAL-OAUTH] Error:", err.message);
    return Response.redirect(`${settingsUrl}&social_error=${encodeURIComponent(err.message)}`, 302);
  }
});
