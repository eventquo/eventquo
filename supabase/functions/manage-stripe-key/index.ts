import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[MANAGE-STRIPE-KEY] ${step}${detailsStr}`);
};

serve(async (req) => {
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

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Get user's org
    const { data: roleData } = await supabaseClient
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) throw new Error("No organization found");
    const orgId = roleData.org_id;

    const { action, stripe_key } = await req.json();
    logStep("Action", { action, orgId });

    if (action === "check") {
      // Check if a key exists (don't return the actual key)
      const { data } = await supabaseClient
        .from("org_stripe_keys")
        .select("is_valid, updated_at")
        .eq("org_id", orgId)
        .maybeSingle();

      return new Response(JSON.stringify({
        has_key: !!data,
        is_valid: data?.is_valid ?? false,
        updated_at: data?.updated_at ?? null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save") {
      if (!stripe_key || typeof stripe_key !== "string") {
        throw new Error("Stripe key is required");
      }

      // Validate format
      const validPrefixes = ["sk_live_", "sk_test_", "rk_live_", "rk_test_"];
      if (!validPrefixes.some(p => stripe_key.startsWith(p))) {
        throw new Error("Invalid Stripe key format. Must start with sk_live_, sk_test_, rk_live_, or rk_test_");
      }

      // Validate by making a test API call
      let isValid = false;
      try {
        const stripe = new Stripe(stripe_key, { apiVersion: "2025-08-27.basil" });
        // Use balance.retrieve — a lightweight call that most restricted keys can access
        await stripe.balance.retrieve();
        isValid = true;
        logStep("Stripe key validated successfully");
      } catch (e) {
        // If the error is a permissions error, the key itself is valid — just limited
        if (e.type === "StripePermissionError" || e.code === "restricted_api_key_denied") {
          isValid = true;
          logStep("Stripe key is valid but restricted — accepted");
        } else if (e.type === "StripeAuthenticationError") {
          logStep("Stripe key authentication failed", { error: e.message });
          throw new Error("Invalid Stripe API key. Please check and try again.");
        } else {
          isValid = true;
          logStep("Stripe key accepted (non-auth error)", { error: e.message });
        }
      }

      // Upsert the key
      const { error: upsertError } = await supabaseClient
        .from("org_stripe_keys")
        .upsert({
          org_id: orgId,
          stripe_secret_key: stripe_key,
          is_valid: isValid,
          updated_at: new Date().toISOString(),
        }, { onConflict: "org_id" });

      if (upsertError) throw new Error(`Failed to save key: ${upsertError.message}`);

      logStep("Key saved successfully");
      return new Response(JSON.stringify({ success: true, is_valid: isValid }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "remove") {
      await supabaseClient
        .from("org_stripe_keys")
        .delete()
        .eq("org_id", orgId);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");
  } catch (error) {
    logStep("ERROR", { message: error.message });
    // Surface validation-style errors verbatim, but hide internal details.
    const safeMessage = /^(Invalid Stripe|Stripe key|No organization|Stripe key is required|Invalid action)/i.test(error.message || "")
      ? error.message
      : "An internal error occurred. Please try again.";
    return new Response(JSON.stringify({ error: safeMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
