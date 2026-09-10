import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ALLOWED_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[CANCEL-STRIPE-SUB] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr) throw new Error(`Auth error: ${userErr.message}`);
    const user = userData.user;
    if (!user) throw new Error("Not authenticated");

    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id);

    const isAllowed = (roles ?? []).some(
      (r: any) =>
        r.role === "super_admin" ||
        (r.org_id === ALLOWED_ORG_ID && r.role === "admin")
    );

    if (!isAllowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const body = await req.json().catch(() => ({}));
    const subscriptionId: string | undefined = body.subscription_id;
    const customerId: string | undefined = body.customer_id;
    const immediate: boolean = body.immediate === true;

    if (!subscriptionId && !customerId) {
      throw new Error("subscription_id or customer_id is required");
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const cancelled: any[] = [];

    const cancelOne = async (subId: string) => {
      if (immediate) {
        const s = await stripe.subscriptions.cancel(subId);
        cancelled.push({ id: s.id, status: s.status });
      } else {
        const s = await stripe.subscriptions.update(subId, { cancel_at_period_end: true });
        cancelled.push({ id: s.id, status: s.status, cancel_at_period_end: s.cancel_at_period_end });
      }
    };

    if (subscriptionId) {
      log("Cancelling subscription", { subscriptionId, immediate });
      await cancelOne(subscriptionId);
    } else if (customerId) {
      log("Cancelling all active subs for customer", { customerId, immediate });
      const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
      const targets = subs.data.filter((s: any) => ["active", "trialing", "past_due", "unpaid"].includes(s.status));
      for (const s of targets) {
        await cancelOne(s.id);
      }
    }

    return new Response(
      JSON.stringify({ success: true, cancelled }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (e: any) {
    log("ERROR", { message: e.message });
    return new Response(JSON.stringify({ error: e.message ?? "Unknown error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
