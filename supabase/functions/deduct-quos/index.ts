import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: authData, error: authErr } = await anonClient.auth.getUser(token);
    if (authErr || !authData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const user = { id: authData.user.id, email: authData.user.email ?? "" };

    const { action, cost } = await req.json();
    if (!action || !cost || cost < 1) throw new Error("Invalid action or cost");

    // Get org_id
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "staff"])
      .limit(1)
      .maybeSingle();

    const orgId = roleData?.org_id;
    if (!orgId) throw new Error("No organization found");

    // Unlimited Quos for Swequity10 org (EventQuo internal CRM)
    const UNLIMITED_ORG_IDS = ["59a972be-c98e-43c2-bcb7-9f18d10e6bcc"];
    if (UNLIMITED_ORG_IDS.includes(orgId)) {
      // Log the action but don't deduct
      await supabase.from("quo_transactions").insert({
        org_id: orgId,
        user_id: user.id,
        action,
        amount: 0,
        source: "unlimited",
        monthly_after: 999999,
        top_up_after: 999999,
      });
      return new Response(JSON.stringify({
        success: true,
        monthly_quos: 999999,
        top_up_quos: 999999,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Get or create balance row
    let { data: balance } = await supabase
      .from("quo_balances")
      .select("*")
      .eq("org_id", orgId)
      .maybeSingle();

    if (!balance) {
      const { data: newBalance, error: insertErr } = await supabase
        .from("quo_balances")
        .insert({ user_id: user.id, org_id: orgId, monthly_quos: 50, top_up_quos: 0 })
        .select()
        .single();
      if (insertErr) throw insertErr;
      balance = newBalance;
    }

    // Check if monthly reset is needed (first of the month)
    const now = new Date();
    const resetAt = new Date(balance.monthly_reset_at);
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    if (resetAt < currentMonth) {
      const { data: updated } = await supabase
        .from("quo_balances")
        .update({ monthly_quos: 50, monthly_reset_at: currentMonth.toISOString() })
        .eq("id", balance.id)
        .select()
        .single();
      if (updated) balance = updated;
    }

    const totalAvailable = (balance.monthly_quos || 0) + (balance.top_up_quos || 0);
    if (totalAvailable < cost) {
      return new Response(JSON.stringify({
        success: false,
        error: "insufficient_quos",
        monthly_quos: balance.monthly_quos,
        top_up_quos: balance.top_up_quos,
        required: cost,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 402 });
    }

    // Deduct: monthly first, then top-up
    let monthlyDeduct = Math.min(balance.monthly_quos, cost);
    let topUpDeduct = cost - monthlyDeduct;
    const newMonthly = balance.monthly_quos - monthlyDeduct;
    const newTopUp = balance.top_up_quos - topUpDeduct;

    await supabase
      .from("quo_balances")
      .update({ monthly_quos: newMonthly, top_up_quos: newTopUp })
      .eq("id", balance.id);

    // Log transaction(s)
    const txns = [];
    if (monthlyDeduct > 0) {
      txns.push({ org_id: orgId, user_id: user.id, action, amount: -monthlyDeduct, source: "monthly", monthly_after: newMonthly, top_up_after: newTopUp });
    }
    if (topUpDeduct > 0) {
      txns.push({ org_id: orgId, user_id: user.id, action, amount: -topUpDeduct, source: "top_up", monthly_after: newMonthly, top_up_after: newTopUp });
    }
    if (txns.length > 0) {
      await supabase.from("quo_transactions").insert(txns);
    }

    return new Response(JSON.stringify({
      success: true,
      monthly_quos: newMonthly,
      top_up_quos: newTopUp,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: err?.message === "insufficient_quos" ? 402 : 500,
    });
  }
});
