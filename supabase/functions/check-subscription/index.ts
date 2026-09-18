import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { markOrgCanceled, markOrgReactivated, CANCELED_PLAN } from "../_shared/crm-lifecycle.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("No authorization header");

    const token = authHeader.replace("Bearer ", "");
    
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) throw new Error("Auth error: invalid token");
    
    const userId = claimsData.claims.sub as string;
    const userEmail = claimsData.claims.email as string;
    if (!userEmail) throw new Error("User not authenticated");
    logStep("User authenticated", { email: userEmail });

    // Check org status first
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    // Check if org has a manually-granted or non-trial plan
    // Only short-circuit for explicitly named plans (not "trial" or "active" which need Stripe check)
    const MANUAL_PLANS = ["package_one", "starter", "package_two", "professional", "package_three", "business", "beta_tester", "complimentary"];
    if (roleData?.org_id) {
      const { data: orgCheck } = await supabaseAdmin
        .from("organizations")
        .select("plan, trial_ends_at, is_active")
        .eq("id", roleData.org_id)
        .single();

      // Only short-circuit for explicitly named manual plans
      if (orgCheck && orgCheck.is_active && MANUAL_PLANS.includes(orgCheck.plan)) {
        logStep("Manual plan detected", { plan: orgCheck.plan });
        // Map known package plan names to product IDs for tier detection
        // NOTE: These product IDs must match PLAN_TIERS in src/hooks/useAuth.tsx
        // so that getTierFromProductId() resolves the correct tier and the UI
        // doesn't render gated modules as locked.
        const planProductMap: Record<string, string> = {
          starter: "prod_UBuZVRtymguRAV",
          package_one: "prod_UBuZVRtymguRAV",
          professional: "prod_UBuaPE1P3LrnPG",
          package_two: "prod_UBuaPE1P3LrnPG",
          business: "prod_Ur3g2LyOiS7D3q",
          package_three: "prod_Ur3g2LyOiS7D3q",
          beta_tester: "prod_Ur3g2LyOiS7D3q",
          complimentary: "prod_Ur3g2LyOiS7D3q",
        };
        return new Response(JSON.stringify({
          subscribed: true,
          on_trial: false,
          trial_end: null,
          product_id: planProductMap[orgCheck.plan] || null,
          subscription_end: null,
          status: orgCheck.plan === "beta_tester" ? "beta_tester" : orgCheck.plan === "complimentary" ? "complimentary" : "active",
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Check org trial status

    // Use the PLATFORM's Stripe key for SaaS subscription checks
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

    if (!stripeKey) {
      logStep("No platform Stripe key, checking org trial");

      // Fall back to org trial_ends_at
      if (roleData?.org_id) {
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("plan, trial_ends_at")
          .eq("id", roleData.org_id)
          .single();

        if (org && org.trial_ends_at) {
          const trialEnd = new Date(org.trial_ends_at);
          const isTrialing = trialEnd > new Date();
          logStep("Org trial info", { plan: org.plan, trialEnd: org.trial_ends_at, isTrialing });

          if (isTrialing) {
            return new Response(JSON.stringify({
              subscribed: true,
              on_trial: true,
              trial_end: trialEnd.toISOString(),
              product_id: null,
              subscription_end: trialEnd.toISOString(),
              status: "trialing",
            }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      }

      return new Response(JSON.stringify({ subscribed: false, on_trial: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: userEmail, limit: 1 });

    // Flip an org to the Canceled plan when there is nothing live in Stripe
    const applyCancellation = async (reason: string) => {
      if (!roleData?.org_id) return;
      const { data: org } = await supabaseAdmin
        .from("organizations")
        .select("id, plan, owner_id, is_active")
        .eq("id", roleData.org_id)
        .maybeSingle();
      if (!org) return;
      if (org.plan === CANCELED_PLAN || ["beta_tester", "complimentary"].includes(org.plan)) return;
      await markOrgCanceled(supabaseAdmin, org as any, { reason, email: userEmail });
    };

    if (customers.data.length === 0) {
      logStep("No Stripe customer found, checking org trial");

      if (roleData?.org_id) {
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("plan, trial_ends_at")
          .eq("id", roleData.org_id)
          .single();

        if (org && org.trial_ends_at) {
          const trialEnd = new Date(org.trial_ends_at);
          const isTrialing = trialEnd > new Date();
          logStep("Org trial info", { plan: org.plan, trialEnd: org.trial_ends_at, isTrialing });

          if (isTrialing) {
            return new Response(JSON.stringify({
              subscribed: true,
              on_trial: true,
              trial_end: trialEnd.toISOString(),
              product_id: null,
              subscription_end: trialEnd.toISOString(),
              status: "trialing",
            }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }

          await applyCancellation("Trial ended without payment");
        }
      }

      return new Response(JSON.stringify({ subscribed: false, on_trial: false, status: CANCELED_PLAN }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const customerId = customers.data[0].id;
    logStep("Found customer", { customerId });

    const activeSubs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
    const trialSubs = await stripe.subscriptions.list({ customer: customerId, status: "trialing", limit: 1 });

    const subscription = activeSubs.data[0] || trialSubs.data[0];

    if (!subscription) {
      logStep("No active/trialing subscription");
      await applyCancellation("Subscription ended");
      return new Response(JSON.stringify({ subscribed: false, on_trial: false, status: CANCELED_PLAN }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const productId = subscription.items.data[0]?.price?.product as string;
    const subscriptionEnd = new Date(subscription.current_period_end * 1000).toISOString();
    const onTrial = subscription.status === "trialing";
    const trialEnd = subscription.trial_end
      ? new Date(subscription.trial_end * 1000).toISOString()
      : null;

    logStep("Subscription found", { productId, status: subscription.status, onTrial });

    // Update org with Stripe info — map product_id back to a plan name
    const productToPlan: Record<string, string> = {
      "prod_UBuZVRtymguRAV": "package_one",
      "prod_UBuZCSzGryP6ID": "package_one",
      "prod_UDJJrd8e3rDEjj": "package_one",
      "prod_UDJJilHfqnz6Qz": "package_one",
      "prod_UBuaPE1P3LrnPG": "package_two",
      "prod_UBuahEa5470Lg4": "package_two",
      "prod_UDJKgwhyVzAlcd": "package_two",
      "prod_UDJKX5WIrlpyM5": "package_two",
      "prod_UBuacFlUQ4lrn3": "package_three",
      "prod_UBubnt5AprVX19": "package_three",
      "prod_UDJLvOguIORtIY": "package_three",
      "prod_UDJLyVYkQ6czG7": "package_three",
      "prod_Ur3g2LyOiS7D3q": "package_three",
      "prod_Ur3hLdCTR3V6W9": "package_three",
      "prod_Ur3itpzVqoW1ul": "package_three",
      "prod_Ur3iw7pbjGZ7om": "package_three",
    };
    // Always resolve to the actual tier when a Stripe subscription exists,
    // even if status is "trialing" (user committed to paying after trial)
    const resolvedPlan = productToPlan[productId] || (onTrial ? "trial" : "active");
    // Calculate actual MRR from what Stripe is charging (after discounts)
    const priceItem = subscription.items.data[0]?.price;
    let mrrCents = 0;
    if (priceItem) {
      const unitAmount = priceItem.unit_amount || 0; // in cents
      const interval = priceItem.recurring?.interval;
      // Apply any active discount
      let discountMultiplier = 1;
      if (subscription.discount?.coupon) {
        const coupon = subscription.discount.coupon;
        if (coupon.percent_off) {
          discountMultiplier = 1 - (coupon.percent_off / 100);
        } else if (coupon.amount_off) {
          // amount_off is in cents for the subscription currency
          const effectiveAmount = Math.max(0, unitAmount - coupon.amount_off);
          discountMultiplier = unitAmount > 0 ? effectiveAmount / unitAmount : 0;
        }
      }
      const actualAmount = Math.round(unitAmount * discountMultiplier);
      // Normalize to monthly
      if (interval === "year") {
        mrrCents = Math.round(actualAmount / 12);
      } else {
        mrrCents = actualAmount;
      }
      logStep("MRR calculated", { unitAmount, interval, discountMultiplier, mrrCents });
    }

    if (roleData?.org_id) {
      // If the account was previously canceled, bring it back and move the CRM
      // contact off "Lost" before applying the regular plan update.
      const { data: currentOrg } = await supabaseAdmin
        .from("organizations")
        .select("id, plan, owner_id")
        .eq("id", roleData.org_id)
        .maybeSingle();
      if (currentOrg?.plan === CANCELED_PLAN) {
        await markOrgReactivated(supabaseAdmin, currentOrg as any, resolvedPlan, { email: userEmail });
      }

      await supabaseAdmin
        .from("organizations")
        .update({
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          plan: resolvedPlan,
          is_active: true,
          mrr_cents: mrrCents,
        })
        .eq("id", roleData.org_id);
    }

    // --- Auto-record subscription income in Super Admin's accounting ---
    if (!onTrial && subscription.status === "active") {
      try {
        const SA_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";
        const SA_USER_ID = "40685cc8-1184-4046-b7ff-75ca505c2693";

        // Determine amount from product
        const productToAmount: Record<string, { monthly: number; yearly: number }> = {
          "prod_UBuZVRtymguRAV": { monthly: 29, yearly: 290 },
          "prod_UBuZCSzGryP6ID": { monthly: 29, yearly: 290 },
          "prod_UDJJrd8e3rDEjj": { monthly: 29, yearly: 290 },
          "prod_UDJJilHfqnz6Qz": { monthly: 29, yearly: 290 },
          "prod_UBuaPE1P3LrnPG": { monthly: 49, yearly: 490 },
          "prod_UBuahEa5470Lg4": { monthly: 49, yearly: 490 },
          "prod_UDJKgwhyVzAlcd": { monthly: 49, yearly: 490 },
          "prod_UDJKX5WIrlpyM5": { monthly: 49, yearly: 490 },
          "prod_UBuacFlUQ4lrn3": { monthly: 99, yearly: 990 },
          "prod_UBubnt5AprVX19": { monthly: 99, yearly: 990 },
          "prod_UDJLvOguIORtIY": { monthly: 99, yearly: 990 },
          "prod_UDJLyVYkQ6czG7": { monthly: 99, yearly: 990 },
          "prod_Ur3g2LyOiS7D3q": { monthly: 135, yearly: 1350 },
          "prod_Ur3hLdCTR3V6W9": { monthly: 135, yearly: 1350 },
          "prod_Ur3itpzVqoW1ul": { monthly: 135, yearly: 1350 },
          "prod_Ur3iw7pbjGZ7om": { monthly: 135, yearly: 1350 },
        };
        const pricing = productToAmount[productId];
        if (pricing) {
          const interval = subscription.items.data[0]?.price?.recurring?.interval;
          const amountUsd = interval === "year" ? pricing.yearly : pricing.monthly;
          const periodStart = new Date(subscription.current_period_start * 1000).toISOString();
          const stripeSubId = subscription.id;

          // Fetch live USD→CAD exchange rate
          let usdToCad = 1.36; // fallback rate
          try {
            const rateRes = await fetch("https://open.er-api.com/v6/latest/USD");
            if (rateRes.ok) {
              const rateData = await rateRes.json();
              if (rateData?.rates?.CAD) {
                usdToCad = rateData.rates.CAD;
                logStep("Live USD→CAD rate fetched", { rate: usdToCad });
              }
            }
          } catch {
            logStep("Exchange rate fetch failed, using fallback", { rate: usdToCad });
          }

          const amountCad = Math.round(amountUsd * usdToCad * 100) / 100;

          // Use stripe_session_id to store a unique key so we don't duplicate
          const incomeKey = `sub_income_${stripeSubId}_${subscription.current_period_start}`;

          // Check if already recorded
          const { data: existing } = await supabaseAdmin
            .from("payments")
            .select("id")
            .eq("stripe_session_id", incomeKey)
            .maybeSingle();

          if (!existing) {
            // Find or create the subscriber as a client in the SA org
            let clientId: string | null = null;
            const { data: existingClient } = await supabaseAdmin
              .from("clients")
              .select("id")
              .eq("org_id", SA_ORG_ID)
              .eq("email", userEmail)
              .maybeSingle();

            if (existingClient) {
              clientId = existingClient.id;
            } else {
              // Get user profile name
              const { data: profile } = await supabaseAdmin
                .from("profiles")
                .select("full_name")
                .eq("id", userId)
                .maybeSingle();
              const fullName = profile?.full_name || userEmail;
              const nameParts = fullName.split(" ");
              const firstName = nameParts[0] || userEmail;
              const lastName = nameParts.slice(1).join(" ") || null;

              const { data: newClient } = await supabaseAdmin
                .from("clients")
                .insert({
                  org_id: SA_ORG_ID,
                  first_name: firstName,
                  last_name: lastName,
                  email: userEmail,
                  client_type: "current",
                  source: "App Subscription",
                })
                .select("id")
                .single();
              if (newClient) clientId = newClient.id;
            }

            if (clientId) {
              const planName = productToPlan[productId] || "subscription";
              const tierNames: Record<string, string> = {
                package_one: "Starter",
                package_two: "Professional",
                package_three: "Business",
              };
              const tierLabel = tierNames[planName] || planName;

              await supabaseAdmin.from("payments").insert({
                client_id: clientId,
                amount: amountCad,
                currency: "CAD",
                status: "paid",
                package_type: `${tierLabel} Plan (${interval === "year" ? "Annual" : "Monthly"}) — $${amountUsd} USD @ ${usdToCad.toFixed(4)}`,
                stripe_session_id: incomeKey,
                created_at: periodStart,
              });
              logStep("Recorded subscription income", { amountUsd, amountCad, rate: usdToCad, clientId, plan: tierLabel });
            }
          } else {
            logStep("Income already recorded for this period");
          }
        }
      } catch (incomeErr) {
        logStep("Income recording error (non-fatal)", { message: (incomeErr as Error).message });
      }
    }

    // If the user has a real paid subscription (even during Stripe's trial window)
    // treat them as an active subscriber of their chosen tier. Surface `trial_end`
    // as `billing_starts_at` so the UI can show "First payment on <date>" instead
    // of a scary "trial" banner.
    const hasResolvedPlan = !!productToPlan[productId];
    return new Response(JSON.stringify({
      subscribed: true,
      on_trial: hasResolvedPlan ? false : onTrial,
      trial_end: hasResolvedPlan ? null : trialEnd,
      billing_starts_at: hasResolvedPlan && onTrial ? trialEnd : null,
      product_id: productId,
      subscription_end: subscriptionEnd,
      cancel_at_period_end: subscription.cancel_at_period_end ?? false,
      status: hasResolvedPlan && onTrial ? "active" : subscription.status,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    logStep("ERROR", { message: error.message });
    return new Response(JSON.stringify({ error: "An internal error occurred. Please try again." }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
