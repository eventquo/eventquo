// Saves user-confirmed label → eventquo_field mappings and marks the sample as mapped.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VALID_FIELDS = new Set([
  "first_name", "last_name", "email", "phone", "event_date",
  "event_type", "notes", "company_name", "location",
]);

interface MappingInput {
  external_label: string;
  eventquo_field: string | null; // null = ignore
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .maybeSingle();

    const orgId = (roleRow as any)?.org_id;
    if (!orgId) {
      return new Response(JSON.stringify({ error: "No admin organization" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const sampleId: string | null = body?.sample_id ?? null;
    const mappings: MappingInput[] = Array.isArray(body?.mappings) ? body.mappings : [];

    let saved = 0;
    for (const m of mappings) {
      const label = (m.external_label || "").trim();
      const field = m.eventquo_field;
      if (!label || !field || !VALID_FIELDS.has(field)) continue;

      const { error } = await supabase
        .from("field_mappings")
        .upsert(
          { org_id: orgId, external_label: label, eventquo_field: field },
          { onConflict: "org_id,external_label" },
        );
      if (!error) saved++;
    }

    if (sampleId) {
      await supabase
        .from("pending_form_samples")
        .update({ status: "mapped" })
        .eq("id", sampleId)
        .eq("org_id", orgId);
    }

    return new Response(
      JSON.stringify({ ok: true, saved }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e.message || "Failed to apply mapping" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
