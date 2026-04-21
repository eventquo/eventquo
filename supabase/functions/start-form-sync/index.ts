// Starts a "listening" window for the org, capturing the next inbound submission as a sample.
// Optionally tied to a specific form_source (e.g. "Wedding Wire").
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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

    // Service-role client for the rest (bypasses RLS)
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

    const body = await req.json().catch(() => ({}));
    let formSourceId: string | null = body?.form_source_id ?? null;
    const newSourceName: string | null = body?.new_source_name?.toString().trim() || null;

    // If asked to create a new source on the fly, do it first.
    if (!formSourceId && newSourceName) {
      const { data: created, error: createErr } = await supabase
        .from("form_sources")
        .insert({ org_id: orgId, name: newSourceName })
        .select("id")
        .single();
      if (createErr) {
        // If the name already exists, find it
        const { data: existing } = await supabase
          .from("form_sources")
          .select("id")
          .eq("org_id", orgId)
          .eq("name", newSourceName)
          .maybeSingle();
        if (existing) formSourceId = (existing as any).id;
        else throw createErr;
      } else {
        formSourceId = (created as any).id;
      }
    }

    // Fall back to default source if still none
    if (!formSourceId) {
      const { data: def } = await supabase
        .from("form_sources")
        .select("id")
        .eq("org_id", orgId)
        .eq("is_default", true)
        .maybeSingle();
      if (def) formSourceId = (def as any).id;
      else {
        // Create a default one if missing
        const { data: created } = await supabase
          .from("form_sources")
          .insert({ org_id: orgId, name: "Default", source_value: "external_form", is_default: true })
          .select("id")
          .single();
        formSourceId = (created as any)?.id ?? null;
      }
    }

    // Discard prior pending samples for this source
    await supabase
      .from("pending_form_samples")
      .update({ status: "discarded" })
      .eq("org_id", orgId)
      .in("status", ["pending", "captured"]);

    const { data: inserted, error: insErr } = await supabase
      .from("pending_form_samples")
      .insert({ org_id: orgId, status: "pending", raw_data: {}, form_source_id: formSourceId })
      .select()
      .single();

    if (insErr) throw insErr;

    return new Response(
      JSON.stringify({ ok: true, sample_id: (inserted as any).id, form_source_id: formSourceId }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e.message || "Failed to start sync" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
