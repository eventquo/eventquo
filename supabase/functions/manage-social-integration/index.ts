import { createClient } from "npm:@supabase/supabase-js@2.57.2";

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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      throw new Error("No authorization header");
    }

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) throw new Error("Auth error: invalid token");
    const userId = claimsData.claims.sub;

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Get user's org (admin only)
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) throw new Error("No organization found or not an admin");
    const orgId = roleData.org_id;

    const { action, platform, page_access_token, page_id, page_name, meta_app_id, meta_app_secret, whatsapp_phone_number_id, whatsapp_business_account_id } = await req.json();

    if (!platform || !["facebook", "instagram", "whatsapp"].includes(platform)) {
      throw new Error("Invalid platform. Must be facebook, instagram, or whatsapp");
    }

    if (action === "oauth_url") {
      const metaAppId = Deno.env.get("META_APP_ID");
      if (!metaAppId) throw new Error("Meta App not configured. Contact support.");

      const callbackUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/social-oauth-callback`;
      const state = btoa(JSON.stringify({ platform, userId, token }));

      let scopes = "";
      if (platform === "facebook") {
        scopes = "pages_messaging,pages_manage_metadata,pages_read_engagement";
      } else if (platform === "instagram") {
        scopes = "pages_messaging,pages_manage_metadata,instagram_manage_messages,instagram_basic";
      } else if (platform === "whatsapp") {
        scopes = "whatsapp_business_messaging,whatsapp_business_management,business_management";
      }

      const oauthUrl = `https://www.facebook.com/v21.0/dialog/oauth?` +
        `client_id=${metaAppId}` +
        `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
        `&scope=${scopes}` +
        `&state=${encodeURIComponent(state)}`;

      return new Response(JSON.stringify({ url: oauthUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "check") {
      const { data } = await supabaseAdmin
        .from("social_integrations")
        .select("id, platform, page_id, page_name, is_connected, connected_at, whatsapp_phone_number_id")
        .eq("org_id", orgId)
        .eq("platform", platform)
        .maybeSingle();

      return new Response(JSON.stringify({
        connected: !!data?.is_connected,
        page_name: data?.page_name || null,
        page_id: data?.page_id || null,
        whatsapp_phone_number_id: data?.whatsapp_phone_number_id || null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save") {
      // Validate the token by making a test call to Meta Graph API
      if (platform === "facebook" || platform === "instagram") {
        if (!page_access_token) throw new Error("Page access token is required");

        try {
          const testRes = await fetch(`https://graph.facebook.com/v21.0/me?access_token=${page_access_token}`);
          const testData = await testRes.json();
          if (testData.error) {
            throw new Error(`Invalid token: ${testData.error.message}`);
          }
        } catch (e) {
          if (e.message.startsWith("Invalid token")) throw e;
          throw new Error("Failed to validate token with Meta API");
        }
      }

      const upsertData: Record<string, unknown> = {
        org_id: orgId,
        platform,
        is_connected: true,
        connected_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (page_access_token) upsertData.page_access_token = page_access_token;
      if (page_id) upsertData.page_id = page_id;
      if (page_name) upsertData.page_name = page_name;
      if (meta_app_id) upsertData.meta_app_id = meta_app_id;
      if (meta_app_secret) upsertData.meta_app_secret = meta_app_secret;
      if (whatsapp_phone_number_id) upsertData.whatsapp_phone_number_id = whatsapp_phone_number_id;
      if (whatsapp_business_account_id) upsertData.whatsapp_business_account_id = whatsapp_business_account_id;

      const { error } = await supabaseAdmin
        .from("social_integrations")
        .upsert(upsertData, { onConflict: "org_id,platform" });

      if (error) throw new Error(`Failed to save: ${error.message}`);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "disconnect") {
      const { error } = await supabaseAdmin
        .from("social_integrations")
        .update({
          is_connected: false,
          page_access_token: null,
          page_id: null,
          page_name: null,
          meta_app_id: null,
          meta_app_secret: null,
          whatsapp_phone_number_id: null,
          whatsapp_business_account_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("org_id", orgId)
        .eq("platform", platform);

      if (error) throw new Error(`Failed to disconnect: ${error.message}`);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");
  } catch (error) {
    console.error("[MANAGE-SOCIAL-INTEGRATION] ERROR:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
