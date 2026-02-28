import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function getOrgStripeKey(supabaseAdmin: any, orgId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("org_stripe_keys")
    .select("stripe_secret_key")
    .eq("org_id", orgId)
    .single();
  if (error || !data?.stripe_secret_key) {
    throw new Error("No Stripe API key configured for this organization.");
  }
  return data.stripe_secret_key;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { payment_id } = await req.json();
    if (!payment_id) throw new Error("payment_id is required");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Not authenticated");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData } = await supabaseClient.auth.getUser(token);
    const user = userData.user;
    if (!user?.email) throw new Error("User not authenticated");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { data: payment, error: paymentError } = await supabaseAdmin
      .from("payments")
      .select("*, clients!inner(email, stripe_customer_id, org_id)")
      .eq("id", payment_id)
      .eq("status", "pending")
      .maybeSingle();

    if (paymentError || !payment) throw new Error("Invoice not found or already paid");

    // Check if user is the direct client
    const clientEmail = (payment as any).clients?.email?.toLowerCase();
    const userEmail = user.email.toLowerCase();
    let authorized = clientEmail === userEmail;

    // Also allow secondary contacts linked via trip_clients
    if (!authorized && payment.trip_id) {
      const { data: linkedClient } = await supabaseAdmin
        .from("clients")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (linkedClient) {
        const { data: link } = await supabaseAdmin
          .from("trip_clients")
          .select("id")
          .eq("trip_id", payment.trip_id)
          .eq("client_id", linkedClient.id)
          .maybeSingle();
        if (link) authorized = true;
      }
    }

    if (!authorized) throw new Error("Unauthorized");

    const orgId = (payment as any).clients?.org_id;
    if (!orgId) throw new Error("Organization not found for this client");

    const stripeKey = await getOrgStripeKey(supabaseAdmin, orgId);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    let customerId = (payment as any).clients?.stripe_customer_id;
    if (!customerId) {
      const customers = await stripe.customers.list({ email: user.email, limit: 1 });
      if (customers.data.length > 0) {
        customerId = customers.data[0].id;
      }
    }

    const origin = req.headers.get("origin") || "https://itineraryassistant.lovable.app";
    const amountCents = Math.round(payment.amount * 100);

    const sessionParams: any = {
      line_items: [
        {
          price_data: {
            currency: payment.currency || "cad",
            product_data: {
              name: payment.package_type || "Invoice Payment",
              description: `Invoice #${payment.id.slice(0, 8).toUpperCase()}`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${origin}/portal/invoices?payment_success=true`,
      cancel_url: `${origin}/portal/invoices`,
      metadata: { payment_id: payment.id },
    };

    if (customerId) {
      sessionParams.customer = customerId;
    } else {
      sessionParams.customer_email = user.email;
    }

    const session = await stripe.checkout.sessions.create(sessionParams);

    await supabaseAdmin
      .from("payments")
      .update({ stripe_session_id: session.id })
      .eq("id", payment_id);

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("pay-invoice error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
