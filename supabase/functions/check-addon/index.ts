import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADDON_PRICE_IDS: Record<string, string> = {
  "price_1T9CqrLsAwzWAa1FXANhtgW1": "event_todos",
  "price_1T9GlqLsAwzWAa1FBUL4g5g5": "event_seating",
  "price_1TBDesignReviewPlaceholder": "design_review",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("Platform Stripe key not configured");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Unauthorized");

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !userData.user?.email) throw new Error("Unauthorized");

    const user = userData.user;

    // Get user's org
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) {
      return new Response(JSON.stringify({ addons: {} }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check Stripe for active add-on subscriptions
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });

    const activeAddons: Record<string, { active: boolean; cancelled: boolean; current_period_end: string | null; subscription_id: string | null }> = {};

    if (customers.data.length > 0) {
      const customerId = customers.data[0].id;
      const subs = await stripe.subscriptions.list({ customer: customerId, limit: 100 });

      for (const sub of subs.data) {
        for (const item of sub.items.data) {
          const priceId = item.price.id;
          const addonKey = ADDON_PRICE_IDS[priceId];
          if (addonKey) {
            const isActive = sub.status === "active" || sub.status === "trialing";
            activeAddons[addonKey] = {
              active: isActive,
              cancelled: sub.cancel_at_period_end,
              current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
              subscription_id: sub.id,
            };

            // Sync to DB
            await supabaseAdmin
              .from("org_addons")
              .upsert({
                org_id: roleData.org_id,
                addon_key: addonKey,
                is_active: isActive,
                stripe_subscription_id: sub.id,
                activated_at: isActive ? new Date(sub.start_date * 1000).toISOString() : null,
                cancelled_at: sub.cancel_at_period_end ? new Date().toISOString() : null,
                updated_at: new Date().toISOString(),
              }, { onConflict: "org_id,addon_key" });
          }
        }
      }
    }

    return new Response(JSON.stringify({ addons: activeAddons }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("check-addon error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
