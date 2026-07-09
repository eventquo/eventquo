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
  console.log(`[ADMIN-CHARGE] ${step}${detailsStr}`);
};

// Plan price IDs (monthly)
const PLAN_PRICES: Record<string, { usd: string; cad: string }> = {
  package_one: {
    usd: "price_1TDWjyLsAwzWAa1F6hn6iU8Z",
    cad: "price_1TEsgaLsAwzWAa1FAuxBkumb",
  },
  package_two: {
    usd: "price_1TDWkrLsAwzWAa1FPhz9Tjr6",
    cad: "price_1TEshhLsAwzWAa1FKW77qtYT",
  },
  package_three: {
    usd: "price_1TrLYeLsAwzWAa1FymWMUxm7",
    cad: "price_1TrLaxLsAwzWAa1FVIbz7Cnw",
  },
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Verify caller is super_admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData.user) throw new Error("Unauthorized");

    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "super_admin")
      .single();
    if (!roleData) throw new Error("Forbidden: super_admin only");

    const { action, org_id, plan, currency, amount_cents, description } = await req.json();
    if (!org_id) throw new Error("org_id is required");
    logStep("Request", { action, org_id, plan, currency });

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Get org and owner email
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name, owner_id, stripe_customer_id")
      .eq("id", org_id)
      .single();
    if (!org) throw new Error("Organization not found");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email")
      .eq("id", org.owner_id)
      .single();
    if (!profile?.email) throw new Error("Owner email not found");

    // Get or create Stripe customer
    let customerId = org.stripe_customer_id;
    if (!customerId) {
      const customers = await stripe.customers.list({ email: profile.email, limit: 1 });
      if (customers.data.length > 0) {
        customerId = customers.data[0].id;
      } else {
        const customer = await stripe.customers.create({
          email: profile.email,
          name: org.name,
          metadata: { org_id },
        });
        customerId = customer.id;
      }
      // Save to org
      await supabaseAdmin
        .from("organizations")
        .update({ stripe_customer_id: customerId })
        .eq("id", org_id);
      logStep("Created/linked Stripe customer", { customerId });
    }

    if (action === "subscribe") {
      // Create a subscription checkout session
      if (!plan || !PLAN_PRICES[plan]) throw new Error("Invalid plan");
      const cur = currency === "cad" ? "cad" : "usd";
      const priceId = PLAN_PRICES[plan][cur];

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        line_items: [{ price: priceId, quantity: 1 }],
        mode: "subscription",
        success_url: `${req.headers.get("origin")}/super-admin/planners/${org_id}?charged=subscription`,
        cancel_url: `${req.headers.get("origin")}/super-admin/planners/${org_id}?charged=cancelled`,
        metadata: { org_id, managed_by: "super_admin" },
      });

      logStep("Checkout session created", { sessionId: session.id });
      return new Response(JSON.stringify({ url: session.url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "one_time") {
      // Create a one-time payment checkout session
      if (!amount_cents || amount_cents < 50) throw new Error("Amount must be at least 50 cents");
      const cur = currency === "cad" ? "cad" : "usd";

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        line_items: [
          {
            price_data: {
              currency: cur,
              product_data: {
                name: description || "Manual Charge",
                metadata: { org_id },
              },
              unit_amount: amount_cents,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${req.headers.get("origin")}/super-admin/planners/${org_id}?charged=payment`,
        cancel_url: `${req.headers.get("origin")}/super-admin/planners/${org_id}?charged=cancelled`,
        metadata: { org_id, managed_by: "super_admin" },
      });

      logStep("One-time checkout created", { sessionId: session.id });
      return new Response(JSON.stringify({ url: session.url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action. Use 'subscribe' or 'one_time'.");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
