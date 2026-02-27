import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADDON_PRICES: Record<string, { priceId: string; unitAmount: number }> = {
  accommodation: { priceId: "price_1T1YlKLsAwzWAa1FmGP5EGZ1", unitAmount: 30000 },
  transportation: { priceId: "price_1T1Z7bLsAwzWAa1F7tjUinGR", unitAmount: 30000 },
  extra_days: { priceId: "price_1T1xC0LsAwzWAa1FJAuCy3NE", unitAmount: 9500 },
  extra_people: { priceId: "price_1T1xCDLsAwzWAa1FZmGB9sdY", unitAmount: 1500 },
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

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      throw new Error("Unauthorized");
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !userData.user?.email) throw new Error("Unauthorized");

    const user = userData.user;
    const { addonIds, tripId, quantities } = await req.json();

    if (!addonIds || !Array.isArray(addonIds) || addonIds.length === 0) {
      throw new Error("No add-ons selected");
    }
    if (!tripId) throw new Error("Trip ID is required");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Get client and org_id
    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("id, org_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!client?.org_id) throw new Error("Organization not found");

    const stripeKey = await getOrgStripeKey(supabaseAdmin, client.org_id);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Build line items
    const lineItems: { price: string; quantity: number }[] = [];
    let totalAmount = 0;
    for (const id of addonIds) {
      const addon = ADDON_PRICES[id];
      if (!addon) throw new Error(`Invalid add-on: ${id}`);
      const qty = quantities?.[id] || 1;
      lineItems.push({ price: addon.priceId, quantity: qty });
      totalAmount += (addon.unitAmount * qty) / 100;
    }

    let customerId: string | undefined;
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }

    const origin = req.headers.get("origin") || "https://itineraryassistant.lovable.app";

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: lineItems,
      mode: "payment",
      success_url: `${origin}/my-trips/${tripId}?addon_success=true`,
      cancel_url: `${origin}/my-trips/${tripId}`,
      metadata: {
        type: "addon",
        trip_id: tripId,
        addon_ids: addonIds.join(","),
        user_id: user.id,
      },
    });

    if (client) {
      await supabaseAdmin.from("payments").insert({
        client_id: client.id,
        trip_id: tripId,
        amount: totalAmount,
        currency: "cad",
        status: "pending",
        package_type: `Add-ons: ${addonIds.join(", ")}`,
        stripe_session_id: session.id,
      });
    }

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
