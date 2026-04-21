// Universal webhook intake for "Use Your Own Form".
// Accepts form submissions from any external form provider (Jotform, Typeform,
// Google Forms, Tally, Zapier, etc.) via POST + x-api-key header.
//
// Behavior matches inbound-email:
// - If a Start Sync window is active for this org's form source, the payload
//   is captured as a sample for label mapping (no contact created yet).
// - Otherwise, field mappings are applied, the contact is created, auto-tags
//   are applied, and a synthetic form_submission is recorded.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-api-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VALID_FIELDS = new Set([
  "first_name", "last_name", "email", "phone", "event_date",
  "event_type", "notes", "company_name", "location",
]);

// Strip Jotform/Typeform/Zapier wrapper objects to get a flat label→value map.
function flatten(payload: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!payload || typeof payload !== "object") return out;

  // Jotform: rawRequest can be JSON string of fields
  if (typeof payload.rawRequest === "string") {
    try {
      const inner = JSON.parse(payload.rawRequest);
      Object.assign(out, flatten(inner));
    } catch { /* ignore */ }
  }

  // Typeform style: form_response.answers[]
  if (payload.form_response?.answers && Array.isArray(payload.form_response.answers)) {
    for (const a of payload.form_response.answers) {
      const label = a.field?.title || a.field?.ref || a.field?.id || "field";
      const value =
        a.text ?? a.email ?? a.phone_number ?? a.url ?? a.choice?.label ??
        a.number ?? a.boolean ?? a.date ?? "";
      if (value !== "" && value != null) out[label] = String(value);
    }
  }

  // Generic: walk top-level keys, stringifying primitives
  for (const [k, v] of Object.entries(payload)) {
    if (k === "rawRequest" || k === "form_response") continue;
    if (v == null) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[k] = String(v);
    } else if (Array.isArray(v)) {
      out[k] = v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
    } else if (typeof v === "object") {
      // One level of nesting (Jotform "q3_name": {first, last})
      for (const [ck, cv] of Object.entries(v as any)) {
        if (cv == null) continue;
        if (typeof cv === "string" || typeof cv === "number" || typeof cv === "boolean") {
          out[`${k}_${ck}`] = String(cv);
        }
      }
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Accept API key from header (preferred) OR query param ?key=...
  // Many form builders (Jotform's basic webhook, Google Forms, etc.) cannot
  // send custom headers, so we also accept the key in the URL.
  const url = new URL(req.url);
  const apiKey =
    req.headers.get("x-api-key") ||
    url.searchParams.get("key") ||
    url.searchParams.get("api_key");

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "Missing API key. Send as 'x-api-key' header or '?key=' query param." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Validate API key → get org_id and (optional) form_source_id
  const { data: keyRow } = await supabase
    .from("webhook_keys")
    .select("org_id, form_source_id, is_active")
    .eq("api_key", apiKey)
    .maybeSingle();

  if (!keyRow || !(keyRow as any).is_active) {
    return new Response(JSON.stringify({ error: "Invalid or inactive API key" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const orgId = (keyRow as any).org_id as string;
  let formSourceId: string | null = (keyRow as any).form_source_id ?? null;

  // Allow override via query param ?source=<form_source_id> or body.form_source_name
  const querySource = url.searchParams.get("source");
  if (querySource) formSourceId = querySource;

  // Parse body — accept JSON, form-urlencoded (Jotform default), or multipart
  let payload: any = {};
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  try {
    if (contentType.includes("application/json")) {
      payload = await req.json();
    } else if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await req.formData();
      const obj: Record<string, any> = {};
      for (const [k, v] of form.entries()) obj[k] = typeof v === "string" ? v : v.name;
      payload = obj;
    } else {
      // Fallback: try JSON, then form
      const text = await req.text();
      try { payload = JSON.parse(text); }
      catch {
        const params = new URLSearchParams(text);
        const obj: Record<string, string> = {};
        for (const [k, v] of params.entries()) obj[k] = v;
        payload = obj;
      }
    }
  } catch (e) {
    return new Response(
      JSON.stringify({ error: "Could not parse request body", details: String(e) }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // Strip routing/meta fields from the flatten output
  const { form_source_id: bodyFsId, form_source_name, ...formPayload } = payload || {};
  if (!formSourceId && bodyFsId) formSourceId = bodyFsId;

  const parsed = flatten(formPayload);

  // Resolve form source by name if needed
  if (!formSourceId && form_source_name) {
    const { data: fs } = await supabase
      .from("form_sources")
      .select("id")
      .eq("org_id", orgId)
      .ilike("name", String(form_source_name))
      .maybeSingle();
    if (fs) formSourceId = (fs as any).id;
  }

  // Sample-capture path (Start Sync listening window for this source)
  let pendingQuery = supabase
    .from("pending_form_samples")
    .select("id, form_source_id")
    .eq("org_id", orgId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1);
  if (formSourceId) pendingQuery = pendingQuery.eq("form_source_id", formSourceId);
  const { data: pendingRow } = await pendingQuery.maybeSingle();

  if (pendingRow && Object.keys(parsed).length > 0) {
    await supabase
      .from("pending_form_samples")
      .update({
        raw_data: parsed,
        sender: "webhook",
        subject: null,
        status: "captured",
        source_type: "webhook",
        detected_at: new Date().toISOString(),
      })
      .eq("id", (pendingRow as any).id);

    return new Response(
      JSON.stringify({ ok: true, mode: "sample_captured", labels: Object.keys(parsed) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // Load active source + its mappings
  let activeSource: any = null;
  if (formSourceId) {
    const { data } = await supabase
      .from("form_sources")
      .select("id, name, source_value, auto_tag_ids, is_default")
      .eq("id", formSourceId)
      .maybeSingle();
    activeSource = data;
  }
  if (!activeSource) {
    const { data } = await supabase
      .from("form_sources")
      .select("id, name, source_value, auto_tag_ids, is_default")
      .eq("org_id", orgId)
      .order("is_default", { ascending: false })
      .limit(1)
      .maybeSingle();
    activeSource = data;
  }

  let mappingsQuery = supabase
    .from("field_mappings")
    .select("external_label, eventquo_field")
    .eq("org_id", orgId);
  if (activeSource?.id) mappingsQuery = mappingsQuery.eq("form_source_id", activeSource.id);
  const { data: mappings } = await mappingsQuery;

  const mapByLabel = new Map<string, string>();
  for (const m of mappings || []) {
    mapByLabel.set((m as any).external_label.toLowerCase().trim(), (m as any).eventquo_field);
  }

  const contactData: Record<string, string> = {};
  const rawData: Record<string, string> = {};
  for (const [label, val] of Object.entries(parsed)) {
    rawData[label] = val;
    const eqField = mapByLabel.get(label.toLowerCase().trim()) ||
                    // Direct field-name match (webhook sends first_name/email etc)
                    (VALID_FIELDS.has(label.toLowerCase()) ? label.toLowerCase() : null);
    if (eqField && VALID_FIELDS.has(eqField)) contactData[eqField] = val;
  }

  // No mapping at all → save as sample so user can map next
  if (!contactData.email && !contactData.first_name && !contactData.last_name) {
    if (Object.keys(parsed).length > 0) {
      await supabase.from("pending_form_samples").insert({
        org_id: orgId,
        form_source_id: activeSource?.id ?? null,
        raw_data: parsed,
        sender: "webhook",
        status: "captured",
        source_type: "webhook",
        detected_at: new Date().toISOString(),
      });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        mode: "saved_as_sample",
        message: "No mapped fields found. Sample saved — map labels in EventQuo.",
        parsed_labels: Object.keys(parsed),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const sourceLabel = activeSource?.source_value || activeSource?.name || "webhook";

  // Dedupe by email within org
  if (contactData.email) {
    const { data: existing } = await supabase
      .from("clients")
      .select("id")
      .eq("org_id", orgId)
      .eq("email", contactData.email.toLowerCase())
      .limit(1);
    if (existing && existing.length > 0) {
      return new Response(
        JSON.stringify({ ok: true, duplicate: true, existing_id: existing[0].id }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
  }

  const { data: contact, error: contactErr } = await supabase
    .from("clients")
    .insert({
      org_id: orgId,
      first_name: contactData.first_name || "Lead",
      last_name: contactData.last_name || null,
      email: contactData.email?.toLowerCase() || null,
      phone: contactData.phone || null,
      company_name: contactData.company_name || null,
      location: contactData.location || null,
      notes: contactData.notes || null,
      source: sourceLabel,
      client_type: "lead",
    })
    .select()
    .single();

  if (contactErr) {
    return new Response(
      JSON.stringify({ error: "Failed to create contact", details: contactErr.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const autoTagIds: string[] = Array.isArray(activeSource?.auto_tag_ids) ? activeSource.auto_tag_ids : [];
  if (autoTagIds.length > 0) {
    await supabase.from("contact_tags").insert(
      autoTagIds.map((tag_id) => ({ client_id: contact.id, tag_id }))
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      contact_id: contact.id,
      form_source: activeSource?.name ?? null,
      mapped_fields: Object.keys(contactData),
      applied_tags: autoTagIds.length,
    }),
    { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
