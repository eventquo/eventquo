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
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Not authenticated");

    const { quos_amount } = await req.json();
    if (!quos_amount || quos_amount < 1) throw new Error("Invalid amount");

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

    // Get or create balance
    let { data: balance } = await supabase
      .from("quo_balances")
      .select("*")
      .eq("org_id", orgId)
      .maybeSingle();

    if (!balance) {
      const { data: newBal } = await supabase
        .from("quo_balances")
        .insert({ user_id: user.id, org_id: orgId })
        .select()
        .single();
      balance = newBal;
    }

    const newTopUp = (balance.top_up_quos || 0) + quos_amount;
    await supabase
      .from("quo_balances")
      .update({ top_up_quos: newTopUp })
      .eq("id", balance.id);

    // Log transaction
    await supabase.from("quo_transactions").insert({
      org_id: orgId,
      user_id: user.id,
      action: "top_up_purchase",
      amount: quos_amount,
      source: "top_up",
      monthly_after: balance.monthly_quos,
      top_up_after: newTopUp,
    });

    return new Response(JSON.stringify({ success: true, top_up_quos: newTopUp }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
