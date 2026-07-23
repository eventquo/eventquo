// Sends a confirmation email to the staff member's email on file so they can
// confirm they want to take an open shift. verify_jwt=false — the caller only
// has org share token access; RPC has already validated it and returned the
// staff email + confirmation token, which we treat as authoritative here.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const APP_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

function esc(s: string | null | undefined): string {
  return (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "";
  try {
    return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  } catch { return d; }
}

function fmtTime(t: string | null | undefined): string {
  if (!t) return "";
  return t.slice(0, 5);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const {
      org_id, staff_name, staff_email,
      shift_title, shift_date, start_time, end_time,
      confirmation_token,
    } = body || {};

    if (!org_id || !staff_email || !confirmation_token) {
      return new Response(JSON.stringify({ error: "missing required fields" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: org } = await supabase
      .from("organizations")
      .select("name, logo_url, brand_color")
      .eq("id", org_id)
      .maybeSingle();

    const orgName = (org?.name as string) || "The team";
    const brand = (org?.brand_color as string) || "#131919";
    const logo = org?.logo_url as string | undefined;

    const confirmUrl = `${APP_URL}/shifts/confirm/${confirmation_token}`;
    const timeStr = start_time ? `${fmtTime(start_time)}${end_time ? " – " + fmtTime(end_time) : ""}` : "";
    const dateStr = fmtDate(shift_date);

    const headerBlock = logo
      ? `<img src="${esc(logo)}" alt="${esc(orgName)}" style="max-height:56px;max-width:200px;display:block;margin:0 auto;" />`
      : `<p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:20px;font-weight:600;color:#131919;">${esc(orgName)}</p>`;

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Confirm your shift</title></head>
<body style="margin:0;padding:0;background-color:#faf7f4;font-family:'Poppins',Arial,sans-serif;color:#131919;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#faf7f4;padding:40px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:12px;overflow:hidden;">
        <tr><td style="padding:32px 32px 8px 32px;text-align:center;">${headerBlock}</td></tr>
        <tr><td style="padding:16px 32px 8px 32px;">
          <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:600;color:#131919;">Confirm your shift</h1>
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#4a4a4a;">
            Hi ${esc(staff_name)}, someone requested this shift on your behalf from the open shifts page. Confirm below to lock it in.
          </p>
          <div style="background:#faf7f4;border:1px solid #e2dad4;border-radius:10px;padding:16px;margin:16px 0;">
            <p style="margin:0 0 6px 0;font-size:15px;font-weight:600;color:#131919;">${esc(shift_title || "Shift")}</p>
            ${dateStr ? `<p style="margin:0;font-size:13px;color:#4a4a4a;">${esc(dateStr)}</p>` : ""}
            ${timeStr ? `<p style="margin:2px 0 0 0;font-size:13px;color:#4a4a4a;">${esc(timeStr)}</p>` : ""}
          </div>
          <table cellpadding="0" cellspacing="0" role="presentation" style="margin:16px 0 8px 0;">
            <tr><td style="border-radius:8px;background:${esc(brand)};">
              <a href="${esc(confirmUrl)}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">Confirm shift</a>
            </td></tr>
          </table>
          <p style="margin:16px 0 0 0;font-size:12px;color:#8a8a8a;line-height:1.5;">
            If you didn't request this, you can ignore this email — nothing will be scheduled.
          </p>
        </td></tr>
        <tr><td style="padding:16px 32px 24px 32px;border-top:1px solid #f0ece8;">
          <p style="margin:0;font-size:11px;color:#8a8a8a;text-align:center;">Sent by ${esc(orgName)} via EventQuo</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      console.error("RESEND_API_KEY not configured");
      return new Response(JSON.stringify({ error: "email not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${orgName} <notifications@eventquo.com>`,
        to: [staff_email],
        subject: `Confirm your shift — ${shift_title || orgName}`,
        html,
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error("Resend error:", res.status, text);
      return new Response(JSON.stringify({ error: "send failed", details: text }), {
        status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
