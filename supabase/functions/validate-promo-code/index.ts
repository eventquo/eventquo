// Public endpoint: checks a Stripe promotion code typed on the signup form.
// Returns only what the UI needs to show "CODE applied — 22% off".
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const raw = typeof body?.code === "string" ? body.code.trim() : "";
    if (!raw || raw.length > 60 || !/^[A-Za-z0-9._-]+$/.test(raw)) {
      return json({ valid: false, reason: "invalid" });
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const list = await stripe.promotionCodes.list({
      code: raw.toUpperCase(),
      active: true,
      limit: 1,
    });
    const promo = list.data[0];
    if (!promo || !promo.coupon?.valid) {
      return json({ valid: false, reason: "not_found" });
    }

    return json({
      valid: true,
      code: promo.code,
      promotion_code_id: promo.id,
      coupon_id: promo.coupon.id,
      percent_off: promo.coupon.percent_off ?? null,
      amount_off: promo.coupon.amount_off ?? null,
      currency: promo.coupon.currency ?? null,
      duration: promo.coupon.duration,
      duration_in_months: promo.coupon.duration_in_months ?? null,
      expires_at: promo.expires_at
        ? new Date(promo.expires_at * 1000).toISOString()
        : null,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[VALIDATE-PROMO-CODE]", msg);
    return json({ valid: false, reason: "error" }, 500);
  }
});
