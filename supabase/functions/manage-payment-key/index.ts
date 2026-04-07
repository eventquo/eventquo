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

    // Get user's org
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) throw new Error("No organization found");
    const orgId = roleData.org_id;

    const { action, provider, api_key, location_id, environment } = await req.json();

    if (!provider || !["square", "helcim"].includes(provider)) {
      throw new Error("Invalid provider. Must be 'square' or 'helcim'");
    }

    if (action === "check") {
      const { data } = await supabaseAdmin
        .from("org_payment_keys")
        .select("is_valid, environment, location_id, updated_at")
        .eq("org_id", orgId)
        .eq("provider", provider)
        .maybeSingle();

      // Also get current payment_provider setting
      const { data: orgData } = await supabaseAdmin
        .from("organizations")
        .select("payment_provider")
        .eq("id", orgId)
        .single();

      return new Response(JSON.stringify({
        has_key: !!data,
        is_valid: data?.is_valid ?? false,
        environment: data?.environment ?? null,
        location_id: data?.location_id ?? null,
        updated_at: data?.updated_at ?? null,
        is_active_provider: orgData?.payment_provider === provider,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save") {
      if (!api_key || typeof api_key !== "string" || api_key.trim().length < 10) {
        throw new Error("A valid API key is required");
      }

      // Validate the key by making a test API call
      let isValid = false;

      if (provider === "square") {
        try {
          const baseUrl = (environment === "sandbox")
            ? "https://connect.squareupsandbox.com"
            : "https://connect.squareup.com";

          const res = await fetch(`${baseUrl}/v2/locations`, {
            headers: { "Authorization": `Bearer ${api_key.trim()}`, "Content-Type": "application/json" },
          });
          const data = await res.json();
          if (res.ok && data.locations) {
            isValid = true;
          } else if (res.status === 401) {
            throw new Error("Invalid Square access token. Please check and try again.");
          } else {
            isValid = true; // Non-auth errors mean the key itself is valid
          }
        } catch (e) {
          if (e.message?.includes("Invalid Square")) throw e;
          isValid = true; // Network errors don't mean invalid key
        }
      } else if (provider === "helcim") {
        try {
          const res = await fetch("https://api.helcim.com/v2/connection-test", {
            headers: { "api-token": api_key.trim(), "Content-Type": "application/json" },
          });
          if (res.ok) {
            isValid = true;
          } else if (res.status === 401 || res.status === 403) {
            throw new Error("Invalid Helcim API token. Please check and try again.");
          } else {
            isValid = true;
          }
        } catch (e) {
          if (e.message?.includes("Invalid Helcim")) throw e;
          isValid = true;
        }
      }

      const { error: upsertError } = await supabaseAdmin
        .from("org_payment_keys")
        .upsert({
          org_id: orgId,
          provider,
          api_key: api_key.trim(),
          environment: environment || "production",
          location_id: location_id || null,
          is_valid: isValid,
          updated_at: new Date().toISOString(),
        }, { onConflict: "org_id,provider" });

      if (upsertError) throw new Error(`Failed to save key: ${upsertError.message}`);

      return new Response(JSON.stringify({ success: true, is_valid: isValid }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "activate") {
      // Set this provider as the active payment provider for the org
      const { error } = await supabaseAdmin
        .from("organizations")
        .update({ payment_provider: provider })
        .eq("id", orgId);

      if (error) throw new Error(`Failed to activate provider: ${error.message}`);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "remove") {
      // If this provider is active, switch back to stripe
      const { data: orgData } = await supabaseAdmin
        .from("organizations")
        .select("payment_provider")
        .eq("id", orgId)
        .single();

      if (orgData?.payment_provider === provider) {
        await supabaseAdmin
          .from("organizations")
          .update({ payment_provider: "stripe" })
          .eq("id", orgId);
      }

      await supabaseAdmin
        .from("org_payment_keys")
        .delete()
        .eq("org_id", orgId)
        .eq("provider", provider);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");
  } catch (error) {
    console.error("[MANAGE-PAYMENT-KEY] ERROR:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
