import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { priceId } = await req.json();
    if (!priceId) throw new Error("priceId is required");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("Platform Stripe key not configured");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data } = await supabaseAdmin.auth.getUser(token);
    const user = data.user;
    if (!user?.email) throw new Error("User not authenticated");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Check for existing customer
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;

      // Check if already subscribed
      const subs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
      if (subs.data.length > 0) {
        throw new Error("You already have an active subscription. Manage it from your billing settings.");
      }
    }

    // Check if user is still on a system trial — if so, anchor billing to trial end
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    let subscriptionData: Record<string, any> = {};

    if (roleData?.org_id) {
      const { data: org } = await supabaseAdmin
        .from("organizations")
        .select("trial_ends_at, plan")
        .eq("id", roleData.org_id)
        .single();

      if (org?.trial_ends_at && org.plan === "trial") {
        const trialEnd = new Date(org.trial_ends_at);
        const now = new Date();
        if (trialEnd > now) {
          // Trial still active — start billing when trial ends
          subscriptionData.billing_cycle_anchor = Math.floor(trialEnd.getTime() / 1000);
          subscriptionData.proration_behavior = "none";
          console.log("[CREATE-CHECKOUT] Trial active, anchoring billing to", trialEnd.toISOString());
        }
      }
    }

    const origin = req.headers.get("origin") || "https://event-flow-application.lovable.app";

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${origin}/admin?subscription_success=true`,
      cancel_url: `${origin}/admin?subscription_cancelled=true`,
      ...(Object.keys(subscriptionData).length > 0
        ? { subscription_data: subscriptionData }
        : {}),
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("create-checkout error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
