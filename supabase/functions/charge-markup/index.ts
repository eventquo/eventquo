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

async function tryChargeClient(
  stripe: any,
  client: { id: string; stripe_customer_id: string; first_name: string; last_name: string },
  totalMarkupCents: number,
  tripId: string,
  chargeableItemIds: string[],
  currency: string,
): Promise<{ success: boolean; paymentIntent?: any; error?: string }> {
  try {
    const customer = await stripe.customers.retrieve(client.stripe_customer_id);
    if (customer.deleted) return { success: false, error: "Customer deleted" };

    const paymentMethods = await stripe.paymentMethods.list({
      customer: client.stripe_customer_id,
      type: "card",
      limit: 1,
    });

    if (paymentMethods.data.length === 0) {
      return { success: false, error: "No payment method" };
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalMarkupCents,
      currency,
      customer: client.stripe_customer_id,
      payment_method: paymentMethods.data[0].id,
      off_session: true,
      confirm: true,
      description: `15% management fee - ${client.first_name} ${client.last_name}`,
      metadata: {
        trip_id: tripId,
        item_ids: chargeableItemIds.join(","),
      },
    });

    return { success: true, paymentIntent };
  } catch (err: any) {
    return { success: false, error: err.message || "Charge failed" };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Authenticate the caller
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    // Verify user is an admin
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("role, org_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"]);
    
    if (!roleData || roleData.length === 0) {
      return new Response(JSON.stringify({ error: "Forbidden: admin access required" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const callerOrgId = roleData.find(r => r.role === "admin")?.org_id;
    const isSuperAdmin = roleData.some(r => r.role === "super_admin");

    const { item_ids } = await req.json();
    if (!item_ids || !Array.isArray(item_ids) || item_ids.length === 0) {
      throw new Error("item_ids array is required");
    }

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

    // Verify admin belongs to the same org
    if (!isSuperAdmin && callerOrgId !== trip.org_id) {
      return new Response(JSON.stringify({ error: "Forbidden: not your organization" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const stripeKey = await getOrgStripeKey(supabaseAdmin, trip.org_id);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const { data: orgRow } = await supabaseAdmin
      .from("organizations").select("currency").eq("id", trip.org_id).single();
    const orgCurrency = ((orgRow as any)?.currency || "CAD").toLowerCase();

    const chargeableItems = items.filter(i => !i.markup_applied && i.cost && i.cost > 0);
    if (chargeableItems.length === 0) throw new Error("No uncharged items with costs found");

    const totalMarkup = chargeableItems.reduce((sum, item) => {
      const markupCents = item.category === "dining"
        ? 1500
        : Math.round((item.cost! * 0.15) * 100);
      return sum + markupCents;
    }, 0);

    if (totalMarkup < 50) throw new Error("Markup amount too small to charge (minimum $0.50)");

    // Build ordered list of clients to try: primary contact first, then associated contacts
    const { data: primaryClient } = await supabaseAdmin
      .from("clients")
      .select("id, stripe_customer_id, first_name, last_name")
      .eq("id", trip.client_id)
      .single();

    const { data: associatedRows } = await supabaseAdmin
      .from("trip_clients")
      .select("client_id, clients:client_id(id, stripe_customer_id, first_name, last_name)")
      .eq("trip_id", tripId);

    const clientsToTry: { id: string; stripe_customer_id: string; first_name: string; last_name: string }[] = [];
    
    if (primaryClient?.stripe_customer_id) {
      clientsToTry.push(primaryClient);
    }
    
    if (associatedRows) {
      for (const row of associatedRows) {
        const c = (row as any).clients;
        if (c?.stripe_customer_id && c.id !== trip.client_id) {
          clientsToTry.push(c);
        }
      }
    }

    if (clientsToTry.length === 0) {
      throw new Error("No contacts with a card on file found for this event.");
    }

    // Try each client in order until one succeeds
    const errors: string[] = [];
    let successResult: any = null;
    let chargedClient: any = null;

    for (const client of clientsToTry) {
      const result = await tryChargeClient(stripe, client, totalMarkup, tripId, chargeableItems.map(i => i.id), orgCurrency);
      if (result.success) {
        successResult = result.paymentIntent;
        chargedClient = client;
        break;
      } else {
        errors.push(`${client.first_name} ${client.last_name}: ${result.error}`);
      }
    }

    if (!successResult) {
      throw new Error(`All cards declined. ${errors.join("; ")}`);
    }

    // Mark items as charged
    const now = new Date().toISOString();
    for (const item of chargeableItems) {
      const markupAmount = item.category === "dining" ? 15 : item.cost! * 0.15;
      await supabaseAdmin
        .from("itinerary_items")
        .update({
          markup_applied: true,
          markup_amount: markupAmount,
          markup_charged_at: now,
          markup_stripe_charge_id: successResult.id,
        })
        .eq("id", item.id);
    }

    return new Response(JSON.stringify({
      success: true,
      charged_amount: totalMarkup / 100,
      items_charged: chargeableItems.length,
      payment_intent_id: successResult.id,
      charged_contact: `${chargedClient.first_name} ${chargedClient.last_name}`,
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
