import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Restricted to the EventQuo CRM org (swequity10@gmail.com)
const ALLOWED_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[LIST-STRIPE-SUBSCRIBERS] ${step}${d}`);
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
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims?.sub) {
      log("Unauthorized — invalid/expired token", { message: claimsErr?.message });
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const userId = claimsData.claims.sub as string;

    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userId);

    const isAllowed = (roles ?? []).some(
      (r: any) =>
        r.role === "super_admin" ||
        (r.org_id === ALLOWED_ORG_ID && r.role === "admin")
    );

    if (!isAllowed) {
      log("Forbidden — not an admin of allowed org", { userId });
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const url = new URL(req.url);
    const limitParam = parseInt(url.searchParams.get("limit") || "100", 10);
    const limit = Math.min(Math.max(limitParam, 1), 100);
    const startingAfter = url.searchParams.get("starting_after") || undefined;

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    log("Fetching invoices", { limit, startingAfter });
    const invoices = await stripe.invoices.list({
      limit,
      starting_after: startingAfter,
      expand: ["data.customer", "data.subscription", "data.payments"],
    });

    // Build subscription status map for invoices that reference a subscription
    const subIds = Array.from(
      new Set(
        invoices.data
          .map((i: any) => (typeof i.subscription === "string" ? i.subscription : i.subscription?.id))
          .filter(Boolean) as string[]
      )
    );
    const subStatusMap: Record<string, { status: string; cancel_at_period_end: boolean }> = {};
    await Promise.all(
      subIds.map(async (id) => {
        try {
          const s = await stripe.subscriptions.retrieve(id);
          subStatusMap[id] = { status: s.status, cancel_at_period_end: s.cancel_at_period_end };
        } catch {
          // ignore
        }
      })
    );

    // Resolve the PaymentIntent / Charge behind each invoice (legacy + Basil shapes)
    const invoicePayment = (inv: any): { pi: string | null; charge: string | null } => {
      let pi: string | null =
        typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id ?? null;
      let charge: string | null =
        typeof inv.charge === "string" ? inv.charge : inv.charge?.id ?? null;
      if (!pi && !charge) {
        for (const p of inv.payments?.data ?? []) {
          const pay = p.payment ?? {};
          if (pay.payment_intent) {
            pi = typeof pay.payment_intent === "string" ? pay.payment_intent : pay.payment_intent.id;
            break;
          }
          if (pay.charge) {
            charge = typeof pay.charge === "string" ? pay.charge : pay.charge.id;
            break;
          }
        }
      }
      return { pi, charge };
    };

    // Pull recent refunds and index them so each invoice can show what was refunded
    const refundList = await stripe.refunds.list({ limit: 100 });
    const refundsByInvoice: Record<string, number> = {};
    const refundsByPi: Record<string, number> = {};
    const refundsByCharge: Record<string, number> = {};
    const recentRefunds = refundList.data.map((r: any) => {
      const amount = r.amount ?? 0;
      const invId = r.metadata?.invoice_id;
      if (invId) refundsByInvoice[invId] = (refundsByInvoice[invId] ?? 0) + amount;
      const pi = typeof r.payment_intent === "string" ? r.payment_intent : r.payment_intent?.id;
      if (pi) refundsByPi[pi] = (refundsByPi[pi] ?? 0) + amount;
      const ch = typeof r.charge === "string" ? r.charge : r.charge?.id;
      if (ch) refundsByCharge[ch] = (refundsByCharge[ch] ?? 0) + amount;
      return {
        id: r.id,
        amount,
        currency: r.currency,
        status: r.status,
        reason: r.reason,
        created: r.created,
        invoice_id: invId ?? null,
        payment_intent_id: pi ?? null,
      };
    });

    const rows = invoices.data.map((inv: any) => {
      const subId =
        typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id ?? null;
      const { pi, charge } = invoicePayment(inv);
      const refunded =
        (refundsByInvoice[inv.id] ?? 0) ||
        (pi ? refundsByPi[pi] ?? 0 : 0) ||
        (charge ? refundsByCharge[charge] ?? 0 : 0) ||
        (inv.post_payment_credit_notes_amount ?? 0);
      return {
        id: inv.id,
        number: inv.number,
        status: inv.status,
        amount_due: inv.amount_due,
        amount_paid: inv.amount_paid,
        amount_remaining: inv.amount_remaining,
        amount_refunded: refunded,
        payment_intent_id: pi,
        total: inv.total,
        currency: inv.currency,
        created: inv.created,
        due_date: inv.due_date,
        period_start: inv.period_start,
        period_end: inv.period_end,
        hosted_invoice_url: inv.hosted_invoice_url,
        invoice_pdf: inv.invoice_pdf,
        customer_id: typeof inv.customer === "string" ? inv.customer : inv.customer?.id,
        customer_email:
          typeof inv.customer === "object" && inv.customer ? inv.customer.email : inv.customer_email,
        customer_name:
          typeof inv.customer === "object" && inv.customer ? inv.customer.name : null,
        subscription_id: subId,
        subscription_status: subId ? subStatusMap[subId]?.status ?? null : null,
        cancel_at_period_end: subId ? subStatusMap[subId]?.cancel_at_period_end ?? false : false,
        description: inv.description,
      };
    });

    return new Response(
      JSON.stringify({
        invoices: rows,
        refunds: recentRefunds,
        has_more: invoices.has_more,
        next_starting_after: rows.length > 0 ? rows[rows.length - 1].id : null,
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
