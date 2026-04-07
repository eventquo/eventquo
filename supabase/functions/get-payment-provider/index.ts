import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function getPaymentConfig(supabaseAdmin: any, orgId: string) {
  const { data: org } = await supabaseAdmin
    .from("organizations")
    .select("payment_provider")
    .eq("id", orgId)
    .single();

  const provider = org?.payment_provider || "stripe";

  if (provider === "stripe") {
    const { data } = await supabaseAdmin
      .from("org_stripe_keys")
      .select("stripe_secret_key")
      .eq("org_id", orgId)
      .single();
    if (!data?.stripe_secret_key) throw new Error("No Stripe API key configured.");
    return { provider: "stripe", apiKey: data.stripe_secret_key };
  }

  const { data } = await supabaseAdmin
    .from("org_payment_keys")
    .select("api_key, environment, location_id")
    .eq("org_id", orgId)
    .eq("provider", provider)
    .single();

  if (!data?.api_key) throw new Error(`No ${provider} API key configured.`);
  return { provider, apiKey: data.api_key, environment: data.environment, locationId: data.location_id };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await anonClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 401,
      });
    }

    const { action, org_id } = await req.json();
    if (!org_id) throw new Error("org_id is required");

    if (action === "get_provider") {
      const { data: org } = await supabaseAdmin
        .from("organizations")
        .select("payment_provider")
        .eq("id", org_id)
        .single();

      return new Response(JSON.stringify({ provider: org?.payment_provider || "stripe" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");
  } catch (error) {
    console.error("get-payment-provider error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400,
    });
  }
});
