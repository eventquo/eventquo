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
      expand: ["data.customer", "data.subscription"],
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

    const rows = invoices.data.map((inv: any) => {
      const subId =
        typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id ?? null;
      return {
        id: inv.id,
        number: inv.number,
        status: inv.status,
        amount_due: inv.amount_due,
        amount_paid: inv.amount_paid,
        amount_remaining: inv.amount_remaining,
        amount_refunded: inv.post_payment_credit_notes_amount ?? 0,
        payment_intent_id:
          typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id ?? null,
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
