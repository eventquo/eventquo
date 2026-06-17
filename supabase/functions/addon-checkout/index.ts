import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADDONS: Record<string, { price_id: string; name: string }> = {
  event_todos: {
    price_id: "price_1T9CqrLsAwzWAa1FXANhtgW1",
    name: "Event To-Do List",
  },
  event_seating: {
    price_id: "price_1T9GlqLsAwzWAa1FBUL4g5g5",
    name: "Event Seating",
  },
  design_review: {
    price_id: "price_1TC890LsAwzWAa1FdnsD7zjk",
    name: "Design Review",
  },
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
    const { addonKey, action } = await req.json();

    if (!addonKey || !ADDONS[addonKey]) throw new Error("Invalid add-on");

    // Get user's org
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) throw new Error("Organization not found");

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const addon = ADDONS[addonKey];
    const origin = req.headers.get("origin") || Deno.env.get("APP_URL") || "https://app.eventquo.com";

    if (action === "cancel") {
      // Find and cancel the add-on subscription
      const { data: addonRecord } = await supabaseAdmin
        .from("org_addons")
        .select("stripe_subscription_id")
        .eq("org_id", roleData.org_id)
        .eq("addon_key", addonKey)
        .maybeSingle();

      if (!addonRecord?.stripe_subscription_id) {
        throw new Error("No active subscription found for this add-on");
      }

      await stripe.subscriptions.update(addonRecord.stripe_subscription_id, {
        cancel_at_period_end: true,
      });

      await supabaseAdmin
        .from("org_addons")
        .update({ cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("org_id", roleData.org_id)
        .eq("addon_key", addonKey);

      return new Response(JSON.stringify({ success: true, message: "Add-on will be cancelled at the end of the billing period." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create checkout session for the add-on
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [{ price: addon.price_id, quantity: 1 }],
      mode: "subscription",
      success_url: `${origin}/admin/settings?section=addons&addon_success=true`,
      cancel_url: `${origin}/admin/settings?section=addons`,
      metadata: {
        type: "addon",
        addon_key: addonKey,
        org_id: roleData.org_id,
      },
    });

    // Upsert addon record as pending
    await supabaseAdmin
      .from("org_addons")
      .upsert({
        org_id: roleData.org_id,
        addon_key: addonKey,
        is_active: false,
        updated_at: new Date().toISOString(),
      }, { onConflict: "org_id,addon_key" });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("addon-checkout error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
