import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const url = new URL(req.url);

  // GET = serve form HTML (standalone page or embed)
  if (req.method === "GET") {
    const isEmbed = url.searchParams.get("embed") === "1";
    const formId = url.searchParams.get("form_id");
    if (!formId) {
      return new Response("Missing form_id", { status: 400, headers: corsHeaders });
    }

    const { data: form, error } = await supabase
      .from("forms")
      .select("*")
      .eq("id", formId)
      .eq("is_active", true)
      .single();

    if (error || !form) {
      return new Response("<p>Form not found or inactive.</p>", {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "text/html" },
      });
    }

    const fields = (form.fields as any[]) || [];
    const submitUrl = `${supabaseUrl}/functions/v1/submit-form`;

    const fieldInputs = fields
      .map((f: any) => {
        const req = f.required ? "required" : "";
        const label = `<label style="display:block;font-size:14px;font-weight:500;margin-bottom:4px;color:#333;">${f.label}${f.required ? ' <span style="color:#e53e3e;">*</span>' : ""}</label>`;
        if (f.type === "textarea") {
          return `<div style="margin-bottom:16px;">${label}<textarea name="${f.id}" placeholder="${f.placeholder || ""}" ${req} style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;font-family:inherit;min-height:80px;box-sizing:border-box;resize:vertical;"></textarea></div>`;
        }
        return `<div style="margin-bottom:16px;">${label}<input type="${f.type}" name="${f.id}" placeholder="${f.placeholder || ""}" ${req} style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;font-family:inherit;box-sizing:border-box;" /></div>`;
      })
      .join("\n");

    const standaloneWrapper = (inner: string) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${form.name}</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f5f3ef;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:40px 20px;}
.card{background:#fff;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,0.08);max-width:480px;width:100%;padding:40px;}
.card h1{font-size:22px;font-weight:600;color:#1a2238;margin-bottom:4px;}.card p.desc{font-size:14px;color:#666;margin-bottom:24px;}
#success{display:none;text-align:center;padding:40px 20px;}#success h2{font-size:24px;color:#333;margin-bottom:8px;}#success p{color:#666;font-size:14px;}</style></head>
<body><div class="card">
<h1>${form.name}</h1>
${form.description ? `<p class="desc">${form.description}</p>` : '<div style="margin-bottom:24px;"></div>'}
${inner}
</div></body></html>`;

    const embedWrapper = (inner: string) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;background:transparent;}
#success{display:none;text-align:center;padding:40px 20px;}#success h2{font-size:20px;color:#333;margin-bottom:8px;}#success p{color:#666;font-size:14px;}</style></head>
<body>${inner}</body></html>`;

    const formInner = `
<form id="form" action="${submitUrl}" method="POST">
  <input type="hidden" name="form_id" value="${form.id}" />
  ${fieldInputs}
  <button type="submit" style="width:100%;padding:12px;background:${form.brand_color};color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;">${form.submit_button_text}</button>
</form>
<div id="success"><h2>✓</h2><p>${form.success_message}</p></div>
<script>
document.getElementById('form').addEventListener('submit', async function(e) {
  e.preventDefault();
  const fd = new FormData(this);
  const body = {};
  fd.forEach((v,k) => body[k] = v);
  try {
    const res = await fetch('${submitUrl}', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (res.ok) {
      document.getElementById('form').style.display='none';
      document.getElementById('success').style.display='block';
    } else { alert('Something went wrong. Please try again.'); }
  } catch(err) { alert('Something went wrong. Please try again.'); }
});
</script>`;

    const html = isEmbed ? embedWrapper(formInner) : standaloneWrapper(formInner);

    return new Response(html, {
      headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" },
    });
  }

  // POST = handle submission
  if (req.method === "POST") {
    let body: Record<string, any>;
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await req.json();
    } else {
      const formData = await req.formData();
      body = Object.fromEntries(formData.entries());
    }

    const formId = body.form_id;
    if (!formId) {
      return new Response(JSON.stringify({ error: "Missing form_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch form config
    const { data: form, error: formErr } = await supabase
      .from("forms")
      .select("*")
      .eq("id", formId)
      .eq("is_active", true)
      .single();

    if (formErr || !form) {
      return new Response(JSON.stringify({ error: "Form not found or inactive" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fields = (form.fields as any[]) || [];
    const { form_id: _, ...submissionData } = body;

    // Extract known contact fields by label
    let firstName = "";
    let lastName = "";
    let email = "";
    let phone = "";
    let message = "";

    for (const field of fields) {
      const val = submissionData[field.id]?.toString().trim() || "";
      const lbl = field.label.toLowerCase();
      if (lbl.includes("first") && lbl.includes("name")) firstName = val;
      else if (lbl.includes("last") && lbl.includes("name")) lastName = val;
      else if (lbl.includes("email") || field.type === "email") email = val;
      else if (lbl.includes("phone") || field.type === "tel") phone = val;
      else if (lbl.includes("message") || field.type === "textarea") message = val;
    }

    // Create or find contact
    let clientId: string | null = null;
    if (email || (firstName && lastName)) {
      // Check if contact exists by email in this org
      if (email) {
        const { data: existing } = await supabase
          .from("clients")
          .select("id")
          .eq("org_id", form.org_id)
          .eq("email", email)
          .maybeSingle();

        if (existing) {
          clientId = existing.id;
        }
      }

      if (!clientId) {
        const { data: newClient } = await supabase
          .from("clients")
          .insert({
            first_name: firstName || "Unknown",
            last_name: lastName || "Lead",
            email: email || null,
            phone: phone || null,
            notes: message ? `Form submission: ${message}` : `Submitted via form: ${form.name}`,
            org_id: form.org_id,
            client_type: "lead",
          })
          .select("id")
          .single();

        clientId = newClient?.id || null;
      }
    }

    // Store submission
    await supabase.from("form_submissions").insert({
      form_id: formId,
      data: submissionData,
      client_id: clientId,
    });

    return new Response(JSON.stringify({ success: true, client_id: clientId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response("Method not allowed", { status: 405, headers: corsHeaders });
});
