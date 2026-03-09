import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[BILL-OVERAGES] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Get previous month
    const now = new Date();
    const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const billingMonth = prevMonth.toISOString().slice(0, 7);

    logStep("Billing overages for month", { billingMonth });

    // Get all unbilled overage records for previous month
    const { data: overages, error: overageError } = await supabase
      .from("overage_tracking")
      .select("*, organizations!inner(owner_id, stripe_customer_id)")
      .eq("billing_month", billingMonth)
      .is("billed_at", null);

    if (overageError) throw overageError;
    logStep("Found unbilled overages", { count: overages?.length });

    for (const overage of overages || []) {
      const overCount = overage.high_water_mark - overage.plan_limit;
      if (overCount <= 0) continue;

      const amountCents = overCount * overage.rate_cents;
      const org = (overage as any).organizations;

      if (!org?.stripe_customer_id) {
        logStep("Skipping org without Stripe customer", { orgId: overage.org_id });
        continue;
      }

      try {
        // Create an invoice item on the customer
        await stripe.invoiceItems.create({
          customer: org.stripe_customer_id,
          amount: amountCents,
          currency: "usd",
          description: `Overage: ${overCount} extra ${overage.resource_type}(s) for ${billingMonth}`,
        });

        // Mark as billed
        await supabase
          .from("overage_tracking")
          .update({ billed_at: new Date().toISOString() })
          .eq("id", overage.id);

        logStep("Billed overage", {
          orgId: overage.org_id,
          type: overage.resource_type,
          count: overCount,
          amount: amountCents,
        });
      } catch (e) {
        logStep("Error billing overage", {
          orgId: overage.org_id,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return new Response(JSON.stringify({ success: true, billingMonth }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
