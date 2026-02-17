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

    // Get client info
    const { data: client, error: clientErr } = await supabaseAdmin
      .from("clients")
      .select("id, email, first_name, last_name, stripe_customer_id")
      .eq("id", client_id)
      .single();

    if (clientErr || !client) throw new Error("Client not found");

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    let customerId = client.stripe_customer_id;

    // Create or find Stripe customer
    if (!customerId) {
      if (client.email) {
        const existing = await stripe.customers.list({ email: client.email, limit: 1 });
        if (existing.data.length > 0) {
          customerId = existing.data[0].id;
        }
      }
      if (!customerId) {
        const customer = await stripe.customers.create({
          name: `${client.first_name} ${client.last_name}`,
          email: client.email || undefined,
        });
        customerId = customer.id;
      }
      // Save stripe customer ID to client record
      await supabaseAdmin
        .from("clients")
        .update({ stripe_customer_id: customerId })
        .eq("id", client_id);
    }

    const origin = req.headers.get("origin") || "https://itineraryassistant.lovable.app";

    // Create a Setup Intent checkout session to save the card
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "setup",
      payment_method_types: ["card"],
      success_url: `${origin}/admin/clients/${client_id}?card_saved=true`,
      cancel_url: `${origin}/admin/clients/${client_id}`,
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
