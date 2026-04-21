// Saves user-confirmed label → eventquo_field mappings for a specific form source,
// updates the source's source_value, match_sender, and auto_tag_ids, and marks the sample mapped.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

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
  eventquo_field: string | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // User-scoped client to verify the caller
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user?.id) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    // Service-role client (bypasses RLS)
    const supabase = createClient(supabaseUrl, serviceKey);

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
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
    const formSourceId: string | null = body?.form_source_id ?? null;
    const mappings: MappingInput[] = Array.isArray(body?.mappings) ? body.mappings : [];
    const sourceValue: string | null = body?.source_value ?? null;
    const matchSender: string | null = body?.match_sender ?? null;
    const tagIds: string[] = Array.isArray(body?.tag_ids) ? body.tag_ids : [];

    if (!formSourceId) {
      return new Response(JSON.stringify({ error: "form_source_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify source belongs to org
    const { data: srcRow } = await supabase
      .from("form_sources")
      .select("id, org_id")
      .eq("id", formSourceId)
      .maybeSingle();
    if (!srcRow || (srcRow as any).org_id !== orgId) {
      return new Response(JSON.stringify({ error: "Form source not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update source meta
    await supabase
      .from("form_sources")
      .update({
        source_value: sourceValue,
        match_sender: matchSender,
        auto_tag_ids: tagIds,
      })
      .eq("id", formSourceId);

    let saved = 0;
    for (const m of mappings) {
      const label = (m.external_label || "").trim();
      const field = m.eventquo_field;
      if (!label || !field || !VALID_FIELDS.has(field)) continue;

      const { error } = await supabase
        .from("field_mappings")
        .upsert(
          {
            org_id: orgId,
            form_source_id: formSourceId,
            external_label: label,
            eventquo_field: field,
          },
          { onConflict: "form_source_id,external_label" },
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
