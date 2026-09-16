import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enqueueManagedEmail } from "../_shared/enqueue-managed-email.ts";
import { AlertMeta, detailBlockHtml } from "../_shared/alert-details.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * send-alert-email
 * Called by DB triggers or other edge functions when an alertable event occurs.
 * Checks each admin user's alert_preferences and either:
 *   - "instant": sends an email immediately via Resend
 *   - "daily": queues the event into pending_alert_digests
 *   - "off": does nothing
 *
 * Payload: { action_key, org_id, title, body, url? }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const { action_key, org_id, title, body, url, meta } = await req.json();

    if (!action_key || !org_id || !title || !body) {
      return new Response(
        JSON.stringify({ error: "action_key, org_id, title, body required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Skip entirely if org has paused automated emails
    const { data: orgRow } = await supabaseAdmin
      .from("organizations")
      .select("automated_emails_paused")
      .eq("id", org_id)
      .maybeSingle();
    if ((orgRow as any)?.automated_emails_paused) {
      return new Response(JSON.stringify({ sent: 0, queued: 0, skipped: "automated_emails_paused" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all admin users for this org
    const { data: adminRoles } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("org_id", org_id)
      .eq("role", "admin");

    if (!adminRoles || adminRoles.length === 0) {
      return new Response(JSON.stringify({ sent: 0, queued: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userIds = adminRoles.map((r) => r.user_id);

    // Get preferences for this action_key for all admin users in this org
    const { data: prefs } = await supabaseAdmin
      .from("alert_preferences")
      .select("user_id, mode")
      .eq("action_key", action_key)
      .eq("org_id", org_id)
      .in("user_id", userIds);

    const prefMap: Record<string, string> = {};
    (prefs || []).forEach((p) => {
      prefMap[p.user_id] = p.mode;
    });

    // Get email addresses for users who need instant alerts
    const instantUserIds: string[] = [];
    const dailyUserIds: string[] = [];

    for (const uid of userIds) {
      const mode = prefMap[uid] || "instant"; // default to instant if no pref set
      if (mode === "instant") instantUserIds.push(uid);
      else if (mode === "daily") dailyUserIds.push(uid);
      // "off" = skip
    }

    let sent = 0;
    let queued = 0;

    // Queue instant emails through the verified managed sender.
    if (instantUserIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, email, full_name")
        .in("id", instantUserIds);

      if (profiles) {
        // Get org name for branding
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("name")
          .eq("id", org_id)
          .single();

        const orgName = org?.name || "EventQuo";
        // Always link into the app host — the marketing domain has no /admin routes (404).
        const envAppUrl = (Deno.env.get("APP_URL") || "").replace(/\/+$/, "");
        const appUrl = /app\.eventquo\.com|lovable\.app|localhost/.test(envAppUrl)
          ? envAppUrl
          : "https://app.eventquo.com";
        const alertUrl = url || "/admin";

        const burstRows: any[] = [];

        for (const profile of profiles) {
          if (!profile.email) continue;

          // Safety: if this person already got an instant alert in the last
          // 5 minutes, park this one so it goes out as a single grouped email.
          const since = new Date(Date.now() - 5 * 60 * 1000).toISOString();
          const { count: recentCount } = await supabaseAdmin
            .from("email_send_log")
            .select("id", { count: "exact", head: true })
            .eq("recipient_email", profile.email)
            .eq("template_name", "instant-alert")
            .gte("created_at", since);

          if ((recentCount || 0) >= 1) {
            burstRows.push({
              user_id: profile.id,
              org_id,
              action_key,
              title,
              body,
              url: alertUrl,
              mode: "burst",
              meta: meta || null,
            });
            continue;
          }

          try {
            const emailHtml = buildInstantEmailHtml(
              title,
              body,
              orgName,
              `${appUrl}${alertUrl}`,
              profile.full_name || "",
              meta
            );

            await enqueueManagedEmail(supabaseAdmin, {
              fromName: orgName,
              to: profile.email,
              subject: `🔔 ${title}`,
              html: emailHtml,
              label: "instant-alert",
            });
            sent++;
          } catch (e) {
            console.error(`Error sending alert to ${profile.email}:`, e);
          }
        }

        if (burstRows.length > 0) {
          const { error: burstErr } = await supabaseAdmin
            .from("pending_alert_digests")
            .insert(burstRows);
          if (burstErr) console.error("Failed to queue burst alerts:", burstErr);
          else queued += burstRows.length;
        }
      }
    }

    // Queue daily digest items
    if (dailyUserIds.length > 0) {
      const digestRows = dailyUserIds.map((uid) => ({
        user_id: uid,
        org_id,
        action_key,
        title,
        body,
        url: url || "/admin",
        mode: "daily",
        meta: meta || null,
      }));

      const { error: insertErr } = await supabaseAdmin
        .from("pending_alert_digests")
        .insert(digestRows);

      if (insertErr) {
        console.error("Failed to queue digest items:", insertErr);
      } else {
        queued += dailyUserIds.length;
      }
    }

    return new Response(
      JSON.stringify({ sent, queued }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("send-alert-email error:", e);
    return new Response(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

function buildInstantEmailHtml(
  title: string,
  body: string,
  _orgName: string,
  actionUrl: string,
  recipientName: string,
  meta?: AlertMeta | null
): string {
  const greeting = recipientName ? `Hi ${recipientName.split(" ")[0]},` : "Hi,";
  const details = detailBlockHtml(meta);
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
      <table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:8px;padding:40px 32px;">

        <!-- Logo -->
        <tr>
          <td style="text-align:center;padding-bottom:24px;">
            <img src="https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png" alt="EventQuo" width="160" height="auto" style="margin:0 auto;display:block;" />
          </td>
        </tr>

        <!-- Divider -->
        <tr><td style="border-top:1px solid #f0ece8;margin:0;padding:0;height:1px;"></td></tr>

        <!-- Heading -->
        <tr>
          <td style="padding-top:24px;">
            <h1 style="font-size:24px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">🔔 ${title}</h1>
            <p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 8px;">${greeting}</p>
            <p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">${body}</p>
            ${details}
          </td>
        </tr>

        <!-- Button -->
        <tr>
          <td style="text-align:center;padding:28px 0;">
            <a href="${actionUrl}" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">
              View Details
            </a>
          </td>
        </tr>

        <!-- Divider -->
        <tr><td style="border-top:1px solid #f0ece8;margin:0;padding:0;height:1px;"></td></tr>

        <!-- Footer -->
        <tr>
          <td style="padding-top:24px;">
            <p style="font-size:12px;color:#8a8f8f;margin:0 0 8px;line-height:1.5;">
              You can change your notification preferences in Settings → Email Alerts.
            </p>
            <p style="font-size:11px;color:#b0b5b5;margin:0;letter-spacing:0.02em;">
              © EventQuo · Plan. Share. Flow.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
