import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-api-key",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "Missing x-api-key header" }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // Validate API key and get org_id
  const { data: keyRow, error: keyErr } = await supabaseAdmin
    .from("webhook_keys")
    .select("org_id")
    .eq("api_key", apiKey)
    .eq("is_active", true)
    .limit(1);

  if (keyErr || !keyRow || keyRow.length === 0) {
    return new Response(
      JSON.stringify({ error: "Invalid or inactive API key" }),
      { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const orgId = keyRow[0].org_id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON body" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Validate required fields
  const firstName = typeof body.first_name === "string" ? body.first_name.trim() : "";
  if (!firstName) {
    return new Response(
      JSON.stringify({ error: "first_name is required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const lastName = typeof body.last_name === "string" ? body.last_name.trim() : null;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : null;
  const phone = typeof body.phone === "string" ? body.phone.trim() : null;
  const source = typeof body.source === "string" ? body.source.trim() : "webhook";
  const notes = typeof body.notes === "string" ? body.notes.trim() : null;
  const companyName = typeof body.company_name === "string" ? body.company_name.trim() : null;
  const location = typeof body.location === "string" ? body.location.trim() : null;
  const address = typeof body.address === "string" ? body.address.trim() : null;

  // Check for duplicate by email within the same org
  if (email) {
    const { data: existing } = await supabaseAdmin
      .from("clients")
      .select("id")
      .eq("org_id", orgId)
      .eq("email", email)
      .limit(1);

    if (existing && existing.length > 0) {
      return new Response(
        JSON.stringify({
          error: "A contact with this email already exists",
          existing_id: existing[0].id,
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  const { data: newClient, error: insertErr } = await supabaseAdmin
    .from("clients")
    .insert({
      org_id: orgId,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      source,
      notes,
      company_name: companyName,
      location,
      address,
      client_type: "lead",
    })
    .select("id, first_name, last_name, email")
    .single();

  if (insertErr) {
    console.error("Insert error:", insertErr);
    return new Response(
      JSON.stringify({ error: "Failed to create lead", detail: insertErr.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  return new Response(
    JSON.stringify({ success: true, lead: newClient }),
    { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
