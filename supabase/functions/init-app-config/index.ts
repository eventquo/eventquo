import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * init-app-config
 * One-shot bootstrap: copies SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from the
 * edge-runtime environment into the public.app_config table so that
 * Postgres trigger functions can call other edge functions (e.g. send-alert-email)
 * without needing access to the vault schema (which is now restricted).
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!url || !key) {
      return new Response(
        JSON.stringify({ error: "Missing env vars" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const admin = createClient(url, key);

    const rows = [
      { key: "supabase_url", value: url },
      { key: "service_role_key", value: key },
    ];

    const { error } = await admin
      .from("app_config")
      .upsert(rows, { onConflict: "key" });

    if (error) {
      return new Response(
        JSON.stringify({ error: error.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ ok: true, keys: rows.map((r) => r.key) }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
