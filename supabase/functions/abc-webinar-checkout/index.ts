// Public endpoint used by the ABC webinar landing page.
// Verifies the email belongs to an active member of the Association of Bridal
// Consultants (ABC), then returns a Stripe Checkout URL with the 65%-off
// intro coupon pre-applied. The 30%-off lifetime coupon is applied later by
// the swap-abc-discount cron job.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ABC_PARTNER_ID = "28f838f7-fff5-45f3-9be8-336ab870461c";
const INTRO_COUPON = "ABC_WEBINAR_65_4MO";
const LIFETIME_COUPON = "ABC_MEMBER_30_FOREVER";

// USD monthly price IDs (same as create-checkout)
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

    if (!email || typeof email !== "string") {
      return json({ error: "Email is required" }, 400);
    }
    const priceId = PRICE_BY_PLAN[(plan || "").toLowerCase()];
    if (!priceId) {
      return json(
        { error: "Invalid plan. Use starter, professional, or business." },
        400,
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    // Check ABC membership (case-insensitive, active only)
    const { data: isMember, error: memErr } = await supabase.rpc(
      "is_active_partner_member",
      { _email: email, _partner_id: ABC_PARTNER_ID },
    );
    if (memErr) throw new Error(`Membership lookup failed: ${memErr.message}`);

    if (!isMember) {
      log("Not an active ABC member", { email });
      return json(
        {
          error:
            "We couldn't find an active Association of Bridal Consultants membership for that email. Please use the email on file with ABC, or contact ABC to confirm your membership is active.",
          code: "not_a_member",
        },
        403,
      );
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    const origin =
      req.headers.get("origin") || "https://eventquo.lovable.app";

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: email,
      line_items: [{ price: priceId, quantity: 1 }],
      discounts: [{ coupon: INTRO_COUPON }],
      allow_promotion_codes: false,
      subscription_data: {
        metadata: {
          campaign: "abc_webinar",
          plan,
          abc_member_email: email,
          post_intro_coupon: LIFETIME_COUPON,
        },
      },
      metadata: {
        campaign: "abc_webinar",
        plan,
        abc_member_email: email,
      },
      success_url:
        success_url ||
        `${origin}/auth?abc=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancel_url || `${origin}/?abc_cancelled=1`,
    });

    log("Checkout created", { sessionId: session.id, email, plan });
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
