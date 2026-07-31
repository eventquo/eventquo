import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { token, action, link_id, signed_by_name, signature_data, payment_method, etransfer_date } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Action: sign_agreement
    if (action === "sign_agreement" && link_id) {
      const { data: link } = await supabase
        .from("rental_booking_links")
        .select("*, order:rental_orders(trip_id, org_id)")
        .eq("id", link_id)
        .eq("status", "active")
        .single();

      if (!link) {
        return new Response(JSON.stringify({ error: "Link not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Require the caller to prove they hold the link's secret token
      if (!token || link.token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!link.agreement_template_id) {
        return new Response(JSON.stringify({ error: "No agreement on this link" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Get agreement template body
      const { data: tmpl } = await supabase
        .from("agreement_templates")
        .select("name, body")
        .eq("id", link.agreement_template_id)
        .single();

      // Create signed agreement record linked to the order's trip (if any)
      const tripId = (link.order as any)?.trip_id;
      const orgId = (link.order as any)?.org_id;

      if (tripId) {
        await supabase.from("agreements").insert({
          trip_id: tripId,
          title: tmpl?.name || "Rental Agreement",
          body: tmpl?.body || "",
          status: "signed",
          signed_by_name: signed_by_name || "",
          signed_at: new Date().toISOString(),
          signature_method: "typed",
          signature_data: signature_data || signed_by_name || "",
          org_id: orgId || null,
        });
      }

      await supabase
        .from("rental_booking_links")
        .update({
          signed_at: new Date().toISOString(),
          signed_by_name: signed_by_name || "",
          signature_data: signature_data || "",
        })
        .eq("id", link_id);

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: complete (payment selection)
    if (action === "complete" && link_id) {
      const { data: link } = await supabase
        .from("rental_booking_links")
        .select("*, order:rental_orders(id, client_id, trip_id, total, order_number, org_id)")
        .eq("id", link_id)
        .eq("status", "active")
        .single();

      if (!link) {
        return new Response(JSON.stringify({ error: "Link not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Require the caller to prove they hold the link's secret token
      if (!token || link.token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const order = link.order as any;

      // Update link
      await supabase
        .from("rental_booking_links")
        .update({
          completed_at: new Date().toISOString(),
          status: "completed",
          client_payment_method: payment_method || null,
          etransfer_date: etransfer_date || null,
          paid_at: payment_method === "stripe" ? null : new Date().toISOString(),
        })
        .eq("id", link_id);

      // Create payment record
      if (order?.client_id && order?.total > 0) {
        const { data: orgRow } = await supabase
          .from("organizations").select("currency").eq("id", order.org_id).single();
        const orgCurrency = ((orgRow as any)?.currency || "CAD").toLowerCase();
        await supabase.from("payments").insert({
          client_id: order.client_id,
          trip_id: order.trip_id || null,
          amount: Math.round(Number(order.total) * 100) / 100,
          currency: orgCurrency,
          status: payment_method === "stripe" ? "pending" : "pending",
          package_type: `Rental Order: ${order.order_number}`,
        });
      }

      // Update order status to confirmed
      await supabase
        .from("rental_orders")
        .update({ status: "confirmed" })
        .eq("id", order.id);

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Action: create_stripe_session
    if (action === "create_stripe_session" && link_id) {
      const { data: link } = await supabase
        .from("rental_booking_links")
        .select("*, order:rental_orders(id, total, order_number, org_id)")
        .eq("id", link_id)
        .eq("status", "active")
        .single();

      if (!link) {
        return new Response(JSON.stringify({ error: "Link not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Require the caller to prove they hold the link's secret token
      if (!token || link.token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const order = link.order as any;

      // Get org stripe key
      const { data: keyRow } = await supabase
        .from("org_stripe_keys")
        .select("stripe_key_enc")
        .eq("org_id", order.org_id)
        .single();

      if (!keyRow) {
        return new Response(JSON.stringify({ error: "Stripe not configured" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { default: Stripe } = await import("https://esm.sh/stripe@18.5.0");
      const stripe = new Stripe(keyRow.stripe_key_enc, { apiVersion: "2025-08-27.basil" });

      const { data: orgRow2 } = await supabase
        .from("organizations").select("currency").eq("id", order.org_id).single();
      const orgCurrency = ((orgRow2 as any)?.currency || "CAD").toLowerCase();

      const origin = req.headers.get("origin") || Deno.env.get("APP_URL") || "https://app.eventquo.com";

      const session = await stripe.checkout.sessions.create({
        line_items: [{
          price_data: {
            currency: orgCurrency,
            product_data: { name: `Rental Order ${order.order_number}` },
            unit_amount: Math.round(Number(order.total) * 100),
          },
          quantity: 1,
        }],
        mode: "payment",
        success_url: `${origin}/rental-order/${link.token}?paid=true`,
        cancel_url: `${origin}/rental-order/${link.token}`,
      });

      return new Response(JSON.stringify({ url: session.url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default: lookup by token
    if (!token || typeof token !== "string" || token.length < 10) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: link, error: linkErr } = await supabase
      .from("rental_booking_links")
      .select("*")
      .eq("token", token)
      .single();

    if (linkErr || !link) {
      return new Response(JSON.stringify({ error: "This link is invalid or has expired." }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: Record<string, any> = { link };

    // Get order with items
    const { data: order } = await supabase
      .from("rental_orders")
      .select("*, client:clients(first_name, last_name, email)")
      .eq("id", link.order_id)
      .single();
    results.order = order || null;

    // Get line items
    const { data: items } = await supabase
      .from("rental_order_items")
      .select("*, inventory_item:rental_inventory(name)")
      .eq("order_id", link.order_id);
    results.lineItems = items || [];

    // Get org info
    if (order?.org_id) {
      const { data: org } = await supabase
        .from("organizations")
        .select("name, logo_url, brand_color")
        .eq("id", order.org_id)
        .single();
      results.org = org || null;

      const { data: stripeKey } = await supabase
        .from("org_stripe_keys")
        .select("id")
        .eq("org_id", order.org_id)
        .limit(1);
      results.hasStripe = (stripeKey && stripeKey.length > 0);
    }

    // Get agreement template if set
    if (link.agreement_template_id) {
      const { data: tmpl } = await supabase
        .from("agreement_templates")
        .select("id, name, body")
        .eq("id", link.agreement_template_id)
        .single();
      results.agreementTemplate = tmpl || null;
    }

    // Mark viewed
    if (!link.viewed_at && link.status === "active") {
      await supabase
        .from("rental_booking_links")
        .update({ viewed_at: new Date().toISOString() })
        .eq("id", link.id);
    }

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[lookup-rental-order]", err);
    return new Response(JSON.stringify({ error: "An internal error occurred." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
