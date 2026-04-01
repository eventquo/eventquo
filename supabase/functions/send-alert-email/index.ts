import { createClient } from "npm:@supabase/supabase-js@2.49.1";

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
    const { action_key, org_id, title, body, url } = await req.json();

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

    // Get preferences for this action_key for all admin users
    const { data: prefs } = await supabaseAdmin
      .from("alert_preferences")
      .select("user_id, mode")
      .eq("action_key", action_key)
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

    // Send instant emails via Resend
    if (instantUserIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, email, full_name")
        .in("id", instantUserIds);

      const resendKey = Deno.env.get("RESEND_API_KEY");
      if (resendKey && profiles) {
        // Get org name for branding
        const { data: org } = await supabaseAdmin
          .from("organizations")
          .select("name")
          .eq("id", org_id)
          .single();

        const orgName = org?.name || "EventQuo";
        const appUrl = Deno.env.get("APP_URL") || "https://eventquo.com";
        const alertUrl = url || "/admin";

        for (const profile of profiles) {
          if (!profile.email) continue;
          try {
            const emailHtml = buildInstantEmailHtml(
              title,
              body,
              orgName,
              `${appUrl}${alertUrl}`,
              profile.full_name || ""
            );

            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${resendKey}`,
              },
              body: JSON.stringify({
                from: `${orgName} <notifications@notify.eventquo.com>`,
                to: [profile.email],
                subject: `🔔 ${title}`,
                html: emailHtml,
              }),
            });

            if (res.ok) {
              sent++;
            } else {
              const errText = await res.text();
              console.error(`Resend send failed for ${profile.email}:`, errText);
            }
          } catch (e) {
            console.error(`Error sending alert to ${profile.email}:`, e);
          }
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
      }));

      const { error: insertErr } = await supabaseAdmin
        .from("pending_alert_digests")
        .insert(digestRows);

      if (insertErr) {
        console.error("Failed to queue digest items:", insertErr);
      } else {
        queued = dailyUserIds.length;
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
  orgName: string,
  actionUrl: string,
  recipientName: string
): string {
  const greeting = recipientName ? `Hi ${recipientName.split(" ")[0]},` : "Hi,";
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f3ef;font-family:Georgia,'Times New Roman',serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f3ef;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- Header -->
        <tr>
          <td style="background-color:#1a2238;padding:32px 40px;text-align:center;border-radius:2px 2px 0 0;">
            <p style="margin:0;font-family:Georgia,serif;font-size:11px;letter-spacing:4px;text-transform:uppercase;color:#c9a96e;">${orgName}</p>
            <div style="margin:12px auto 0;width:40px;height:1px;background-color:#c9a96e;opacity:0.5;"></div>
            <p style="margin:12px 0 0;font-family:Georgia,serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8a9ab5;font-weight:normal;">
              Alert Notification
            </p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background-color:#ffffff;padding:40px;border-left:1px solid #e5e2db;border-right:1px solid #e5e2db;">
            <p style="margin:0 0 20px;font-size:16px;color:#1a2238;line-height:1.6;">${greeting}</p>

            <div style="background-color:#f5f3ef;border-left:3px solid #c9a96e;padding:16px 20px;margin:0 0 24px;border-radius:0 2px 2px 0;">
              <p style="margin:0 0 4px;font-size:16px;font-weight:bold;color:#1a2238;line-height:1.4;">${title}</p>
              <p style="margin:0;font-size:14px;color:#4a5568;line-height:1.6;">${body}</p>
            </div>

            <!-- CTA Button -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 8px;">
              <tr>
                <td align="center">
                  <a href="${actionUrl}" style="display:inline-block;background-color:#c9a96e;color:#1a2238;padding:14px 36px;text-decoration:none;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;border-radius:2px;">
                    View Details
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background-color:#1a2238;padding:24px 40px;text-align:center;border-radius:0 0 2px 2px;">
            <p style="margin:0;font-family:sans-serif;font-size:11px;color:#8a9ab5;letter-spacing:1px;">
              You can change your notification preferences in Settings → Email Alerts.
            </p>
            <p style="margin:8px 0 0;font-family:sans-serif;font-size:10px;color:#4a5568;">
              © ${year} ${orgName}
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
