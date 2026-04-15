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

    // Verify super_admin role
    const { data: saRole } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", user.id)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!saRole) throw new Error("Unauthorized: super admin only");

    const { org_id, amount, reason } = await req.json();
    if (!org_id || !amount || amount < 1) throw new Error("Invalid org_id or amount");

    // Get or create balance for org
    let { data: balance } = await supabase
      .from("quo_balances")
      .select("*")
      .eq("org_id", org_id)
      .maybeSingle();

    if (!balance) {
      // Find the org owner to set user_id
      const { data: orgData } = await supabase
        .from("organizations")
        .select("owner_id")
        .eq("id", org_id)
        .single();
      if (!orgData) throw new Error("Organization not found");

      const { data: newBal, error: insertErr } = await supabase
        .from("quo_balances")
        .insert({ user_id: orgData.owner_id, org_id, monthly_quos: 50, top_up_quos: 0 })
        .select()
        .single();
      if (insertErr) throw insertErr;
      balance = newBal;
    }

    const newTopUp = (balance.top_up_quos || 0) + amount;
    await supabase
      .from("quo_balances")
      .update({ top_up_quos: newTopUp })
      .eq("id", balance.id);

    // Log transaction
    await supabase.from("quo_transactions").insert({
      org_id,
      user_id: user.id,
      action: "admin_grant",
      amount,
      source: "top_up",
      monthly_after: balance.monthly_quos,
      top_up_after: newTopUp,
    });

    return new Response(JSON.stringify({
      success: true,
      monthly_quos: balance.monthly_quos,
      top_up_quos: newTopUp,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
