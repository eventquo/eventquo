import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const PRICE_MAP: Record<string, string> = {
  "package-1": "price_1T1YVlLsAwzWAa1FedQocRJJ",
  "package-2": "price_1T1YkcLsAwzWAa1FghPxve5b",
  "package-3": "price_1T1YkpLsAwzWAa1F70xNpKKz",
  "addon-accommodation": "price_1T1YlKLsAwzWAa1FmGP5EGZ1",
  "addon-transport": "price_1T1Z7bLsAwzWAa1F7tjUinGR",
  "addon-extra-days": "price_1T1xC0LsAwzWAa1FJAuCy3NE",
  "addon-extra-people": "price_1T1xCDLsAwzWAa1FZmGB9sdY",
};

async function getOrgStripeKey(supabaseAdmin: any, orgId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("org_stripe_keys")
    .select("stripe_secret_key")
    .eq("org_id", orgId)
    .single();
  if (error || !data?.stripe_secret_key) {
    throw new Error("No Stripe API key configured. Please add your Stripe key in Settings.");
  }
  return data.stripe_secret_key;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { packageId, addonIds = [], quantities = {} } = await req.json();
    const priceId = PRICE_MAP[packageId];
    if (!priceId) throw new Error("Invalid package selected");

    // Build line items: package + optional addons
    const lineItems: { price: string; quantity: number }[] = [
      { price: priceId, quantity: 1 },
    ];

    for (const addonId of addonIds) {
      const addonPrice = PRICE_MAP[addonId];
      if (addonPrice) {
        const qty = quantities[addonId] ? Math.max(1, Number(quantities[addonId])) : 1;
        lineItems.push({ price: addonPrice, quantity: qty });
      }
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Try to get authenticated user (optional — supports guest checkout)
    let customerEmail: string | undefined;
    let customerId: string | undefined;
    let orgId: string | undefined;

    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const { data } = await supabaseAdmin.auth.getUser(token);
      if (data.user?.email) {
        customerEmail = data.user.email;

        // Get org_id from user's client record or admin role
        const { data: clientData } = await supabaseAdmin
          .from("clients")
          .select("org_id")
          .eq("user_id", data.user.id)
          .maybeSingle();
        
        if (clientData?.org_id) {
          orgId = clientData.org_id;
        } else {
          const { data: roleData } = await supabaseAdmin
            .from("user_roles")
            .select("org_id")
            .eq("user_id", data.user.id)
            .eq("role", "admin")
            .maybeSingle();
          orgId = roleData?.org_id;
        }
      }
    }

    if (!orgId) throw new Error("Organization not found. Cannot process payment.");

    const stripeKey = await getOrgStripeKey(supabaseAdmin, orgId);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Check for existing Stripe customer
    if (customerEmail) {
      const customers = await stripe.customers.list({ email: customerEmail, limit: 1 });
      if (customers.data.length > 0) {
        customerId = customers.data[0].id;
      }
    }

    const origin = req.headers.get("origin") || "https://itineraryassistant.lovable.app";

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : customerEmail,
      line_items: lineItems,
      mode: "payment",
      success_url: `${origin}/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/services`,
      metadata: { package_id: packageId, addon_ids: addonIds.join(",") },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
