import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADDON_PRICES: Record<string, { label: string; unitAmount: number }> = {
  accommodation: { label: "Accommodation Sourcing", unitAmount: 30000 },
  transportation: { label: "Transportation Sourcing", unitAmount: 30000 },
  extra_days: { label: "Extra Days", unitAmount: 9500 },
  extra_people: { label: "Extra People", unitAmount: 1500 },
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

    const { client_id, trip_id, addons } = await req.json();
    // addons: Array<{ id: string; quantity: number }>

    if (!client_id || !trip_id || !addons || !Array.isArray(addons) || addons.length === 0) {
      throw new Error("client_id, trip_id, and addons array are required");
    }

    // Get client with Stripe customer ID
    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("stripe_customer_id, first_name, last_name, org_id")
      .eq("id", client_id)
      .single();

    if (!client?.stripe_customer_id) {
      throw new Error("No Stripe card on file for this client. Please save a card first.");
    }
    if (!client.org_id) throw new Error("Client has no organization");

    // Verify admin belongs to the same org
    if (!isSuperAdmin && callerOrgId !== client.org_id) {
      return new Response(JSON.stringify({ error: "Forbidden: not your organization" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const stripeKey = await getOrgStripeKey(supabaseAdmin, client.org_id);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const { data: orgRow } = await supabaseAdmin
      .from("organizations").select("currency").eq("id", client.org_id).single();
    const orgCurrency = ((orgRow as any)?.currency || "CAD").toLowerCase();

    // Get default payment method
    const paymentMethods = await stripe.paymentMethods.list({
      customer: client.stripe_customer_id,
      type: "card",
      limit: 1,
    });

    if (paymentMethods.data.length === 0) {
      throw new Error("No payment method found. Please save a card first.");
    }

    const paymentMethodId = paymentMethods.data[0].id;

    // Calculate total
    let totalCents = 0;
    const descriptions: string[] = [];
    for (const addon of addons) {
      if (addon.custom_amount && addon.custom_label) {
        // Custom invoice amount (already in cents)
        totalCents += addon.custom_amount;
        descriptions.push(addon.custom_label);
      } else {
        const info = ADDON_PRICES[addon.id];
        if (!info) throw new Error(`Invalid add-on: ${addon.id}`);
        const qty = Math.max(1, addon.quantity || 1);
        totalCents += info.unitAmount * qty;
        descriptions.push(`${info.label}${qty > 1 ? ` x${qty}` : ""}`);
      }
    }

    if (totalCents < 50) throw new Error("Amount too small to charge (minimum $0.50)");

    // Charge the card
    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalCents,
      currency: orgCurrency,
      customer: client.stripe_customer_id,
      payment_method: paymentMethodId,
      off_session: true,
      confirm: true,
      description: `Add-ons: ${descriptions.join(", ")} — ${client.first_name} ${client.last_name}`,
      metadata: {
        trip_id,
        addon_ids: addons.map((a: any) => a.id).join(","),
        type: "admin_addon_charge",
      },
    });

    // Record payment
    await supabaseAdmin.from("payments").insert({
      client_id,
      trip_id,
      amount: totalCents / 100,
      currency: orgCurrency,
      status: "paid",
      package_type: `Add-ons: ${descriptions.join(", ")}`,
      stripe_session_id: paymentIntent.id,
    });

    return new Response(JSON.stringify({
      success: true,
      charged_amount: totalCents / 100,
      payment_intent_id: paymentIntent.id,
      description: descriptions.join(", "),
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[CHARGE-ADDON] Error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
