// Inbound email webhook for "Use Your Own Form".
// Accepts a generic JSON payload (Postmark / Mailgun / SendGrid Inbound Parse compatible)
// or a simple test payload from the UI. Parses the email body for `Label: Value` lines,
// matches them against per-org field mappings, creates a contact, and logs a form submission.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface ParsedFields {
  [key: string]: string;
}

const VALID_FIELDS = new Set([
  "first_name",
  "last_name",
  "email",
  "phone",
  "event_date",
  "event_type",
  "notes",
  "company_name",
  "location",
]);

/** Extract the inbound ID prefix from any of the recipient address shapes various providers send. */
function extractInboundId(payload: any): string | null {
  // Try common provider fields
  const candidates: string[] = [];
  if (typeof payload?.To === "string") candidates.push(payload.To);
  if (typeof payload?.to === "string") candidates.push(payload.to);
  if (typeof payload?.recipient === "string") candidates.push(payload.recipient);
  if (Array.isArray(payload?.envelope?.to)) candidates.push(...payload.envelope.to);
  if (Array.isArray(payload?.ToFull)) {
    for (const e of payload.ToFull) {
      if (e?.Email) candidates.push(e.Email);
    }
  }
  // Fallback: explicit inbound_id field for testing
  if (typeof payload?.inbound_id === "string") return payload.inbound_id.toLowerCase();

  for (const raw of candidates) {
    // Match "<6-char id>@leads.eventquo.com" or angle-bracket form
    const m = raw.match(/([a-z0-9]{6})@leads\.eventquo\.com/i);
    if (m) return m[1].toLowerCase();
  }
  return null;
}

/** Pull plain text body from various provider shapes. */
function extractBody(payload: any): string {
  return (
    payload?.TextBody ||
    payload?.text ||
    payload?.body_plain ||
    payload?.body ||
    payload?.HtmlBody?.replace(/<[^>]+>/g, "\n") ||
    payload?.html?.replace(/<[^>]+>/g, "\n") ||
    ""
  );
}

function extractSender(payload: any): string | null {
  return (
    payload?.From ||
    payload?.from ||
    payload?.sender ||
    payload?.FromFull?.Email ||
    null
  );
}

/** Parse "Label: Value" lines from a body. Multi-line values terminated by next "Label:" line. */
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
    // A "label" is letters/digits/underscores/spaces followed by a colon
    const m = line.match(/^\s*([A-Za-z0-9_ \-]{1,60})\s*:\s*(.*)$/);
    if (m) {
      flush();
      currentKey = m[1].trim();
      currentVal = [m[2]];
    } else if (currentKey) {
      currentVal.push(line);
    }
  }
  flush();
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const inboundId = extractInboundId(payload);
  if (!inboundId) {
    return new Response(
      JSON.stringify({ error: "Could not determine inbound ID from recipient" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Look up org
  const { data: orgIdData, error: orgErr } = await supabase.rpc("get_org_by_inbound_id", {
    _inbound_id: inboundId,
  });
  if (orgErr || !orgIdData) {
    return new Response(JSON.stringify({ error: "Unknown inbound address" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const orgId = orgIdData as string;

  // Parse body up front (needed for both sample capture and contact creation)
  const body = extractBody(payload);
  const parsed = parseBodyFields(body);
  const sender = extractSender(payload);
  const subject: string | null =
    payload?.Subject ?? payload?.subject ?? null;

  // Check if a "Start Sync" listening window is active for this org.
  // If so, capture this submission as a sample for the mapping wizard
  // instead of creating a contact (so the user isn't surprised by a half-mapped record).
  const { data: pendingRow } = await supabase
    .from("pending_form_samples")
    .select("id")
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

  // Load field mappings
  const { data: mappings } = await supabase
    .from("field_mappings")
    .select("external_label, eventquo_field")
    .eq("org_id", orgId);

  const mapByLabelLower = new Map<string, string>();
  for (const m of mappings || []) {
    mapByLabelLower.set(m.external_label.toLowerCase().trim(), m.eventquo_field);
  }

  // Build contact data using mappings
  const contactData: Record<string, string> = {};
  const rawData: Record<string, string> = {};
  for (const [rawLabel, rawValue] of Object.entries(parsed)) {
    rawData[rawLabel] = rawValue;
    const eqField = mapByLabelLower.get(rawLabel.toLowerCase().trim());
    if (eqField && VALID_FIELDS.has(eqField)) {
      contactData[eqField] = rawValue;
    }
  }

  if (!contactData.email && !contactData.first_name && !contactData.last_name) {
    // Auto-create a pending sample so the user can map it later
    if (Object.keys(parsed).length > 0) {
      await supabase.from("pending_form_samples").insert({
        org_id: orgId,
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

  // Create contact
  const sender = extractSender(payload);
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
      source: "external_form",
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

  // Find or create a synthetic "External Email" form to anchor the submission
  let formId: string | null = null;
  const { data: existingForm } = await supabase
    .from("forms")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", "External Email Gateway")
    .maybeSingle();

  if (existingForm) {
    formId = existingForm.id;
  } else {
    const { data: createdForm } = await supabase
      .from("forms")
      .insert({
        org_id: orgId,
        name: "External Email Gateway",
        description: "Leads received via your unique inbound email address",
        form_type: "external",
        is_active: true,
        fields: [],
      })
      .select("id")
      .single();
    formId = createdForm?.id ?? null;
  }

  // Log submission
  if (formId) {
    await supabase.from("form_submissions").insert({
      form_id: formId,
      data: { ...rawData, _mapped: contactData },
      client_id: contact.id,
      source: "external",
      external_source_email: sender,
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      contact_id: contact.id,
      mapped_fields: Object.keys(contactData),
      unmapped_labels: Object.keys(parsed).filter(
        (l) => !mapByLabelLower.has(l.toLowerCase().trim()),
      ),
    }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
