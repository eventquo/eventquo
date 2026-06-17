import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Extract best-guess client IP + user-agent from request headers */
function getClientMeta(req: Request) {
  const h = req.headers;
  const ip =
    h.get("cf-connecting-ip") ||
    h.get("x-real-ip") ||
    (h.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "";
  const ua = h.get("user-agent") || "";
  return { ip, ua };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { token, action, booking_id, payment_method, etransfer_date } = body;
    const meta = getClientMeta(req);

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

    // Action: sign_agreement (sequential signer support + drawn signature + audit trail)
    if (action === "sign_agreement" && booking_id) {
      const {
        trip_id,
        org_id,
        agreement_title,
        agreement_body,
        signer_id,
        signer_name,
        signature_data,
        signature_method,
        consent_text,
      } = body;

      if (!trip_id || !agreement_body || !signature_data) {
        return new Response(JSON.stringify({ error: "Missing agreement data" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Load booking link to get signers list & ordering — also enforce token match
      const { data: bl } = await supabase
        .from("booking_links")
        .select("id, signers, agreement_id, token")
        .eq("id", booking_id)
        .single();

      if (!bl || !token || (bl as any).token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const signers: any[] = Array.isArray((bl as any)?.signers) ? [...(bl as any).signers] : [];
      const signedAt = new Date().toISOString();

      // Update this signer's status
      let activeSignerIdx = signers.findIndex((s) => s.id === signer_id);
      if (activeSignerIdx >= 0) {
        signers[activeSignerIdx] = {
          ...signers[activeSignerIdx],
          status: "signed",
          signed_at: signedAt,
          signature_data,
          signature_method: signature_method || "drawn",
          ip: meta.ip,
          user_agent: meta.ua,
        };
      }

      const allSigned = signers.length === 0 || signers.every((s) => s.status === "signed");

      // Build / update the single agreement row
      const auditEntry = {
        event: "signer_signed",
        signer_id,
        signer_name,
        signed_at: signedAt,
        ip: meta.ip,
        user_agent: meta.ua,
        method: signature_method || "drawn",
        consent: consent_text || "",
      };

      let agreementId = (bl as any)?.agreement_id || null;

      if (agreementId) {
        // Append to audit trail
        const { data: existing } = await supabase
          .from("agreements")
          .select("audit_trail")
          .eq("id", agreementId)
          .single();
        const currentAudit = Array.isArray((existing as any)?.audit_trail) ? (existing as any).audit_trail : [];
        await supabase
          .from("agreements")
          .update({
            audit_trail: [...currentAudit, auditEntry],
            status: allSigned ? "signed" : "partially_signed",
            signed_at: allSigned ? signedAt : null,
            signed_by_name: allSigned ? signers.map((s) => s.name).join(", ") : null,
            signature_data: allSigned ? signers.map((s) => `${s.name}|${s.signature_data}`).join("\n") : signature_data,
            signature_method: signature_method || "drawn",
            signer_ip: meta.ip,
          })
          .eq("id", agreementId);
      } else {
        const { data: inserted, error: insertErr } = await supabase
          .from("agreements")
          .insert({
            trip_id,
            title: agreement_title || "Booking Agreement",
            body: agreement_body,
            status: allSigned ? "signed" : "partially_signed",
            signed_by_name: signer_name || "",
            signed_at: allSigned ? signedAt : null,
            signature_method: signature_method || "drawn",
            signature_data,
            signer_ip: meta.ip,
            audit_trail: [auditEntry],
            org_id: org_id || null,
          })
          .select("id")
          .single();

        if (insertErr) {
          console.error("[lookup-booking] sign_agreement insert error:", insertErr);
          return new Response(JSON.stringify({ error: "Failed to save agreement" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        agreementId = (inserted as any)?.id;
      }

      // Persist updated signers + agreement_id back to booking link
      await supabase
        .from("booking_links")
        .update({
          signers,
          agreement_id: agreementId,
          signing_state: allSigned ? "all_client_signed" : "in_progress",
        })
        .eq("id", booking_id);

      // Notify next signer if there is one
      try {
        const sortedSigners = [...signers].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        const justSignedIdx = sortedSigners.findIndex((s) => s.id === signer_id);
        const nextSigner = sortedSigners[justSignedIdx + 1];
        if (nextSigner && nextSigner.status !== "signed" && nextSigner.email) {
          const link = `${SITE_URL}/book/${(bl as any)?.token}?signer=${nextSigner.signer_token}`;
          await sendSystemEmail({
            org_id: org_id || null,
            email_key: "agreement_your_turn",
            to: nextSigner.email,
            tokens: {
              signer_first_name: (nextSigner.name || "").split(" ")[0] || "there",
              previous_signer_name: signer_name || "the previous signer",
              event_name: "",
              sign_link: link,
            },
            supabase,
          });
        } else if (allSigned) {
          // Notify planner: all client signers done, awaiting planner counter-signature
          const { data: tripData } = await supabase
            .from("trips")
            .select("name, org_id, organizations(owner_id)")
            .eq("id", trip_id)
            .single();
          const ownerId = (tripData as any)?.organizations?.owner_id;
          if (ownerId) {
            const { data: ownerProfile } = await supabase
              .from("profiles")
              .select("email, first_name")
              .eq("id", ownerId)
              .single();
            if ((ownerProfile as any)?.email) {
              await sendSystemEmail({
                org_id: org_id || null,
                email_key: "agreement_awaiting_approval",
                to: (ownerProfile as any).email,
                tokens: {
                  planner_first_name: (ownerProfile as any).first_name || "there",
                  event_name: (tripData as any)?.name || "",
                  client_name: signer_name || "",
                  review_link: `${SITE_URL}/admin/agreements`,
                },
                supabase,
              });
            }
          }
        }
      } catch (emailErr) {
        console.error("[lookup-booking] sequential signer email failed:", emailErr);
      }

      return new Response(JSON.stringify({ ok: true, allSigned }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "submit_form" && booking_id) {
      const { form_id, form_data, client_id, trip_id } = body;

      if (!form_id) {
        return new Response(JSON.stringify({ error: "Missing form data" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Verify token matches this booking link
      const { data: blCheck } = await supabase
        .from("booking_links").select("token").eq("id", booking_id).maybeSingle();
      if (!blCheck || !token || blCheck.token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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

      if (trip_id) {
        await supabase.from("trip_forms").insert({ trip_id, form_id });
      }

      return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Action: complete
    if (action === "complete" && booking_id) {
      const { data: bl } = await supabase
        .from("booking_links")
        .select("trip_id, invoice_items, tax_rate, org_id, payment_term_id, token")
        .eq("id", booking_id)
        .eq("status", "active")
        .single();

      if (!bl) {
        return new Response(JSON.stringify({ error: "Booking link not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (!token || (bl as any).token !== token) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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

      // Compute total + create payment record
      let total = 0;
      let clientFirstName = "";
      let clientFullName = "";
      let tripName = "";
      let plannerEmail = "";
      let plannerFirstName = "";

      if (bl.invoice_items && Array.isArray(bl.invoice_items) && bl.invoice_items.length > 0) {
        const subtotal = bl.invoice_items.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0);
        const taxRate = bl.tax_rate || 0;
        const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
        total = Math.round((subtotal + taxAmount) * 100) / 100;

        const { data: trip } = await supabase
          .from("trips")
          .select("name, client_id, organizations(owner_id)")
          .eq("id", bl.trip_id)
          .single();

        tripName = (trip as any)?.name || "";

        if ((trip as any)?.client_id) {
          const description = bl.invoice_items.map((item: any) => item.label).join(", ");
          const { data: orgRow } = await supabase
            .from("organizations").select("currency").eq("id", bl.org_id).single();
          const orgCurrency = ((orgRow as any)?.currency || "CAD").toLowerCase();
          await supabase.from("payments").insert({
            client_id: (trip as any).client_id,
            trip_id: bl.trip_id,
            amount: total,
            currency: orgCurrency,
            status: "pending",
            package_type: `Booking Invoice: ${description}`,
          });

          const { data: clientRow } = await supabase
            .from("clients")
            .select("first_name, last_name")
            .eq("id", (trip as any).client_id)
            .single();
          clientFirstName = (clientRow as any)?.first_name || "";
          clientFullName = `${(clientRow as any)?.first_name || ""} ${(clientRow as any)?.last_name || ""}`.trim();
        }

        const ownerId = (trip as any)?.organizations?.owner_id;
        if (ownerId) {
          const { data: ownerProfile } = await supabase
            .from("profiles")
            .select("email, first_name")
            .eq("id", ownerId)
            .single();
          plannerEmail = (ownerProfile as any)?.email || "";
          plannerFirstName = (ownerProfile as any)?.first_name || "there";
        }
      }

      // eTransfer anticipation email to planner
      if (payment_method === "etransfer" && etransfer_date && plannerEmail) {
        try {
          await sendSystemEmail({
            org_id: bl.org_id,
            email_key: "etransfer_anticipated",
            to: plannerEmail,
            tokens: {
              planner_first_name: plannerFirstName,
              client_name: clientFullName,
              event_name: tripName,
              amount: total ? `$${total.toFixed(2)}` : "",
              etransfer_date,
              event_link: `${SITE_URL}/admin/events/${bl.trip_id}`,
            },
            supabase,
          });
        } catch (emailErr) {
          console.error("[lookup-booking] etransfer email failed:", emailErr);
        }
      }

      // Push + alert
      if (bl.org_id) {
        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            type: "booking_completed",
            org_id: bl.org_id,
            contact_name: clientFullName,
          }),
        }).catch(() => {});

        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-alert-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            action_key: "booking_link_completed",
            org_id: bl.org_id,
            title: `Booking Completed — ${clientFullName || "Client"}`,
            body: `${clientFullName || "A client"} has completed their booking.`,
            url: "/admin/events",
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
