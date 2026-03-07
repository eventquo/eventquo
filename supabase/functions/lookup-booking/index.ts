import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { token, action, booking_id } = await req.json();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Action: mark_viewed / mark_started / complete
    if (action === "mark_viewed" && booking_id) {
      await supabase
        .from("booking_links")
        .update({ viewed_at: new Date().toISOString() })
        .eq("id", booking_id)
        .eq("status", "active");
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "mark_started" && booking_id) {
      await supabase
        .from("booking_links")
        .update({ started_at: new Date().toISOString() })
        .eq("id", booking_id)
        .eq("status", "active");
      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "complete" && booking_id) {
      const { data: bl } = await supabase
        .from("booking_links")
        .select("trip_id")
        .eq("id", booking_id)
        .eq("status", "active")
        .single();

      if (!bl) {
        return new Response(JSON.stringify({ error: "Booking link not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      await supabase
        .from("booking_links")
        .update({ completed_at: new Date().toISOString(), status: "completed" })
        .eq("id", booking_id);

      await supabase
        .from("trips")
        .update({ status: "booked" })
        .eq("id", bl.trip_id);

      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Default action: lookup by token
    if (!token || typeof token !== "string" || token.length < 10) {
      return new Response(JSON.stringify({ error: "Invalid token" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: bl, error: blErr } = await supabase
      .from("booking_links")
      .select("*")
      .eq("token", token)
      .eq("status", "active")
      .single();

    if (blErr || !bl) {
      return new Response(JSON.stringify({ error: "This booking link is invalid or has expired." }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Fetch related data
    const results: Record<string, any> = { bookingLink: bl };

    const { data: trip } = await supabase
      .from("trips")
      .select("id, name, start_date, end_date, destination, cover_photo_url, org_id, client_id")
      .eq("id", bl.trip_id)
      .single();

    results.trip = trip || null;

    if (trip?.org_id) {
      const { data: org } = await supabase
        .from("organizations")
        .select("name, logo_url, brand_color")
        .eq("id", trip.org_id)
        .single();
      results.org = org || null;
    }

    if (bl.payment_term_id) {
      const { data } = await supabase
        .from("payment_terms")
        .select("id, label, deposit_percent, balance_due_days")
        .eq("id", bl.payment_term_id)
        .single();
      results.paymentTerm = data || null;
    }

    if (bl.agreement_template_id) {
      const { data } = await supabase
        .from("agreement_templates")
        .select("id, name, body")
        .eq("id", bl.agreement_template_id)
        .single();
      results.agreementTemplate = data || null;
    }

    if (bl.form_id) {
      const { data } = await supabase
        .from("forms")
        .select("id, name, description, fields, submit_button_text")
        .eq("id", bl.form_id)
        .single();
      results.formTemplate = data || null;
    }

    // Mark viewed
    if (!bl.viewed_at) {
      await supabase
        .from("booking_links")
        .update({ viewed_at: new Date().toISOString() })
        .eq("id", bl.id);
    }

    // Mark started
    if (!bl.started_at) {
      await supabase
        .from("booking_links")
        .update({ started_at: new Date().toISOString() })
        .eq("id", bl.id);
    }

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[lookup-booking]", err);
    return new Response(JSON.stringify({ error: "An internal error occurred." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
