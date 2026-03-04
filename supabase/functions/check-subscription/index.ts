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
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) throw new Error("Auth error: invalid token");
    
    const userId = claimsData.claims.sub as string;
    const userEmail = claimsData.claims.email as string;
    if (!userEmail) throw new Error("User not authenticated");
    logStep("User authenticated", { email: userEmail });

    // Check org status first
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    // Check if org has a manually-granted plan (complimentary or package override)
    if (roleData?.org_id) {
      const { data: orgCheck } = await supabaseAdmin
        .from("organizations")
        .select("plan, trial_ends_at, is_active")
        .eq("id", roleData.org_id)
        .single();

      if (orgCheck && orgCheck.is_active && orgCheck.plan === "complimentary") {
        logStep("Complimentary plan detected");
        return new Response(JSON.stringify({
          subscribed: true,
          on_trial: false,
          trial_end: null,
          product_id: null,
          subscription_end: null,
          status: "complimentary",
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Check if plan matches a package tier (manually assigned by super admin)
      const manualPlans = ["package_one", "package_two", "package_three"];
      if (orgCheck && orgCheck.is_active && manualPlans.includes(orgCheck.plan)) {
        logStep("Manually assigned plan detected", { plan: orgCheck.plan });
        // Map plan names to product IDs for tier detection
        const planProductMap: Record<string, string> = {
          package_one: "prod_U3cupfSyvDqli7",
          package_two: "prod_U3cvtoUeTbiuGc",
          package_three: "prod_U3cxpmqZQKycRf",
        };
        return new Response(JSON.stringify({
          subscribed: true,
          on_trial: false,
          trial_end: null,
          product_id: planProductMap[orgCheck.plan] || null,
          subscription_end: null,
          status: "active",
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Check org trial status

    // Use the PLATFORM's Stripe key for SaaS subscription checks
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

    if (!stripeKey) {
      logStep("No platform Stripe key, checking org trial");

      // Fall back to org trial_ends_at
      if (roleData?.org_id) {
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("plan, trial_ends_at")
          .eq("id", roleData.org_id)
          .single();

        if (org && org.trial_ends_at) {
          const trialEnd = new Date(org.trial_ends_at);
          const isTrialing = trialEnd > new Date();
          logStep("Org trial info", { plan: org.plan, trialEnd: org.trial_ends_at, isTrialing });

          if (isTrialing) {
            return new Response(JSON.stringify({
              subscribed: true,
              on_trial: true,
              trial_end: trialEnd.toISOString(),
              product_id: null,
              subscription_end: trialEnd.toISOString(),
              status: "trialing",
            }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      }

      return new Response(JSON.stringify({ subscribed: false, on_trial: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: userEmail, limit: 1 });

    if (customers.data.length === 0) {
      logStep("No Stripe customer found, checking org trial");

      if (roleData?.org_id) {
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("plan, trial_ends_at")
          .eq("id", roleData.org_id)
          .single();

        if (org && org.trial_ends_at) {
          const trialEnd = new Date(org.trial_ends_at);
          const isTrialing = trialEnd > new Date();
          logStep("Org trial info", { plan: org.plan, trialEnd: org.trial_ends_at, isTrialing });

          if (isTrialing) {
            return new Response(JSON.stringify({
              subscribed: true,
              on_trial: true,
              trial_end: trialEnd.toISOString(),
              product_id: null,
              subscription_end: trialEnd.toISOString(),
              status: "trialing",
            }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      }

      return new Response(JSON.stringify({ subscribed: false, on_trial: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const customerId = customers.data[0].id;
    logStep("Found customer", { customerId });

    const activeSubs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
    const trialSubs = await stripe.subscriptions.list({ customer: customerId, status: "trialing", limit: 1 });

    const subscription = activeSubs.data[0] || trialSubs.data[0];

    if (!subscription) {
      logStep("No active/trialing subscription");
      return new Response(JSON.stringify({ subscribed: false, on_trial: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const productId = subscription.items.data[0]?.price?.product as string;
    const subscriptionEnd = new Date(subscription.current_period_end * 1000).toISOString();
    const onTrial = subscription.status === "trialing";
    const trialEnd = subscription.trial_end
      ? new Date(subscription.trial_end * 1000).toISOString()
      : null;

    logStep("Subscription found", { productId, status: subscription.status, onTrial });

    // Update org with Stripe info
    if (roleData?.org_id) {
      await supabaseAdmin
        .from("organizations")
        .update({
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          plan: onTrial ? "trial" : "active",
        })
        .eq("id", roleData.org_id);
    }

    return new Response(JSON.stringify({
      subscribed: true,
      on_trial: onTrial,
      trial_end: trialEnd,
      product_id: productId,
      subscription_end: subscriptionEnd,
      status: subscription.status,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    logStep("ERROR", { message: error.message });
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
