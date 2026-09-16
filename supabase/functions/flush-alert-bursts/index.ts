import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enqueueManagedEmail } from "../_shared/enqueue-managed-email.ts";
import { AlertMeta, detailBlockHtml, escapeHtml } from "../_shared/alert-details.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * flush-alert-bursts
 * Runs every 2 minutes. Any alerts parked as mode='burst' (because the user
 * already received an instant alert moments before) are grouped into ONE
 * email per user instead of flooding their inbox.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: items } = await supabaseAdmin
      .from("pending_alert_digests")
      .select("*")
      .eq("mode", "burst")
      .order("created_at", { ascending: true })
      .limit(500);

    if (!items || items.length === 0) {
      return new Response(JSON.stringify({ sent: 0, processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const byUser: Record<string, any[]> = {};
    for (const item of items) {
      (byUser[item.user_id] ||= []).push(item);
    }

    const userIds = Object.keys(byUser);
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);
    const profileMap: Record<string, { email: string; full_name: string }> = {};
    (profiles || []).forEach((p: any) => {
      profileMap[p.id] = { email: p.email, full_name: p.full_name || "" };
    });

    const orgIds = [...new Set(items.map((i: any) => i.org_id))];
    const { data: orgs } = await supabaseAdmin
      .from("organizations")
      .select("id, name, automated_emails_paused")
      .in("id", orgIds);
    const orgMap: Record<string, string> = {};
    const pausedOrgs = new Set<string>();
    (orgs || []).forEach((o: any) => {
      orgMap[o.id] = o.name;
      if (o.automated_emails_paused) pausedOrgs.add(o.id);
    });

    const envAppUrl = (Deno.env.get("APP_URL") || "").replace(/\/+$/, "");
    const appUrl = /app\.eventquo\.com|lovable\.app|localhost/.test(envAppUrl)
      ? envAppUrl
      : "https://app.eventquo.com";

    let sent = 0;
    const processedIds: string[] = [];

    for (const userId of userIds) {
      const all = byUser[userId];
      processedIds.push(...all.map((i) => i.id));

      const profile = profileMap[userId];
      const list = all.filter((i) => !pausedOrgs.has(i.org_id));
      if (!profile?.email || list.length === 0) continue;

      const orgName = orgMap[list[0].org_id] || "EventQuo";
      const greeting = profile.full_name ? `Hi ${profile.full_name.split(" ")[0]},` : "Hi,";
      const subject =
        list.length === 1
          ? `🔔 ${list[0].title}`
          : `🔔 ${list.length} new notifications`;

      try {
        await enqueueManagedEmail(supabaseAdmin, {
          fromName: orgName,
          to: profile.email,
          subject,
          html: buildGroupedEmailHtml(greeting, list, appUrl),
          label: "grouped-alert",
        });
        sent++;
      } catch (e) {
        console.error(`Error sending grouped alert to ${profile.email}:`, e);
      }
    }

    if (processedIds.length > 0) {
      await supabaseAdmin.from("pending_alert_digests").delete().in("id", processedIds);
    }

    return new Response(JSON.stringify({ sent, processed: processedIds.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("flush-alert-bursts error:", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function buildGroupedEmailHtml(
  greeting: string,
  items: Array<{ title: string; body: string; url: string; meta?: AlertMeta | null }>,
  appUrl: string,
): string {
  const heading =
    items.length === 1 ? items[0].title : `You have ${items.length} new notifications`;

  const rows = items
    .map(
      (item) => `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid #f0ece8;">
            <p style="margin:0 0 6px;font-size:15px;font-weight:600;color:#131919;">${escapeHtml(item.title || "")}</p>
            <p style="margin:0 0 8px;font-size:13px;color:#4a4f4f;line-height:1.5;">${escapeHtml(item.body || "")}</p>
            ${detailBlockHtml(item.meta)}
            <a href="${appUrl}${item.url || "/admin"}" style="font-size:12px;color:#131919;text-decoration:underline;font-weight:500;">View →</a>
          </td>
        </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins','Raleway','Helvetica Neue',Arial,sans-serif;padding:40px 20px;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:8px;padding:40px 32px;">
        <tr>
          <td style="text-align:center;padding-bottom:24px;">
            <img src="https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png" alt="EventQuo" width="160" height="auto" style="margin:0 auto;display:block;" />
          </td>
        </tr>
        <tr><td style="border-top:1px solid #f0ece8;height:1px;"></td></tr>
        <tr>
          <td style="padding-top:24px;">
            <h1 style="font-size:22px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">🔔 ${escapeHtml(heading)}</h1>
            <p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 8px;">${greeting}</p>
          </td>
        </tr>
        <tr>
          <td>
            <table width="100%" cellpadding="0" cellspacing="0">${rows}</table>
          </td>
        </tr>
        <tr>
          <td style="text-align:center;padding:28px 0;">
            <a href="${appUrl}/admin" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">
              Open EventQuo
            </a>
          </td>
        </tr>
        <tr><td style="border-top:1px solid #f0ece8;height:1px;"></td></tr>
        <tr>
          <td style="padding-top:24px;">
            <p style="font-size:12px;color:#8a8f8f;margin:0 0 8px;line-height:1.5;">
              Notifications are grouped when several arrive close together. You can change your preferences in Settings → Email Alerts.
            </p>
            <p style="font-size:11px;color:#b0b5b5;margin:0;letter-spacing:0.02em;">© EventQuo · Plan. Share. Flow.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
