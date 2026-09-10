import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[MANAGE-MY-SUBSCRIPTION] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("Billing is not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user?.email) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const body = await req.json().catch(() => ({}));
    const action: string = body.action === "resume" ? "resume" : "cancel";
    const reason: string | null = typeof body.reason === "string" ? body.reason.slice(0, 500) : null;

    // Only an org admin (owner of the account) may cancel the account's plan
    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id);
    const adminRole = (roles ?? []).find((r: any) => r.role === "admin" && r.org_id);
    if (!adminRole) {
      return new Response(JSON.stringify({ error: "Only account owners can change the plan" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (customers.data.length === 0) {
      return new Response(JSON.stringify({ error: "No billing record found for your account" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 404,
      });
    }
    const customerId = customers.data[0].id;

    const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
    const targets = subs.data.filter((s: any) =>
      ["active", "trialing", "past_due", "unpaid"].includes(s.status)
    );

    if (targets.length === 0) {
      return new Response(JSON.stringify({ error: "No active subscription to update" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 404,
      });
    }

    const updated: any[] = [];
    for (const s of targets) {
      const res = await stripe.subscriptions.update(s.id, {
        cancel_at_period_end: action === "cancel",
        ...(action === "cancel" && reason
          ? { metadata: { ...(s.metadata ?? {}), cancellation_reason: reason } }
          : {}),
      });
      updated.push({
        id: res.id,
        status: res.status,
        cancel_at_period_end: res.cancel_at_period_end,
        current_period_end: res.current_period_end,
      });
    }

    const accessUntil = updated[0]?.current_period_end
      ? new Date(updated[0].current_period_end * 1000).toISOString()
      : null;

    log(action === "cancel" ? "Cancelled at period end" : "Resumed", {
      customerId,
      count: updated.length,
    });

    return new Response(
      JSON.stringify({ success: true, action, subscriptions: updated, access_until: accessUntil }),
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
