import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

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
    const { token, action, booking_id, payment_method, etransfer_date } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Action: mark_viewed / mark_started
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

    // Action: sign_agreement
    if (action === "sign_agreement" && booking_id) {
      const { trip_id, org_id, agreement_title, agreement_body, signed_by_name, signature_data } = body;

      if (!trip_id || !agreement_body) {
        return new Response(JSON.stringify({ error: "Missing agreement data" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { error: insertErr } = await supabase.from("agreements").insert({
        trip_id,
        title: agreement_title || "Booking Agreement",
        body: agreement_body,
        status: "signed",
        signed_by_name: signed_by_name || "",
        signed_at: new Date().toISOString(),
        signature_method: "typed",
        signature_data: signature_data || signed_by_name || "",
        org_id: org_id || null,
      });

      if (insertErr) {
        console.error("[lookup-booking] sign_agreement error:", insertErr);
        return new Response(JSON.stringify({ error: "Failed to save agreement" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Send agreement_signed confirmation email to client
      try {
        const { data: tripWithClient } = await supabase
          .from("trips")
          .select("name, clients(first_name, email)")
          .eq("id", trip_id)
          .single();

        const c = (tripWithClient as any)?.clients;
        if (c?.email) {
          await sendSystemEmail({
            org_id: org_id || null,
            email_key: "agreement_signed",
            to: c.email,
            tokens: {
              client_first_name: c.first_name,
              trip_name: (tripWithClient as any)?.name || "",
              action_link: `${SITE_URL}/my-trips`,
            },
            supabase,
          });
        }
      } catch (emailErr) {
        console.error("[lookup-booking] agreement_signed email failed:", emailErr);
      }

      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (action === "submit_form" && booking_id) {
      const { form_id, form_data, client_id, trip_id } = body;

      if (!form_id) {
        return new Response(JSON.stringify({ error: "Missing form data" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { error: formErr } = await supabase.from("form_submissions").insert({
        form_id,
        data: form_data || {},
        client_id: client_id || null,
      });

      if (formErr) {
        console.error("[lookup-booking] submit_form error:", formErr);
        return new Response(JSON.stringify({ error: "Failed to submit form" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Link form to trip
      if (trip_id) {
        await supabase.from("trip_forms").insert({ trip_id, form_id });
      }

      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Action: complete
    if (action === "complete" && booking_id) {
      const { data: bl } = await supabase
        .from("booking_links")
        .select("trip_id, invoice_items, tax_rate, org_id, payment_term_id")
        .eq("id", booking_id)
        .eq("status", "active")
        .single();

      if (!bl) {
        return new Response(JSON.stringify({ error: "Booking link not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const updatePayload: Record<string, any> = {
        completed_at: new Date().toISOString(),
        status: "completed",
      };
      if (payment_method) updatePayload.payment_method = payment_method;
      if (etransfer_date) updatePayload.etransfer_date = etransfer_date;

      await supabase
        .from("booking_links")
        .update(updatePayload)
        .eq("id", booking_id);

      await supabase
        .from("trips")
        .update({ status: "booked" })
        .eq("id", bl.trip_id);

      // Create payment record
      if (bl.invoice_items && Array.isArray(bl.invoice_items) && bl.invoice_items.length > 0) {
        const { data: trip } = await supabase
          .from("trips")
          .select("client_id")
          .eq("id", bl.trip_id)
          .single();

        if (trip?.client_id) {
          const subtotal = bl.invoice_items.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0);
          const taxRate = bl.tax_rate || 0;
          const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
          const total = subtotal + taxAmount;

          const description = bl.invoice_items.map((item: any) => item.label).join(", ");
          const packageType = `Booking Invoice: ${description}`;

          await supabase.from("payments").insert({
            client_id: trip.client_id,
            trip_id: bl.trip_id,
            amount: Math.round(total * 100) / 100,
            currency: "cad",
            status: "pending",
            package_type: packageType,
          });
        }
      }

      // Send push notification
      if (bl.org_id) {
        const { data: tripForName } = await supabase
          .from("trips")
          .select("client_id, clients(first_name, last_name)")
          .eq("id", bl.trip_id)
          .single();

        const clientName = (tripForName as any)?.clients
          ? `${(tripForName as any).clients.first_name} ${(tripForName as any).clients.last_name || ""}`.trim()
          : "";

        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            type: "booking_completed",
            org_id: bl.org_id,
            contact_name: clientName,
          }),
        }).catch(() => {});

        // Alert email
        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-alert-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            action_key: "booking_link_completed",
            org_id: bl.org_id,
            title: `Booking Completed — ${clientName || "Client"}`,
            body: `${clientName || "A client"} has completed their booking.`,
            url: "/admin/trips",
          }),
        }).catch(() => {});
      }

      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Default: lookup by token
    if (!token || typeof token !== "string" || token.length < 10) {
      return new Response(JSON.stringify({ error: "Invalid token" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: bl, error: blErr } = await supabase
      .from("booking_links")
      .select("*, manual_input_values")
      .eq("token", token)
      .eq("status", "active")
      .single();

    if (blErr || !bl) {
      return new Response(JSON.stringify({ error: "This booking link is invalid or has expired." }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const results: Record<string, any> = { bookingLink: bl };

    const { data: trip } = await supabase
      .from("trips")
      .select("id, name, start_date, end_date, destination, cover_photo_url, org_id, client_id")
      .eq("id", bl.trip_id)
      .single();

    results.trip = trip || null;

    if (trip?.client_id) {
      const { data: client } = await supabase
        .from("clients")
        .select("first_name, last_name, email, phone")
        .eq("id", trip.client_id)
        .single();
      results.client = client || null;
    }

    if (trip?.org_id) {
      const { data: org } = await supabase
        .from("organizations")
        .select("name, logo_url, brand_color")
        .eq("id", trip.org_id)
        .single();
      results.org = org || null;

      const { data: stripeKey } = await supabase
        .from("org_stripe_keys")
        .select("id")
        .eq("org_id", trip.org_id)
        .limit(1);
      results.hasStripe = (stripeKey && stripeKey.length > 0);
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

    if (!bl.viewed_at) {
      await supabase
        .from("booking_links")
        .update({ viewed_at: new Date().toISOString() })
        .eq("id", bl.id);
    }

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
