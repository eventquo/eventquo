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
    throw new Error("No Stripe API key configured. Please add your Stripe key in Settings.");
  }
  return data.stripe_secret_key;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { item_ids } = await req.json();
    if (!item_ids || !Array.isArray(item_ids) || item_ids.length === 0) {
      throw new Error("item_ids array is required");
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const { data: items, error: itemsErr } = await supabaseAdmin
      .from("itinerary_items")
      .select("id, cost, markup_applied, trip_id, category")
      .in("id", item_ids);

    if (itemsErr || !items || items.length === 0) throw new Error("Items not found");

    const tripId = items[0].trip_id;
    const { data: trip } = await supabaseAdmin
      .from("trips")
      .select("client_id, org_id")
      .eq("id", tripId)
      .single();

    if (!trip) throw new Error("Trip not found");
    if (!trip.org_id) throw new Error("Trip has no organization");

    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("stripe_customer_id, first_name, last_name")
      .eq("id", trip.client_id)
      .single();

    if (!client?.stripe_customer_id) throw new Error("No card on file for this client");

    const stripeKey = await getOrgStripeKey(supabaseAdmin, trip.org_id);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const customer = await stripe.customers.retrieve(client.stripe_customer_id);
    if (customer.deleted) throw new Error("Stripe customer was deleted");

    const paymentMethods = await stripe.paymentMethods.list({
      customer: client.stripe_customer_id,
      type: "card",
      limit: 1,
    });

    if (paymentMethods.data.length === 0) {
      throw new Error("No payment method found for this client. Please save a card first.");
    }

    const paymentMethodId = paymentMethods.data[0].id;

    const chargeableItems = items.filter(i => !i.markup_applied && i.cost && i.cost > 0);
    if (chargeableItems.length === 0) throw new Error("No uncharged items with costs found");

    const totalMarkup = chargeableItems.reduce((sum, item) => {
      const markupCents = item.category === "dining"
        ? 1500
        : Math.round((item.cost! * 0.15) * 100);
      return sum + markupCents;
    }, 0);

    if (totalMarkup < 50) throw new Error("Markup amount too small to charge (minimum $0.50)");

    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalMarkup,
      currency: "cad",
      customer: client.stripe_customer_id,
      payment_method: paymentMethodId,
      off_session: true,
      confirm: true,
      description: `15% management fee - ${client.first_name} ${client.last_name}`,
      metadata: {
        trip_id: tripId,
        item_ids: chargeableItems.map(i => i.id).join(","),
      },
    });

    const now = new Date().toISOString();
    for (const item of chargeableItems) {
      const markupAmount = item.category === "dining" ? 15 : item.cost! * 0.15;
      await supabaseAdmin
        .from("itinerary_items")
        .update({
          markup_applied: true,
          markup_amount: markupAmount,
          markup_charged_at: now,
          markup_stripe_charge_id: paymentIntent.id,
        })
        .eq("id", item.id);
    }

    return new Response(JSON.stringify({
      success: true,
      charged_amount: totalMarkup / 100,
      items_charged: chargeableItems.length,
      payment_intent_id: paymentIntent.id,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[CHARGE-MARKUP] Error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
