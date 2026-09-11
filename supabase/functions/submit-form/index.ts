import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidCssColor(s: string): boolean {
  return /^#[0-9a-fA-F]{3,8}$/.test(s) || /^(rgb|hsl)a?\([^)]+\)$/.test(s);
}

interface ContactMapping {
  type: "standard" | "custom";
  key: string;
}

interface FormFieldDef {
  id: string;
  label: string;
  type: string;
  contact_mapping?: ContactMapping;
}

/** Extract all input fields from a v2 schema or legacy array */
function extractFields(fields: any): FormFieldDef[] {
  if (Array.isArray(fields)) return fields;
  if (fields?.version === 2 && Array.isArray(fields.rows)) {
    return fields.rows.flatMap((r: any) => r.fields || []);
  }
  return [];
}

const STANDARD_COLUMNS = new Set([
  "first_name", "last_name", "email", "phone", "company_name",
  "source", "location", "notes", "website", "instagram",
  "facebook", "linkedin", "tiktok", "x_handle",
]);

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

    // Fetch org branding
    let org: any = null;
    if (form.org_id) {
      const { data: orgData } = await supabase
        .from("organizations")
        .select("name, logo_url, header_image_url, brand_color")
        .eq("id", form.org_id)
        .single();
      org = orgData;
    }

    const rawBrandColor = form.brand_color || org?.brand_color || "#c9a96e";
    const brandColor = isValidCssColor(rawBrandColor) ? rawBrandColor : "#c9a96e";
    const headerImage = org?.header_image_url && /^https?:\/\//.test(org.header_image_url) ? escapeHtml(org.header_image_url) : "";
    const logoUrl = org?.logo_url && /^https?:\/\//.test(org.logo_url) ? escapeHtml(org.logo_url) : "";
    const orgName = escapeHtml(org?.name || "");

    const fields = extractFields(form.fields);
    const submitUrl = `${supabaseUrl}/functions/v1/submit-form`;

    const fieldInputs = fields
      .filter((f: any) => !["heading", "paragraph", "divider"].includes(f.type))
      .map((f: any) => {
        const req = f.required ? "required" : "";
        const safeLabel = escapeHtml(f.label);
        const safePlaceholder = escapeHtml(f.placeholder || "");
        const safeId = escapeHtml(f.id);
        const safeType = escapeHtml(f.type || "text");
        const label = `<label style="display:block;font-size:14px;font-weight:500;margin-bottom:4px;color:#333;">${safeLabel}${f.required ? ' <span style="color:#e53e3e;">*</span>' : ""}</label>`;
        if (f.type === "textarea") {
          return `<div style="margin-bottom:16px;">${label}<textarea name="${safeId}" placeholder="${safePlaceholder}" ${req} style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;font-family:inherit;min-height:80px;box-sizing:border-box;resize:vertical;"></textarea></div>`;
        }
        if (f.type === "select" && Array.isArray(f.options)) {
          const opts = f.options.filter(Boolean).map((o: string) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join("");
          return `<div style="margin-bottom:16px;">${label}<select name="${safeId}" ${req} style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;font-family:inherit;box-sizing:border-box;background:#fff;"><option value="">Select…</option>${opts}</select></div>`;
        }
        return `<div style="margin-bottom:16px;">${label}<input type="${safeType}" name="${safeId}" placeholder="${safePlaceholder}" ${req} style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;font-size:14px;font-family:inherit;box-sizing:border-box;" /></div>`;
      })
      .join("\n");

    const headerHtml = headerImage
      ? `<div style="width:100%;height:200px;background:url('${headerImage}') center/cover no-repeat;border-radius:12px 12px 0 0;"></div>`
      : `<div style="width:100%;height:12px;background:${brandColor};border-radius:12px 12px 0 0;"></div>`;

    const logoHtml = logoUrl
      ? `<div style="margin-bottom:16px;"><img src="${logoUrl}" alt="${orgName}" style="max-height:48px;max-width:200px;object-fit:contain;" /></div>`
      : "";

    const standaloneWrapper = (inner: string) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(form.name)}${orgName ? ` — ${orgName}` : ""}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box;}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f0ebe4;min-height:100vh;display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;}
.wrapper{max-width:640px;width:100%;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);}
.card{background:#fff;padding:32px 36px 36px;}
.card h1{font-size:24px;font-weight:700;color:#1a2238;margin-bottom:6px;}
.card p.desc{font-size:15px;color:#555;margin-bottom:24px;line-height:1.5;}
.powered{text-align:center;padding:16px;font-size:11px;color:#999;background:#f9f7f4;}
#success{display:none;text-align:center;padding:48px 24px;}
#success .check{width:56px;height:56px;border-radius:50%;background:${brandColor};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:28px;margin-bottom:16px;}
#success h2{font-size:20px;color:#333;margin-bottom:8px;}#success p{color:#666;font-size:14px;line-height:1.5;}
</style></head>
<body>
<div class="wrapper">
${headerHtml}
<div class="card">
${logoHtml}
<h1>${escapeHtml(form.name)}</h1>
${form.description ? `<p class="desc">${escapeHtml(form.description)}</p>` : '<div style="margin-bottom:20px;"></div>'}
${inner}
</div>
</div>
</body></html>`;

    const embedWrapper = (inner: string) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;background:transparent;}
#success{display:none;text-align:center;padding:40px 20px;}#success h2{font-size:20px;color:#333;margin-bottom:8px;}#success p{color:#666;font-size:14px;}</style></head>
<body>${inner}</body></html>`;

    const formInner = `
<form id="form" action="${submitUrl}" method="POST">
  <input type="hidden" name="form_id" value="${form.id}" />
  ${fieldInputs}
  <button type="submit" style="width:100%;padding:12px;background:${brandColor};color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;transition:opacity 0.2s;" onmouseover="this.style.opacity='0.9'" onmouseout="this.style.opacity='1'">${escapeHtml(form.submit_button_text)}</button>
</form>
<div id="success"><div class="check">✓</div><h2>Submitted!</h2><p>${escapeHtml(form.success_message)}</p></div>
<script>
document.getElementById('form').addEventListener('submit', async function(e) {
  e.preventDefault();
  const btn = this.querySelector('button[type=submit]');
  btn.disabled = true; btn.textContent = 'Submitting...';
  const fd = new FormData(this);
  const body = {};
  fd.forEach((v,k) => body[k] = v);
  try {
    const res = await fetch('${submitUrl}', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (res.ok) {
      document.getElementById('form').style.display='none';
      document.getElementById('success').style.display='block';
    } else { alert('Something went wrong. Please try again.'); btn.disabled = false; btn.textContent = '${form.submit_button_text}'; }
  } catch(err) { alert('Something went wrong. Please try again.'); btn.disabled = false; btn.textContent = '${form.submit_button_text}'; }
});
</script>`;

    const html = isEmbed ? embedWrapper(formInner) : standaloneWrapper(formInner);

    return new Response(html, {
      headers: new Headers({
        ...corsHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "X-Frame-Options": "ALLOWALL",
        "Content-Security-Policy": "frame-ancestors *",
      }),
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

    const fields = extractFields(form.fields);
    const { form_id: _, client_id: requestedClientId, ...submissionData } = body;
    const isExternal = (form as any).form_type !== "internal";

    // ─── Build contact data from mappings ───
    const contactData: Record<string, string> = {};
    const customFieldValues: { custom_field_id: string; value: string }[] = [];

    // Check if any field has contact_mapping
    const hasMappings = fields.some((f: any) => f.contact_mapping);

    if (hasMappings) {
      // Use explicit mappings
      for (const field of fields) {
        const val = (submissionData[field.id] || "").toString().trim();
        if (!val || !field.contact_mapping) continue;

        if (field.contact_mapping.type === "standard" && STANDARD_COLUMNS.has(field.contact_mapping.key)) {
          contactData[field.contact_mapping.key] = val;
        } else if (field.contact_mapping.type === "custom") {
          customFieldValues.push({ custom_field_id: field.contact_mapping.key, value: val });
        }
      }
    } else {
      // Legacy: guess from labels
      for (const field of fields) {
        const val = (submissionData[field.id] || "").toString().trim();
        if (!val) continue;
        const lbl = field.label.toLowerCase();
        if (lbl.includes("first") && lbl.includes("name")) contactData.first_name = val;
        else if (lbl.includes("last") && lbl.includes("name")) contactData.last_name = val;
        else if (lbl.includes("email") || field.type === "email") contactData.email = val;
        else if (lbl.includes("phone") || field.type === "tel") contactData.phone = val;
        else if (lbl.includes("message") || field.type === "textarea") contactData.notes = val;
      }
    }

    // Only create/find contacts for external forms
    let clientId: string | null = null;
    if (isExternal && (contactData.email || contactData.first_name)) {
      // Check if contact exists by email in this org
      if (contactData.email) {
        const { data: existing } = await supabase
          .from("clients")
          .select("id")
          .eq("org_id", form.org_id)
          .eq("email", contactData.email)
          .maybeSingle();

        if (existing) {
          clientId = existing.id;
          // Update existing contact with any new mapped data
          const updatePayload: Record<string, any> = {};
          for (const [key, val] of Object.entries(contactData)) {
            if (key !== "email" && val && STANDARD_COLUMNS.has(key)) {
              updatePayload[key] = val;
            }
          }
          if (Object.keys(updatePayload).length > 0) {
            await supabase.from("clients").update(updatePayload).eq("id", clientId);
          }

          // Add form submission details as a note
          const noteLines: string[] = [];
          for (const field of fields) {
            if (["heading", "paragraph", "divider"].includes(field.type)) continue;
            const val = (submissionData[field.id] || "").toString().trim();
            if (val) noteLines.push(`${field.label}: ${val}`);
          }
          if (noteLines.length > 0) {
            // Get an admin user_id for this org to attribute the note
            const { data: adminRole } = await supabase
              .from("user_roles")
              .select("user_id")
              .eq("org_id", form.org_id)
              .eq("role", "admin")
              .limit(1)
              .maybeSingle();

            if (adminRole?.user_id) {
              await supabase.from("client_comments").insert({
                client_id: clientId,
                user_id: adminRole.user_id,
                comm_type: "note",
                subject: `Form submission: ${form.name}`,
                content: noteLines.join("\n"),
              });
            }
          }
        }
      }

      if (!clientId) {
        const insertPayload: Record<string, any> = {
          first_name: contactData.first_name || "Unknown",
          org_id: form.org_id,
          client_type: "lead",
        };
        // Map all standard fields
        for (const [key, val] of Object.entries(contactData)) {
          if (STANDARD_COLUMNS.has(key) && val) {
            insertPayload[key] = val;
          }
        }
        // If no notes from mapping, add default
        if (!insertPayload.notes) {
          insertPayload.notes = `Submitted via form: ${form.name}`;
        }

        const { data: newClient } = await supabase
          .from("clients")
          .insert(insertPayload)
          .select("id")
          .single();

        clientId = newClient?.id || null;
      }

      // Save custom field values
      if (clientId && customFieldValues.length > 0) {
        for (const cfv of customFieldValues) {
          await supabase
            .from("custom_field_values")
            .upsert(
              { custom_field_id: cfv.custom_field_id, entity_id: clientId, value: cfv.value },
              { onConflict: "custom_field_id,entity_id" }
            );
        }
      }
    }

    // For internal forms, use only a client record owned by the authenticated user.
    if (!isExternal) {
      const authHeader = req.headers.get("Authorization");
      if (authHeader?.startsWith("Bearer ")) {
        const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
        const anonClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
        });
        const token = authHeader.replace("Bearer ", "");
        const { data: claimsData } = await anonClient.auth.getClaims(token);
        if (claimsData?.claims?.sub) {
          let clientQuery = supabase
            .from("clients")
            .select("id")
            .eq("user_id", claimsData.claims.sub);
          if (typeof requestedClientId === "string" && requestedClientId) {
            clientQuery = clientQuery.eq("id", requestedClientId);
          }
          const { data: clientRecord } = await clientQuery.limit(1).maybeSingle();
          if (clientRecord) {
            clientId = clientRecord.id;
          }
        }
      }
      if (!clientId) {
        return new Response(JSON.stringify({ error: "No matching client record found" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Store submission
    await supabase.from("form_submissions").insert({
      form_id: formId,
      data: submissionData,
      client_id: clientId,
    });

    // Trigger flow processing
    if (form.org_id) {
      try {
        await fetch(`${supabaseUrl}/functions/v1/process-flows`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${serviceRoleKey}`,
          },
          body: JSON.stringify({ org_id: form.org_id }),
        });
      } catch (_) { /* ignore */ }
    }

    return new Response(JSON.stringify({ success: true, client_id: clientId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response("Method not allowed", { status: 405, headers: corsHeaders });
});
