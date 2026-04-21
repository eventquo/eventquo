// Starts a "listening" window for the org, capturing the next inbound submission as a sample.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find the user's org (admin role)
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .maybeSingle();

    const orgId = (roleRow as any)?.org_id;
    if (!orgId) {
      return new Response(JSON.stringify({ error: "No admin organization" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Discard any prior pending samples that haven't been mapped
    await supabase
      .from("pending_form_samples")
      .update({ status: "discarded" })
      .eq("org_id", orgId)
      .in("status", ["pending", "captured"]);

    // Insert a new pending row representing the listening window
    const { data: inserted, error: insErr } = await supabase
      .from("pending_form_samples")
      .insert({ org_id: orgId, status: "pending", raw_data: {} })
      .select()
      .single();

    if (insErr) throw insErr;

    return new Response(
      JSON.stringify({ ok: true, sample_id: (inserted as any).id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e.message || "Failed to start sync" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
