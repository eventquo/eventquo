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
    const { client_id } = await req.json();
    if (!client_id) throw new Error("client_id is required");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("stripe_customer_id")
      .eq("id", client_id)
      .single();

    if (!client?.stripe_customer_id) {
      return new Response(JSON.stringify({ has_card: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    const paymentMethods = await stripe.paymentMethods.list({
      customer: client.stripe_customer_id,
      type: "card",
      limit: 1,
    });

    if (paymentMethods.data.length === 0) {
      return new Response(JSON.stringify({ has_card: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const card = paymentMethods.data[0].card;

    // Update client record with card info
    await supabaseAdmin
      .from("clients")
      .update({
        card_last4: card?.last4 || null,
        card_brand: card?.brand || null,
      })
      .eq("id", client_id);

    return new Response(JSON.stringify({
      has_card: true,
      last4: card?.last4,
      brand: card?.brand,
      exp_month: card?.exp_month,
      exp_year: card?.exp_year,
    }), {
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
