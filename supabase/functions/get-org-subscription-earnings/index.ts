import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Restricted to the Swequity10 / EventQuo CRM org
const ALLOWED_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[GET-ORG-SUB-EARNINGS] ${step}${d}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not set");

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
      (r: any) => r.org_id === ALLOWED_ORG_ID && (r.role === "admin" || r.role === "super_admin")
    );

    if (!isAllowed) {
      log("Forbidden — not an admin of allowed org", { userId: user.id });
      return new Response(JSON.stringify({ monthly: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    // Compute the start of the 6-month window (first day of month, 5 months ago)
    const now = new Date();
    const windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const windowStartUnix = Math.floor(windowStart.getTime() / 1000);

    // Build the 6-month bucket map (keys match dashboard format: "MMM YY")
    const monthlyMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
      monthlyMap.set(key, 0);
    }

    // Page through paid invoices in the time window
    let startingAfter: string | undefined = undefined;
    let safety = 0;
    while (safety < 20) {
      safety++;
      const page: any = await stripe.invoices.list({
        limit: 100,
        starting_after: startingAfter,
        created: { gte: windowStartUnix },
        status: "paid",
      });

      for (const inv of page.data) {
        const paidUnix = inv.status_transitions?.paid_at || inv.created;
        if (!paidUnix) continue;
        const d = new Date(paidUnix * 1000);
        const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        if (monthlyMap.has(key)) {
          // amount_paid is in cents
          monthlyMap.set(key, (monthlyMap.get(key) || 0) + (inv.amount_paid || 0) / 100);
        }
      }

      if (!page.has_more || page.data.length === 0) break;
      startingAfter = page.data[page.data.length - 1].id;
    }

    const monthly = Array.from(monthlyMap.entries()).map(([month, amount]) => ({
      month,
      amount: Math.round(amount * 100) / 100,
    }));

    log("Returning monthly subscription earnings", { months: monthly.length });

    return new Response(JSON.stringify({ monthly }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e: any) {
    log("ERROR", { message: e.message });
    return new Response(JSON.stringify({ error: e.message ?? "Unknown error", monthly: [] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
