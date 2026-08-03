import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const { data: due } = await supabase
    .from("newsletters")
    .select("id")
    .eq("status", "scheduled")
    .lte("next_run_at", new Date().toISOString())
    .limit(20);

  const results: any[] = [];
  for (const row of (due as any[]) || []) {
    try {
      const { data, error } = await supabase.functions.invoke("send-newsletter", { body: { newsletter_id: row.id } });
      results.push({ id: row.id, ok: !error, error: error?.message, data });
    } catch (e) {
      results.push({ id: row.id, ok: false, error: String(e) });
    }
  }

  return new Response(JSON.stringify({ processed: results.length, results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
