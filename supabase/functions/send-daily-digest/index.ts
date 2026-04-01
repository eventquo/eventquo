import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * send-daily-digest
 * Runs via pg_cron once daily (e.g., 8 AM UTC).
 * Aggregates all pending_alert_digests per user and sends one summary email.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get all pending digest items
    const { data: items, error: fetchErr } = await supabaseAdmin
      .from("pending_alert_digests")
      .select("*")
      .order("created_at", { ascending: true });

    if (fetchErr) {
      console.error("Failed to fetch digests:", fetchErr);
      return new Response(
        JSON.stringify({ error: "Failed to fetch pending digests" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!items || items.length === 0) {
      return new Response(
        JSON.stringify({ sent: 0, message: "No pending digests" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Group by user_id
    const byUser: Record<string, typeof items> = {};
    for (const item of items) {
      if (!byUser[item.user_id]) byUser[item.user_id] = [];
      byUser[item.user_id].push(item);
    }

    const userIds = Object.keys(byUser);

    // Get profiles + org names
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name")
      .in("id", userIds);

    const profileMap: Record<string, { email: string; full_name: string }> = {};
    (profiles || []).forEach((p) => {
      profileMap[p.id] = { email: p.email, full_name: p.full_name || "" };
    });

    // Get unique org_ids for branding
    const orgIds = [...new Set(items.map((i) => i.org_id))];
    const { data: orgs } = await supabaseAdmin
      .from("organizations")
      .select("id, name")
      .in("id", orgIds);

    const orgMap: Record<string, string> = {};
    (orgs || []).forEach((o) => { orgMap[o.id] = o.name; });

    let sent = 0;
    const processedIds: string[] = [];
    const appUrl = Deno.env.get("APP_URL") || "https://eventquo.com";

    for (const userId of userIds) {
      const userItems = byUser[userId];
      const profile = profileMap[userId];
      if (!profile?.email) {
        // Still mark items as processed
        processedIds.push(...userItems.map((i) => i.id));
        continue;
      }

      // Use first org name for branding
      const orgName = orgMap[userItems[0].org_id] || "EventQuo";
      const greeting = profile.full_name
        ? `Hi ${profile.full_name.split(" ")[0]},`
        : "Hi,";

      const emailHtml = buildDigestEmailHtml(
        greeting,
        orgName,
        userItems,
        appUrl
      );

      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: `${orgName} <notifications@notify.eventquo.com>`,
            to: [profile.email],
            subject: `📋 Your Daily Activity Summary — ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
            html: emailHtml,
          }),
        });

        if (res.ok) {
          sent++;
        } else {
          const errText = await res.text();
          console.error(`Digest send failed for ${profile.email}:`, errText);
        }
      } catch (e) {
        console.error(`Error sending digest to ${profile.email}:`, e);
      }

      processedIds.push(...userItems.map((i) => i.id));
    }

    // Delete processed items
    if (processedIds.length > 0) {
      const { error: delErr } = await supabaseAdmin
        .from("pending_alert_digests")
        .delete()
        .in("id", processedIds);

      if (delErr) console.error("Failed to clean up digests:", delErr);
    }

    return new Response(
      JSON.stringify({ sent, processed: processedIds.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("send-daily-digest error:", e);
    return new Response(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

interface DigestItem {
  title: string;
  body: string;
  url: string;
  action_key: string;
  created_at: string;
}

function buildDigestEmailHtml(
  greeting: string,
  orgName: string,
  items: DigestItem[],
  appUrl: string
): string {
  const year = new Date().getFullYear();
  const rows = items
    .map(
      (item) => `
    <tr>
      <td style="padding:14px 0;border-bottom:1px solid #f0ede8;">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td>
              <p style="margin:0 0 4px;font-size:15px;font-weight:bold;color:#1a2238;">${item.title}</p>
              <p style="margin:0;font-size:13px;color:#4a5568;line-height:1.5;">${item.body}</p>
            </td>
            <td width="70" style="text-align:right;vertical-align:middle;">
              <a href="${appUrl}${item.url}" style="font-family:sans-serif;font-size:11px;color:#c9a96e;text-decoration:none;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">
                View
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Daily Activity Summary</title>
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
              Daily Activity Summary
            </p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background-color:#ffffff;padding:40px;border-left:1px solid #e5e2db;border-right:1px solid #e5e2db;">
            <p style="margin:0 0 20px;font-size:16px;color:#1a2238;line-height:1.6;">${greeting}</p>
            <p style="margin:0 0 24px;font-size:14px;color:#4a5568;line-height:1.6;">
              Here's a summary of <strong>${items.length}</strong> event${items.length > 1 ? "s" : ""} from the past 24 hours:
            </p>

            <!-- Items -->
            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
              ${rows}
            </table>

            <!-- CTA Button -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:32px 0 8px;">
              <tr>
                <td align="center">
                  <a href="${appUrl}/admin" style="display:inline-block;background-color:#c9a96e;color:#1a2238;padding:14px 36px;text-decoration:none;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;border-radius:2px;">
                    Open Dashboard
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
