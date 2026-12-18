import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { ABC_CAMPAIGN, ABC_INTRO_COUPON, ABC_LIFETIME_COUPON } from "../_shared/abcDiscount.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// USD price map: packageId + interval → Stripe price ID
const USD_PRICES: Record<string, Record<string, string>> = {
  package_one:   { monthly: "price_1TDWjyLsAwzWAa1F6hn6iU8Z", yearly: "price_1TDWkRLsAwzWAa1FZnehGYZP" },
  package_two:   { monthly: "price_1TDWkrLsAwzWAa1FPhz9Tjr6", yearly: "price_1TDWlFLsAwzWAa1FsFokQRR5" },
  package_three: { monthly: "price_1TrLYeLsAwzWAa1FymWMUxm7", yearly: "price_1TrLa1LsAwzWAa1FYbJj9y1J" },
};

// CAD price map
const CAD_PRICES: Record<string, Record<string, string>> = {
  package_one:   { monthly: "price_1TEsgaLsAwzWAa1FAuxBkumb", yearly: "price_1TEshCLsAwzWAa1F1r0sqmM5" },
  package_two:   { monthly: "price_1TEshhLsAwzWAa1FKW77qtYT", yearly: "price_1TEsi9LsAwzWAa1FjlzqTxpW" },
  package_three: { monthly: "price_1TrLaxLsAwzWAa1FVIbz7Cnw", yearly: "price_1TrLbGLsAwzWAa1FQvxPlbEj" },
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    // Support both direct priceId and packageId-based resolution
    let priceId = body.priceId as string | undefined;
    const packageId = body.packageId as string | undefined;
    const interval = (body.interval as string) || "monthly";
    const country = (body.country as string) || "OTHER";

    // If packageId provided, resolve to the correct price based on country
    if (!priceId && packageId) {
      const isCAD = country === "CA";
      const priceMap = isCAD ? CAD_PRICES : USD_PRICES;
      const pkg = priceMap[packageId];
      if (!pkg) throw new Error(`Unknown package: ${packageId}`);
      priceId = pkg[interval] || pkg.monthly;
      console.log(`[CREATE-CHECKOUT] Resolved ${packageId}/${interval}/${country} → ${priceId} (${isCAD ? "CAD" : "USD"})`);
    }

    if (!priceId) throw new Error("priceId or packageId is required");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("Platform Stripe key not configured");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data } = await supabaseAdmin.auth.getUser(token);
    const user = data.user;
    if (!user?.email) throw new Error("User not authenticated");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Check for existing customer
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;

      // Check if already subscribed
      const subs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
      if (subs.data.length > 0) {
        throw new Error("You already have an active subscription. Manage it from your billing settings.");
      }
    }

    const origin = req.headers.get("origin") || "https://event-flow-application.lovable.app";

    // --- Org context: saved promo + remaining free-trial time ---
    let org: {
      id: string;
      trial_ends_at: string | null;
      promo_code: string | null;
      promo_coupon_id: string | null;
      promo_claim_deadline: string | null;
    } | null = null;
    try {
      const { data: roleRow } = await supabaseAdmin
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .not("org_id", "is", null)
        .limit(1)
        .maybeSingle();
      if (roleRow?.org_id) {
        const { data: orgRow } = await supabaseAdmin
          .from("organizations")
          .select("id, trial_ends_at, promo_code, promo_coupon_id, promo_claim_deadline")
          .eq("id", roleRow.org_id)
          .maybeSingle();
        org = (orgRow as typeof org) ?? null;
      }
    } catch (e) {
      console.error("[CREATE-CHECKOUT] org lookup failed:", e);
    }

    // --- Automatic partner-member discount (e.g. ABC members) ---
    let discounts: { coupon: string }[] | undefined;
    let partnerMeta: Record<string, string> = {};
    try {
      const { data: membership } = await supabaseAdmin.rpc("get_partner_membership", {
        _email: user.email,
      });
      const partner = Array.isArray(membership) ? membership[0] : membership;
      if (partner && Number(partner.discount_percent) > 0) {
        let couponId: string | undefined = partner.stripe_coupon_id ?? undefined;
        if (!couponId) {
          const pct = Number(partner.discount_percent);
          const unit = partner.discount_unit as string;
          const count = Number(partner.discount_count || 0);
          const months = unit === "years" ? count * 12 : count;
          const isForever = unit === "lifetime" || !months;
          couponId = `PARTNER_${String(partner.slug || partner.partner_id)
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "_")}_${pct}_${isForever ? "FOREVER" : `${months}MO`}`;
          try {
            await stripe.coupons.retrieve(couponId);
          } catch {
            await stripe.coupons.create({
              id: couponId,
              percent_off: pct,
              duration: isForever ? "forever" : "repeating",
              ...(isForever ? {} : { duration_in_months: months }),
              // Stripe rejects coupon names over 40 characters.
              name: `${String(partner.code || partner.name)} member discount`.slice(0, 40),
            });
          }
        }
        discounts = [{ coupon: couponId }];
        partnerMeta = {
          partner_id: String(partner.partner_id),
          partner_slug: String(partner.slug ?? ""),
          partner_discount_percent: String(partner.discount_percent),
        };
        console.log(`[CREATE-CHECKOUT] Partner member discount applied: ${couponId}`);
      }
    } catch (e) {
      console.error("[CREATE-CHECKOUT] partner discount lookup failed:", e);
    }

    // --- Promo code: typed now, or the one captured at signup ---
    // Partner discounts win (Stripe allows a single discount per subscription).
    let promoMeta: Record<string, string> = {};
    if (!discounts) {
      const typedCode = typeof body.promoCode === "string" ? body.promoCode.trim() : "";
      const deadlinePassed =
        !!org?.promo_claim_deadline && new Date(org.promo_claim_deadline).getTime() < Date.now();

      if (!typedCode && org?.promo_code && deadlinePassed) {
        // Saved promo has expired — drop it so it stops showing in the UI.
        await supabaseAdmin
          .from("organizations")
          .update({ promo_code: null, promo_coupon_id: null, promo_percent_off: null, promo_claim_deadline: null })
          .eq("id", org.id);
      } else {
        let couponId: string | undefined;
        let couponLabel = "";
        if (typedCode) {
          const list = await stripe.promotionCodes.list({ code: typedCode.toUpperCase(), active: true, limit: 1 });
          const promo = list.data[0];
          if (promo?.coupon?.valid) {
            couponId = promo.coupon.id;
            couponLabel = promo.code;
          }
        } else if (org?.promo_coupon_id) {
          // Redeem by coupon id so it still works after the public code expires.
          try {
            const coupon = await stripe.coupons.retrieve(org.promo_coupon_id);
            if (coupon?.valid) {
              couponId = coupon.id;
              couponLabel = org.promo_code ?? coupon.id;
            }
          } catch (e) {
            console.error("[CREATE-CHECKOUT] saved coupon lookup failed:", e);
          }
        }
        if (couponId) {
          discounts = [{ coupon: couponId }];
          promoMeta = {
            promo_code: couponLabel,
            promo_coupon_id: couponId,
            // ABC intro offer: tag it so the daily job moves it to 30% off for life.
            ...(couponId === ABC_INTRO_COUPON
              ? { campaign: ABC_CAMPAIGN, post_intro_coupon: ABC_LIFETIME_COUPON }
              : {}),
          };
          console.log(`[CREATE-CHECKOUT] Promo applied: ${couponId}`);
        }
      }
    }

    // Carry over whatever is left of the free trial instead of restarting it.
    const trialEndsMs = org?.trial_ends_at ? new Date(org.trial_ends_at).getTime() : 0;
    const minTrialMs = Date.now() + 48 * 60 * 60 * 1000; // Stripe requires 48h+ in the future
    const trialEnd = trialEndsMs > minTrialMs ? Math.floor(trialEndsMs / 1000) : undefined;

    const subMeta = { ...partnerMeta, ...promoMeta };
    const subscriptionData =
      Object.keys(subMeta).length || trialEnd
        ? {
            ...(Object.keys(subMeta).length ? { metadata: subMeta } : {}),
            ...(trialEnd ? { trial_end: trialEnd } : {}),
          }
        : undefined;

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      ...(discounts ? { discounts } : { allow_promotion_codes: true }),
      metadata: subMeta,
      subscription_data: subscriptionData,
      success_url: body.returnPath === "white-glove"
        ? `${origin}/admin/white-glove-onboarding?subscription_success=true`
        : `${origin}/admin?subscription_success=true`,
      cancel_url: `${origin}/admin?subscription_cancelled=true`,
    });


    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("create-checkout error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
