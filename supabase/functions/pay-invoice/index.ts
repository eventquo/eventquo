import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface PaymentConfig {
  provider: string;
  apiKey: string;
  environment?: string;
  locationId?: string | null;
}

async function getPaymentConfig(supabaseAdmin: any, orgId: string): Promise<PaymentConfig> {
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

async function handleStripePayment(config: PaymentConfig, payment: any, user: any, origin: string, supabaseAdmin: any) {
  const stripe = new Stripe(config.apiKey, { apiVersion: "2025-08-27.basil" });
  let customerId = payment.clients?.stripe_customer_id;

  if (!customerId) {
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }
  }

  const amountCents = Math.round(payment.amount * 100);
  const sessionParams: any = {
    line_items: [{
      price_data: {
        currency: payment.currency || "cad",
        product_data: {
          name: payment.package_type || "Invoice Payment",
          description: `Invoice #${payment.id.slice(0, 8).toUpperCase()}`,
        },
        unit_amount: amountCents,
      },
      quantity: 1,
    }],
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
  await supabaseAdmin.from("payments").update({ stripe_session_id: session.id }).eq("id", payment.id);
  return { url: session.url };
}

async function handleSquarePayment(config: PaymentConfig, payment: any, user: any, origin: string, supabaseAdmin: any) {
  const baseUrl = config.environment === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";

  const amountCents = Math.round(payment.amount * 100);
  const idempotencyKey = `pay-${payment.id}-${Date.now()}`;

  // Create a Square Checkout link
  const body: any = {
    idempotency_key: idempotencyKey,
    order: {
      location_id: config.locationId || undefined,
      line_items: [{
        name: payment.package_type || "Invoice Payment",
        quantity: "1",
        base_price_money: {
          amount: amountCents,
          currency: (payment.currency || "CAD").toUpperCase(),
        },
      }],
    },
    checkout_options: {
      redirect_url: `${origin}/portal/invoices?payment_success=true`,
    },
  };

  // If we need a location_id but don't have one, fetch the first one
  if (!config.locationId) {
    const locRes = await fetch(`${baseUrl}/v2/locations`, {
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    });
    const locData = await locRes.json();
    if (locData.locations?.[0]?.id) {
      body.order.location_id = locData.locations[0].id;
    }
  }

  const res = await fetch(`${baseUrl}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    console.error("Square checkout error:", data);
    throw new Error(data.errors?.[0]?.detail || "Failed to create Square payment link");
  }

  const paymentLink = data.payment_link;
  await supabaseAdmin.from("payments").update({
    stripe_session_id: paymentLink.id, // Reuse column for tracking
  }).eq("id", payment.id);

  return { url: paymentLink.url || paymentLink.long_url };
}

async function handleHelcimPayment(config: PaymentConfig, payment: any, user: any, origin: string, supabaseAdmin: any) {
  const amountDollars = payment.amount;

  // Create a Helcim payment page (HelcimPay.js checkout)
  const res = await fetch("https://api.helcim.com/v2/helcim-pay/initialize", {
    method: "POST",
    headers: {
      "api-token": config.apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      paymentType: "purchase",
      amount: amountDollars,
      currency: (payment.currency || "CAD").toUpperCase(),
      customerCode: user.email,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    console.error("Helcim checkout error:", data);
    throw new Error(data.errors?.[0]?.message || "Failed to create Helcim payment session");
  }

  await supabaseAdmin.from("payments").update({
    stripe_session_id: data.checkoutToken || data.secretToken,
  }).eq("id", payment.id);

  // Return the Helcim checkout URL
  const checkoutUrl = `https://secure.helcim.app/helcim-pay/${data.checkoutToken}`;
  return { url: checkoutUrl };
}

Deno.serve(async (req) => {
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

    // Authorization check
    const clientEmail = (payment as any).clients?.email?.toLowerCase();
    const userEmail = user.email.toLowerCase();
    let authorized = clientEmail === userEmail;

    if (!authorized && payment.trip_id) {
      const { data: linkedClient } = await supabaseAdmin
        .from("clients").select("id").eq("user_id", user.id).maybeSingle();
      if (linkedClient) {
        const { data: link } = await supabaseAdmin
          .from("trip_clients").select("id").eq("trip_id", payment.trip_id).eq("client_id", linkedClient.id).maybeSingle();
        if (link) authorized = true;
      }
    }

    if (!authorized) throw new Error("Unauthorized");

    const orgId = (payment as any).clients?.org_id;
    if (!orgId) throw new Error("Organization not found for this client");

    const origin = req.headers.get("origin") || "https://eventquo.lovable.app";
    const config = await getPaymentConfig(supabaseAdmin, orgId);

    let result;
    switch (config.provider) {
      case "square":
        result = await handleSquarePayment(config, payment, user, origin, supabaseAdmin);
        break;
      case "helcim":
        result = await handleHelcimPayment(config, payment, user, origin, supabaseAdmin);
        break;
      default:
        result = await handleStripePayment(config, payment, user, origin, supabaseAdmin);
        break;
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
    });
  } catch (error) {
    console.error("pay-invoice error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500,
    });
  }
});
