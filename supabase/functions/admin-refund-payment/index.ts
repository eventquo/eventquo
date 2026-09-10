import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ALLOWED_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[ADMIN-REFUND] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id);

    const isAllowed = (roles ?? []).some(
      (r: any) =>
        r.role === "super_admin" ||
        (r.org_id === ALLOWED_ORG_ID && r.role === "admin")
    );
    if (!isAllowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const body = await req.json().catch(() => ({}));
    const invoiceId: string | undefined = body.invoice_id;
    const paymentIntentId: string | undefined = body.payment_intent_id;
    const chargeId: string | undefined = body.charge_id;
    const amountCents: number | undefined =
      typeof body.amount_cents === "number" && body.amount_cents > 0
        ? Math.round(body.amount_cents)
        : undefined;
    const reason: string | undefined =
      body.reason === "duplicate" || body.reason === "fraudulent" || body.reason === "requested_by_customer"
        ? body.reason
        : "requested_by_customer";

    if (!invoiceId && !paymentIntentId && !chargeId) {
      throw new Error("invoice_id, payment_intent_id or charge_id is required");
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    let targetPaymentIntent = paymentIntentId;
    let targetCharge = chargeId;

    if (!targetPaymentIntent && !targetCharge && invoiceId) {
      const inv: any = await stripe.invoices.retrieve(invoiceId, {
        expand: ["payments", "payments.data.payment.payment_intent", "charge"],
      });
      if (inv.status !== "paid" || (inv.amount_paid ?? 0) <= 0) {
        throw new Error("This invoice has no captured payment to refund");
      }

      // Older API shape
      targetPaymentIntent =
        typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id;
      if (!targetPaymentIntent) {
        targetCharge = typeof inv.charge === "string" ? inv.charge : inv.charge?.id;
      }

      // Newer (Basil) API shape: invoice.payments[].payment.payment_intent
      if (!targetPaymentIntent && !targetCharge) {
        const payments: any[] = inv.payments?.data ?? [];
        for (const p of payments) {
          const pay = p.payment ?? {};
          const pi = pay.payment_intent;
          const ch = pay.charge;
          if (pi) {
            targetPaymentIntent = typeof pi === "string" ? pi : pi.id;
            break;
          }
          if (ch) {
            targetCharge = typeof ch === "string" ? ch : ch.id;
            break;
          }
        }
      }

      // Last resort: find a succeeded PaymentIntent for this customer/amount
      if (!targetPaymentIntent && !targetCharge && inv.customer) {
        const custId = typeof inv.customer === "string" ? inv.customer : inv.customer.id;
        const pis = await stripe.paymentIntents.list({ customer: custId, limit: 20 });
        const match = pis.data.find(
          (pi: any) => pi.status === "succeeded" && pi.amount_received === inv.amount_paid
        );
        if (match) targetPaymentIntent = match.id;
      }

      if (!targetPaymentIntent && !targetCharge) {
        throw new Error("Could not find a payment on this invoice");
      }
      log("Resolved payment", { targetPaymentIntent, targetCharge });
    }


    const refund = await stripe.refunds.create({
      ...(targetPaymentIntent ? { payment_intent: targetPaymentIntent } : { charge: targetCharge! }),
      ...(amountCents ? { amount: amountCents } : {}),
      reason,
      metadata: {
        refunded_by: user.email ?? user.id,
        ...(invoiceId ? { invoice_id: invoiceId } : {}),
      },
    });

    log("Refund created", { id: refund.id, amount: refund.amount, status: refund.status });

    return new Response(
      JSON.stringify({
        success: true,
        refund: {
          id: refund.id,
          amount: refund.amount,
          currency: refund.currency,
          status: refund.status,
        },
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (e: any) {
    log("ERROR", { message: e.message });
    return new Response(JSON.stringify({ error: e.message ?? "Unknown error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
