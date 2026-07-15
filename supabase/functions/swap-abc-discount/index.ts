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

const INTRO_COUPON = "ABC_WEBINAR_65_4MO";
const LIFETIME_COUPON = "ABC_MEMBER_30_FOREVER";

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

    // Search active subs tagged with this campaign that haven't been swapped yet.
    const results = await stripe.subscriptions.search({
      query:
        "status:'active' AND metadata['campaign']:'abc_webinar' AND -metadata['post_intro_applied']:'true'",
      limit: 100,
    });

    for (const sub of results.data) {
      scanned++;
      try {
        // Pull latest discount(s)
        const full = await stripe.subscriptions.retrieve(sub.id, {
          expand: ["discounts"],
        });

        const discounts = (full as any).discounts ?? (full.discount ? [full.discount] : []);
        const hasLifetime = discounts.some(
          (d: any) => d?.coupon?.id === LIFETIME_COUPON,
        );
        const hasIntro = discounts.some(
          (d: any) => d?.coupon?.id === INTRO_COUPON,
        );

        if (hasLifetime) {
          // Already switched — just mark it.
          await stripe.subscriptions.update(sub.id, {
            metadata: { ...(sub.metadata || {}), post_intro_applied: "true" },
          });
          skipped++;
          continue;
        }

        if (hasIntro) {
          // Intro still active — leave it alone.
          skipped++;
          continue;
        }

        // No intro discount and no lifetime discount → intro expired, apply lifetime.
        await stripe.subscriptions.update(sub.id, {
          coupon: LIFETIME_COUPON,
          metadata: { ...(sub.metadata || {}), post_intro_applied: "true" },
        });
        log("Swapped subscription", { id: sub.id });
        swapped++;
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
