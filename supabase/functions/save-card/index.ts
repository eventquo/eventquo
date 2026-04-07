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
    const userId = claimsData.claims.sub;

    const { client_id, return_url } = await req.json();
    if (!client_id) throw new Error("client_id is required");

    const { data: client, error: clientErr } = await supabaseAdmin
      .from("clients")
      .select("id, email, first_name, last_name, stripe_customer_id, org_id, user_id")
      .eq("id", client_id)
      .single();

    if (clientErr || !client) throw new Error("Client not found");
    if (!client.org_id) throw new Error("Client has no organization");

    // Authorization: caller must be admin in same org or the client themselves
    const isClientSelf = client.user_id === userId;
    if (!isClientSelf) {
      const { data: role } = await supabaseAdmin
        .from("user_roles")
        .select("role, org_id")
        .eq("user_id", userId)
        .in("role", ["admin", "super_admin"])
        .limit(1);

      const isAuthorized = role?.some(
        (r: any) => r.role === "super_admin" || (r.role === "admin" && r.org_id === client.org_id)
      );
      if (!isAuthorized) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 403,
        });
      }
    }

    const config = await getPaymentConfig(supabaseAdmin, client.org_id);
    const origin = req.headers.get("origin") || "https://eventquo.lovable.app";
    const successUrl = return_url ? `${return_url}${return_url.includes('?') ? '&' : '?'}card_saved=true` : `${origin}/admin/clients/${client_id}?card_saved=true`;
    const cancelUrl = return_url || `${origin}/admin/clients/${client_id}`;

    if (config.provider === "stripe") {
      const stripe = new Stripe(config.apiKey, { apiVersion: "2025-08-27.basil" });
      let customerId = client.stripe_customer_id;

      if (!customerId) {
        if (client.email) {
          const existing = await stripe.customers.list({ email: client.email, limit: 1 });
          if (existing.data.length > 0) customerId = existing.data[0].id;
        }
        if (!customerId) {
          const customer = await stripe.customers.create({
            name: `${client.first_name} ${client.last_name}`,
            email: client.email || undefined,
          });
          customerId = customer.id;
        }
        await supabaseAdmin.from("clients").update({ stripe_customer_id: customerId }).eq("id", client_id);
      }

      const session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode: "setup",
        payment_method_types: ["card"],
        success_url: successUrl,
        cancel_url: cancelUrl,
      });

      return new Response(JSON.stringify({ url: session.url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }

    if (config.provider === "square") {
      const baseUrl = config.environment === "sandbox"
        ? "https://connect.squareupsandbox.com"
        : "https://connect.squareup.com";

      // Square: create a card-on-file link via checkout
      let locationId = config.locationId;
      if (!locationId) {
        const locRes = await fetch(`${baseUrl}/v2/locations`, {
          headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
        });
        const locData = await locRes.json();
        locationId = locData.locations?.[0]?.id;
      }

      // Create a $0 checkout for card storage
      const res = await fetch(`${baseUrl}/v2/online-checkout/payment-links`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotency_key: `save-card-${client_id}-${Date.now()}`,
          order: {
            location_id: locationId,
            line_items: [{
              name: "Save Card on File",
              quantity: "1",
              base_price_money: { amount: 0, currency: "CAD" },
            }],
          },
          checkout_options: {
            redirect_url: successUrl,
          },
          pre_populated_data: {
            buyer_email: client.email || undefined,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.errors?.[0]?.detail || "Failed to create Square card link");

      return new Response(JSON.stringify({ url: data.payment_link?.url || data.payment_link?.long_url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }

    if (config.provider === "helcim") {
      // Helcim: create a HelcimPay.js verify session
      const res = await fetch("https://api.helcim.com/v2/helcim-pay/initialize", {
        method: "POST",
        headers: { "api-token": config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentType: "verify",
          amount: 0,
          currency: "CAD",
          customerCode: client.email || client_id,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.errors?.[0]?.message || "Failed to create Helcim card verification");

      const checkoutUrl = `https://secure.helcim.app/helcim-pay/${data.checkoutToken}`;
      return new Response(JSON.stringify({ url: checkoutUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200,
      });
    }

    throw new Error("Unsupported payment provider");
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500,
    });
  }
});
