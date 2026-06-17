// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { isOrgAutomatedEmailsPaused } from "../_shared/automated-emails-paused.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const APP_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userId = claimsData.claims.sub;

    const body = await req.json().catch(() => ({}));
    const { tripId, recipientIds, note, fileNames } = body || {};
    if (!tripId || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      return new Response(JSON.stringify({ error: "tripId and recipientIds required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Load trip + verify caller is admin of org
    const { data: trip } = await admin.from("trips").select("id, name, org_id").eq("id", tripId).maybeSingle();
    if (!trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .eq("org_id", trip.org_id)
      .maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (await isOrgAutomatedEmailsPaused(trip.org_id, admin as any)) {
      return new Response(JSON.stringify({ skipped: true, reason: "automated_emails_paused" }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Load recipients (must belong to same org as trip)
    const { data: clients } = await admin
      .from("clients")
      .select("id, first_name, last_name, email, org_id")
      .in("id", recipientIds)
      .eq("org_id", trip.org_id);
    const validRecipients = (clients || []).filter((c) => !!c.email);
    if (validRecipients.length === 0) {
      return new Response(JSON.stringify({ error: "No valid recipients" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Load org branding
    const { data: org } = await admin.from("organizations").select("name, logo_url, brand_color").eq("id", trip.org_id).maybeSingle();
    const orgName = org?.name || "EventQuo";
    const logoUrl = org?.logo_url || null;
    const brandColor = org?.brand_color || "#131919";

    const safeFiles: string[] = Array.isArray(fileNames) ? fileNames.filter((n) => typeof n === "string").slice(0, 50) : [];
    const filesToShow = safeFiles.slice(0, 10);
    const remaining = Math.max(0, safeFiles.length - filesToShow.length);
    const portalUrl = `${APP_URL}/portal/files`;

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      return new Response(JSON.stringify({ error: "Email not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let sent = 0;
    const errors: string[] = [];

    for (const r of validRecipients) {
      const greeting = r.first_name ? `Hi ${escapeHtml(r.first_name)},` : "Hello,";
      const subject = `New files available for ${trip.name}`;
      const headerBlock = logoUrl
        ? `<img src="${logoUrl}" alt="${escapeHtml(orgName)}" style="max-height:56px;max-width:200px;display:block;margin:0 auto;" />`
        : `<p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:20px;font-weight:600;color:#131919;letter-spacing:0.5px;">${escapeHtml(orgName)}</p>`;
      const noteBlock = note ? `<div style="margin:0 0 20px;padding:12px 16px;background:#faf7f4;border-left:3px solid ${brandColor};border-radius:4px;color:#4a4a4a;font-style:italic;">${escapeHtml(String(note))}</div>` : "";
      const filesList = filesToShow.length
        ? `<ul style="margin:0 0 20px;padding-left:20px;color:#4a4a4a;">${filesToShow.map((f) => `<li style="margin-bottom:6px;">${escapeHtml(f)}</li>`).join("")}${remaining > 0 ? `<li style="list-style:none;color:#999;font-size:13px;margin-top:6px;">+${remaining} more</li>` : ""}</ul>`
        : "";

      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeHtml(orgName)}</title></head><body style="margin:0;padding:0;background-color:#faf7f4;font-family:'Poppins',Arial,sans-serif;color:#131919;">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#faf7f4;padding:40px 16px;"><tr><td align="center">
<table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:12px;overflow:hidden;">
<tr><td style="padding:32px 32px 8px;text-align:center;">${headerBlock}</td></tr>
<tr><td style="padding:16px 32px 32px;font-family:'Poppins',Arial,sans-serif;font-size:14px;line-height:1.6;color:#4a4a4a;">
<h1 style="font-size:20px;font-weight:600;color:#131919;margin:0 0 16px;">New files for ${escapeHtml(trip.name)}</h1>
<p style="margin:0 0 16px;">${greeting}</p>
<p style="margin:0 0 20px;">We've shared ${safeFiles.length === 1 ? "a new file" : `${safeFiles.length || "new"} files`} with you in your client portal.</p>
${noteBlock}
${filesList}
<div style="text-align:center;margin:28px 0 8px;"><a href="${portalUrl}" style="display:inline-block;background-color:${brandColor};color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:14px;">View Files</a></div>
</td></tr></table>
<table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;margin-top:16px;"><tr><td style="text-align:center;padding:8px 16px;"><p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:11px;color:#999;">© ${new Date().getFullYear()} ${escapeHtml(orgName)} · Powered by EventQuo</p></td></tr></table>
</td></tr></table></body></html>`;

      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: `${orgName} <notifications@eventquo.com>`,
            to: [r.email],
            subject,
            html,
          }),
        });
        const text = await res.text();
        await admin.from("email_send_log").insert({
          recipient_email: r.email,
          status: res.ok ? "sent" : "failed",
          template_name: "notify-client-files",
          error_message: res.ok ? null : text.slice(0, 500),
          metadata: { org_id: trip.org_id, trip_id: trip.id, file_count: safeFiles.length },
        });
        if (res.ok) sent++; else errors.push(`${r.email}: ${res.status}`);
      } catch (err) {
        errors.push(`${r.email}: ${String(err)}`);
      }
    }

    return new Response(JSON.stringify({ success: true, sent, total: validRecipients.length, errors }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("notify-client-files error:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
