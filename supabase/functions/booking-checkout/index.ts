import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { token, booking_id } = await req.json();
    if (!token || !booking_id) {
      return new Response(JSON.stringify({ error: "Missing token or booking_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate booking link via token (public, but token-gated)
    const { data: bl, error: blErr } = await supabase
      .from("booking_links")
      .select("id, token, org_id, trip_id, invoice_items, tax_rate, payment_term_id, status")
      .eq("id", booking_id)
      .eq("token", token)
      .single();

    if (blErr || !bl || bl.status !== "active") {
      return new Response(JSON.stringify({ error: "Invalid booking link" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Compute deposit
    const items = (bl.invoice_items as any[]) || [];
    const subtotal = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 1), 0);
    const taxRate = Number(bl.tax_rate || 0);
    const total = subtotal + (subtotal * taxRate) / 100;

    let depositAmt = total;
    let depositPercent = 100;
    if (bl.payment_term_id) {
      const { data: pt } = await supabase
        .from("payment_terms")
        .select("deposit_percent, label")
        .eq("id", bl.payment_term_id)
        .single();
      if (pt?.deposit_percent != null) {
        depositPercent = Number(pt.deposit_percent);
        depositAmt = (total * depositPercent) / 100;
      }
    }

    if (!depositAmt || depositAmt <= 0) {
      return new Response(JSON.stringify({ error: "Invalid deposit amount" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get org Stripe key
    const { data: keyRow } = await supabase
      .from("org_stripe_keys")
      .select("stripe_secret_key")
      .eq("org_id", bl.org_id)
      .single();

    if (!keyRow?.stripe_secret_key) {
      return new Response(JSON.stringify({ error: "Credit card payments are not configured for this organization." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get org currency
    const { data: orgRow } = await supabase
      .from("organizations")
      .select("currency")
      .eq("id", bl.org_id)
      .single();
    const orgCurrency = ((orgRow as any)?.currency || "CAD").toLowerCase();

    // Trip + client info
    const { data: trip } = await supabase
      .from("trips")
      .select("id, name, client_id")
      .eq("id", bl.trip_id)
      .single();

    let clientEmail: string | undefined;
    if (trip?.client_id) {
      const { data: client } = await supabase
        .from("clients")
        .select("email")
        .eq("id", trip.client_id)
        .single();
      clientEmail = (client as any)?.email || undefined;
    }

    const stripe = new Stripe(keyRow.stripe_secret_key, { apiVersion: "2025-08-27.basil" });

    const origin = req.headers.get("origin") || SITE_URL;
    const amountCents = Math.round(depositAmt * 100);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: clientEmail,
      line_items: [
        {
          price_data: {
            currency: orgCurrency,
            product_data: {
              name: `Deposit — ${trip?.name || "Booking"}`,
              description: `${depositPercent}% deposit of $${total.toFixed(2)} total`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/book/${bl.token}?deposit_paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/book/${bl.token}?deposit_canceled=1`,
      metadata: {
        booking_link_id: bl.id,
        trip_id: bl.trip_id,
        org_id: bl.org_id,
        kind: "booking_deposit",
      },
    });

    // Create pending payment record
    if (trip?.client_id) {
      await supabase.from("payments").insert({
        client_id: trip.client_id,
        trip_id: bl.trip_id,
        amount: depositAmt,
        currency: orgCurrency,
        status: "pending",
        package_type: `Booking Deposit (${depositPercent}%)`,
        stripe_session_id: session.id,
      });
    }

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("[booking-checkout]", err);
    return new Response(JSON.stringify({ error: err?.message || "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
