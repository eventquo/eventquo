// Public endpoint for the ABC webinar landing page.
// Anyone with the link can check out with the 65%-off intro coupon.
// The subscription is tagged with campaign=abc_webinar so the daily
// swap-abc-discount cron applies the 30%-off-forever coupon once the
// intro period ends.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const INTRO_COUPON = "ABC_WEBINAR_65_4MO";
const LIFETIME_COUPON = "ABC_MEMBER_30_FOREVER";

// USD monthly price IDs
const PRICE_BY_PLAN: Record<string, string> = {
  package_one: "price_1TDWjyLsAwzWAa1F6hn6iU8Z",
  starter: "price_1TDWjyLsAwzWAa1F6hn6iU8Z",
  package_two: "price_1TDWkrLsAwzWAa1FPhz9Tjr6",
  professional: "price_1TDWkrLsAwzWAa1FPhz9Tjr6",
  package_three: "price_1TrLYeLsAwzWAa1FymWMUxm7",
  business: "price_1TrLYeLsAwzWAa1FymWMUxm7",
};

const log = (step: string, details?: unknown) => {
  console.log(
    `[ABC-WEBINAR-CHECKOUT] ${step}${details ? " - " + JSON.stringify(details) : ""}`,
  );
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, plan, success_url, cancel_url } = await req.json();

    const priceId = PRICE_BY_PLAN[(plan || "").toLowerCase()];
    if (!priceId) {
      return json(
        { error: "Invalid plan. Use starter, professional, or business." },
        400,
      );
    }

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return json(
        { error: "A valid email is required so we can link your subscription to your EventQuo account." },
        400,
      );
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const origin =
      req.headers.get("origin") || "https://eventquo.lovable.app";

    // Reuse existing Stripe customer if we already know this email — prevents
    // duplicate customers and keeps the paid subscription findable by email.
    const existing = await stripe.customers.list({ email: cleanEmail, limit: 1 });
    const customerId = existing.data[0]?.id;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      customer_email: customerId ? undefined : cleanEmail,
      line_items: [{ price: priceId, quantity: 1 }],
      discounts: [{ coupon: INTRO_COUPON }],
      subscription_data: {
        metadata: {
          campaign: "abc_webinar",
          plan,
          eventquo_email: cleanEmail,
          post_intro_coupon: LIFETIME_COUPON,
        },
      },
      metadata: {
        campaign: "abc_webinar",
        plan,
        eventquo_email: cleanEmail,
      },
      success_url:
        success_url ||
        `${origin}/auth?abc=1&email=${encodeURIComponent(cleanEmail)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancel_url || `${origin}/?abc_cancelled=1`,
    });

    log("Checkout created", { sessionId: session.id, plan, email: cleanEmail });
    return json({ url: session.url });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("ERROR", { msg });
    return json({ error: msg }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
