import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (msg: string, d?: any) => console.log(`[SYNC-ALL-MRR] ${msg}${d ? " - " + JSON.stringify(d) : ""}`);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Verify caller is super_admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Unauthorized");
    const token = authHeader.replace("Bearer ", "");
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) throw new Error("Invalid token");
    const userId = claimsData.claims.sub as string;

    const { data: roleCheck } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!roleCheck) throw new Error("Forbidden: super_admin only");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Get all orgs with a stripe_customer_id
    const { data: orgs, error: orgsErr } = await supabaseAdmin
      .from("organizations")
      .select("id, stripe_customer_id, plan, owner_id");

    if (orgsErr) throw orgsErr;
    log("Orgs fetched", { count: orgs?.length });


    let updated = 0;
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
    };

    for (const org of orgs || []) {
      try {
        let customerId = org.stripe_customer_id as string | null;

        // Backfill missing Stripe customer by matching owner / admin emails
        if (!customerId) {
          const emails = new Set<string>();
          if (org.owner_id) {
            const { data: ownerProfile } = await supabaseAdmin
              .from("profiles")
              .select("email")
              .eq("id", org.owner_id)
              .maybeSingle();
            if (ownerProfile?.email) emails.add(ownerProfile.email.toLowerCase());
          }
          const { data: adminRoles } = await supabaseAdmin
            .from("user_roles")
            .select("user_id")
            .eq("org_id", org.id)
            .eq("role", "admin");
          const adminIds = (adminRoles || []).map((r: any) => r.user_id);
          if (adminIds.length) {
            const { data: adminProfiles } = await supabaseAdmin
              .from("profiles")
              .select("email")
              .in("id", adminIds);
            for (const p of adminProfiles || []) {
              if (p.email) emails.add(p.email.toLowerCase());
            }
          }

          for (const email of emails) {
            const customers = await stripe.customers.list({ email, limit: 10 });
            for (const c of customers.data) {
              const cSubs = await stripe.subscriptions.list({ customer: c.id, status: "active", limit: 1 });
              if (cSubs.data.length) {
                customerId = c.id;
                break;
              }
              if (!customerId) customerId = c.id;
            }
            if (customerId) break;
          }

          if (customerId) {
            await supabaseAdmin
              .from("organizations")
              .update({ stripe_customer_id: customerId })
              .eq("id", org.id);
            log("Backfilled stripe_customer_id", { id: org.id, customerId });
          }
        }

        if (!customerId) continue;

        const subs = await stripe.subscriptions.list({
          customer: customerId,
          status: "active",
          limit: 1,
          expand: ["data.discounts"],
        });
        const sub = subs.data[0];

        if (!sub) {
          // No active sub — zero out MRR
          await supabaseAdmin.from("organizations").update({ mrr_cents: 0 }).eq("id", org.id);
          updated++;
          continue;
        }

        const priceItem = sub.items.data[0]?.price;
        let mrrCents = 0;
        if (priceItem) {
          const unitAmount = priceItem.unit_amount || 0;
          const interval = priceItem.recurring?.interval;
          let discountMultiplier = 1;
          const coupon =
            (sub as any).discount?.coupon ??
            (Array.isArray((sub as any).discounts)
              ? (sub as any).discounts.map((d: any) => (typeof d === "string" ? null : d?.coupon)).find(Boolean)
              : null);
          if (coupon) {
            if (coupon.percent_off) {
              discountMultiplier = 1 - coupon.percent_off / 100;
            } else if (coupon.amount_off) {
              const effective = Math.max(0, unitAmount - coupon.amount_off);
              discountMultiplier = unitAmount > 0 ? effective / unitAmount : 0;
            }
          }

          const actual = Math.round(unitAmount * discountMultiplier);
          mrrCents = interval === "year" ? Math.round(actual / 12) : actual;
        }

        const productId = sub.items.data[0]?.price?.product as string;
        const resolvedPlan = productToPlan[productId] || org.plan;

        await supabaseAdmin
          .from("organizations")
          .update({
            mrr_cents: mrrCents,
            plan: resolvedPlan,
            stripe_subscription_id: sub.id,
          })
          .eq("id", org.id);
        updated++;
        log("Updated org", { id: org.id, mrrCents, plan: resolvedPlan });
      } catch (e) {
        log("Error for org", { id: org.id, error: (e as Error).message });
      }
    }

    return new Response(JSON.stringify({ success: true, updated }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    log("ERROR", { message: (error as Error).message });
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
