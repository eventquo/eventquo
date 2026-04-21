// Inbound email webhook for "Use Your Own Form".
// Accepts payloads from:
//  - Cloudflare Email Worker (eventquo-inbound-email) — preferred path
//  - Postmark / Mailgun / SendGrid Inbound Parse — fallback shapes
//  - Simple test payload from the UI
// Routes the email to the correct Form Source based on the sender, applies that
// source's field mappings, sets the contact's `source`, and auto-applies tags.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-eq-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface ParsedFields { [key: string]: string }

const VALID_FIELDS = new Set([
  "first_name", "last_name", "email", "phone", "event_date",
  "event_type", "notes", "company_name", "location",
]);

function extractInboundId(payload: any): string | null {
  const candidates: string[] = [];
  // Cloudflare Worker normalized shape
  if (typeof payload?.to === "string") candidates.push(payload.to);
  // Postmark / generic
  if (typeof payload?.To === "string") candidates.push(payload.To);
  if (typeof payload?.recipient === "string") candidates.push(payload.recipient);
  if (Array.isArray(payload?.envelope?.to)) candidates.push(...payload.envelope.to);
  if (typeof payload?.envelope?.to === "string") candidates.push(payload.envelope.to);
  if (Array.isArray(payload?.ToFull)) {
    for (const e of payload.ToFull) if (e?.Email) candidates.push(e.Email);
  }
  // Cloudflare headers.to
  if (typeof payload?.headers?.to === "string") candidates.push(payload.headers.to);
  if (typeof payload?.inbound_id === "string") return payload.inbound_id.toLowerCase();

  for (const raw of candidates) {
    const m = raw.match(/([a-z0-9]{6})@leads\.eventquo\.com/i);
    if (m) return m[1].toLowerCase();
  }
  // Wildcard fallback: take the local-part prefix before any "-" or "+" if it's >= 6 chars
  for (const raw of candidates) {
    const m = raw.match(/([a-z0-9]+)[@+\-]/i);
    if (m && m[1].length >= 6) return m[1].slice(0, 6).toLowerCase();
  }
  return null;
}

function extractBody(payload: any): string {
  return (
    payload?.text ||
    payload?.TextBody ||
    payload?.body_plain ||
    payload?.body ||
    payload?.plain ||
    payload?.html?.replace(/<[^>]+>/g, "\n") ||
    payload?.HtmlBody?.replace(/<[^>]+>/g, "\n") ||
    ""
  );
}

function extractSender(payload: any): string | null {
  return (
    payload?.from ||
    payload?.From ||
    payload?.sender ||
    payload?.FromFull?.Email ||
    payload?.headers?.from ||
    null
  );
}

function parseBodyFields(body: string): ParsedFields {
  const out: ParsedFields = {};
  const lines = body.split(/\r?\n/);
  let currentKey: string | null = null;
  let currentVal: string[] = [];
  const flush = () => {
    if (currentKey) {
      const v = currentVal.join("\n").trim();
      if (v) out[currentKey] = v;
    }
  };
  for (const line of lines) {
    const m = line.match(/^\s*([A-Za-z0-9_ \-]{1,60})\s*:\s*(.*)$/);
    if (m) { flush(); currentKey = m[1].trim(); currentVal = [m[2]]; }
    else if (currentKey) currentVal.push(line);
  }
  flush();
  return out;
}

function pickSourceForSender(sources: any[], sender: string | null): any | null {
  if (!sender) return null;
  const senderLower = sender.toLowerCase();
  const emailMatch = senderLower.match(/<([^>]+)>/);
  const senderEmail = (emailMatch ? emailMatch[1] : senderLower).trim();
  const senderDomain = senderEmail.split("@").pop() || "";

  for (const s of sources) {
    const pat = (s.match_sender || "").trim().toLowerCase().replace(/^@/, "");
    if (!pat) continue;
    if (senderEmail === pat) return s;
    if (senderEmail.endsWith("@" + pat)) return s;
    if (senderDomain === pat) return s;
    if (senderDomain.endsWith("." + pat)) return s;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Defense-in-depth: shared-secret check (only enforced when env var is set,
  // so the UI test path and existing Postmark/Mailgun integrations keep working
  // until you fully cut over to the Cloudflare Worker).
  const expectedSecret = Deno.env.get("INBOUND_SHARED_SECRET");
  if (expectedSecret) {
    const provided = req.headers.get("x-eq-secret");
    // Allow either header match OR a payload-level secret (some forwarders
    // can't add custom headers); the Cloudflare Worker we provide uses the header.
    let payloadSecret: string | null = null;
    try {
      const cloned = req.clone();
      const peek = await cloned.json();
      if (typeof peek?._secret === "string") payloadSecret = peek._secret;
    } catch { /* ignore */ }

    if (provided !== expectedSecret && payloadSecret !== expectedSecret) {
      // Soft-allow legacy/unauth paths: only block if header is explicitly wrong.
      // If neither is present, fall through (back-compat). If one is present and wrong, reject.
      if (provided || payloadSecret) {
        return new Response(JSON.stringify({ error: "Invalid secret" }), {
          status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
  }

  let payload: any;
  try { payload = await req.json(); }
  catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const inboundId = extractInboundId(payload);
  if (!inboundId) {
    return new Response(JSON.stringify({ error: "Could not determine inbound ID from recipient" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: orgIdData, error: orgErr } = await supabase.rpc("get_org_by_inbound_id", {
    _inbound_id: inboundId,
  });
  if (orgErr || !orgIdData) {
    return new Response(JSON.stringify({ error: "Unknown inbound address" }), {
      status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const orgId = orgIdData as string;

  const body = extractBody(payload);
  const parsed = parseBodyFields(body);
  const sender = extractSender(payload);
  const subject: string | null =
    payload?.subject ?? payload?.Subject ?? payload?.headers?.subject ?? null;

  // Sample-capture path (Start Sync window)
  const { data: pendingRow } = await supabase
    .from("pending_form_samples")
    .select("id, form_source_id")
    .eq("org_id", orgId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (pendingRow && Object.keys(parsed).length > 0) {
    await supabase
      .from("pending_form_samples")
      .update({
        raw_data: parsed,
        sender,
        subject,
        status: "captured",
        detected_at: new Date().toISOString(),
      })
      .eq("id", (pendingRow as any).id);

    return new Response(
      JSON.stringify({ ok: true, mode: "sample_captured", labels: Object.keys(parsed) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const { data: sources } = await supabase
    .from("form_sources")
    .select("id, name, source_value, match_sender, auto_tag_ids, is_default")
    .eq("org_id", orgId);

  let activeSource: any =
    pickSourceForSender(sources || [], sender) ||
    (sources || []).find((s: any) => s.is_default) ||
    (sources || [])[0] ||
    null;

  let mappingsQuery = supabase
    .from("field_mappings")
    .select("external_label, eventquo_field, form_source_id")
    .eq("org_id", orgId);
  if (activeSource?.id) {
    mappingsQuery = mappingsQuery.eq("form_source_id", activeSource.id);
  }
  const { data: mappings } = await mappingsQuery;

  const mapByLabelLower = new Map<string, string>();
  for (const m of mappings || []) {
    mapByLabelLower.set(m.external_label.toLowerCase().trim(), m.eventquo_field);
  }

  const contactData: Record<string, string> = {};
  const rawData: Record<string, string> = {};
  for (const [rawLabel, rawValue] of Object.entries(parsed)) {
    rawData[rawLabel] = rawValue;
    const eqField = mapByLabelLower.get(rawLabel.toLowerCase().trim());
    if (eqField && VALID_FIELDS.has(eqField)) contactData[eqField] = rawValue;
  }

  if (!contactData.email && !contactData.first_name && !contactData.last_name) {
    if (Object.keys(parsed).length > 0) {
      await supabase.from("pending_form_samples").insert({
        org_id: orgId,
        form_source_id: activeSource?.id ?? null,
        raw_data: parsed,
        sender,
        subject,
        status: "captured",
        detected_at: new Date().toISOString(),
      });
    }
    return new Response(
      JSON.stringify({
        error: "No mappable fields found in email body",
        parsed_labels: Object.keys(parsed),
        hint: "Sample saved — map the labels in EventQuo > Forms > Use Your Own Form",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const sourceLabel: string =
    activeSource?.source_value ||
    activeSource?.name ||
    "external_form";

  const { data: contact, error: contactErr } = await supabase
    .from("clients")
    .insert({
      org_id: orgId,
      first_name: contactData.first_name || "Lead",
      last_name: contactData.last_name || null,
      email: contactData.email || null,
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
    const tagRows = autoTagIds.map((tag_id) => ({ client_id: contact.id, tag_id }));
    await supabase.from("contact_tags").insert(tagRows);
  }

  const formName = activeSource?.name
    ? `External: ${activeSource.name}`
    : "External Email Gateway";

  let formId: string | null = null;
  const { data: existingForm } = await supabase
    .from("forms")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", formName)
    .maybeSingle();

  if (existingForm) formId = existingForm.id;
  else {
    const { data: createdForm } = await supabase
      .from("forms")
      .insert({
        org_id: orgId,
        name: formName,
        description: "Leads received via your unique inbound email address",
        form_type: "external",
        is_active: true,
        fields: [],
      })
      .select("id")
      .single();
    formId = createdForm?.id ?? null;
  }

  if (formId) {
    await supabase.from("form_submissions").insert({
      form_id: formId,
      data: { ...rawData, _mapped: contactData, _form_source: activeSource?.name ?? null },
      client_id: contact.id,
      source: "external",
      external_source_email: sender,
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      contact_id: contact.id,
      form_source: activeSource?.name ?? null,
      mapped_fields: Object.keys(contactData),
      applied_tags: autoTagIds.length,
      unmapped_labels: Object.keys(parsed).filter(
        (l) => !mapByLabelLower.has(l.toLowerCase().trim()),
      ),
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
