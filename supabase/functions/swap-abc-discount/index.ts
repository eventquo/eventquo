// Runs daily. Finds active subscriptions from the ABC webinar campaign whose
// 65%-off intro coupon (ABC_WEBINAR_65_4MO) has ended, and applies the
// 30%-off-forever coupon (ABC_MEMBER_30_FOREVER).

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

import { ABC_CAMPAIGN, ABC_LIFETIME_COUPON, decideAbcSwap } from "../_shared/abcDiscount.ts";

const log = (step: string, details?: unknown) => {
  console.log(`[SWAP-ABC-DISCOUNT] ${step}${details ? " - " + JSON.stringify(details) : ""}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    let scanned = 0;
    let swapped = 0;
    let skipped = 0;
    const errors: string[] = [];

    // Walk every active subscription: promo-code redemptions carry no campaign
    // tag, so they are recognised by the intro coupon itself and tagged here.
    for await (const sub of stripe.subscriptions.list({
      status: "active",
      limit: 100,
      expand: ["data.discounts"],
    })) {
      scanned++;
      try {
        const couponIds = ((sub as any).discounts ?? [])
          .map((d: any) => (typeof d === "string" ? null : d?.coupon?.id ?? d?.source?.coupon?.id ?? d?.source?.coupon))
          .filter((id: unknown): id is string => typeof id === "string");
        const action = decideAbcSwap({ couponIds, metadata: sub.metadata });

        if (action === "tag") {
          await stripe.subscriptions.update(sub.id, {
            metadata: { campaign: ABC_CAMPAIGN, post_intro_coupon: ABC_LIFETIME_COUPON },
          });
          log("Tagged subscription", { id: sub.id });
          skipped++;
        } else if (action === "mark_done") {
          await stripe.subscriptions.update(sub.id, { metadata: { post_intro_applied: "true" } });
          skipped++;
        } else if (action === "apply_lifetime") {
          await stripe.subscriptions.update(sub.id, {
            discounts: [{ coupon: ABC_LIFETIME_COUPON }],
            proration_behavior: "none",
            metadata: { post_intro_applied: "true" },
          });
          log("Swapped subscription", { id: sub.id });
          swapped++;
        } else {
          skipped++;
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push(`${sub.id}: ${msg}`);
        log("Error on subscription", { id: sub.id, msg });
      }
    }

    return new Response(
      JSON.stringify({ ok: true, scanned, swapped, skipped, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("FATAL", { msg });
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
