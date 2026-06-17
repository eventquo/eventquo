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
      .select("id, name, automated_emails_paused")
      .in("id", orgIds);

    const orgMap: Record<string, string> = {};
    const pausedOrgs = new Set<string>();
    (orgs || []).forEach((o: any) => {
      orgMap[o.id] = o.name;
      if (o.automated_emails_paused) pausedOrgs.add(o.id);
    });

    let sent = 0;
    const processedIds: string[] = [];
    const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";

    for (const userId of userIds) {
      const userItems = byUser[userId];
      const profile = profileMap[userId];
      if (!profile?.email) {
        // Still mark items as processed
        processedIds.push(...userItems.map((i) => i.id));
        continue;
      }

      // Skip and discard digest items for paused orgs
      const filteredItems = userItems.filter((i) => !pausedOrgs.has(i.org_id));
      if (filteredItems.length === 0) {
        processedIds.push(...userItems.map((i) => i.id));
        continue;
      }

      // Use first org name for branding
      const orgName = orgMap[filteredItems[0].org_id] || "EventQuo";
      const greeting = profile.full_name
        ? `Hi ${profile.full_name.split(" ")[0]},`
        : "Hi,";

      const emailHtml = buildDigestEmailHtml(
        greeting,
        orgName,
        filteredItems,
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
  _orgName: string,
  items: DigestItem[],
  appUrl: string
): string {
  const rows = items
    .map(
      (item) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #f0ece8;">
            <p style="margin:0 0 4px;font-size:15px;font-weight:600;color:#131919;">${item.title}</p>
            <p style="margin:0;font-size:13px;color:#4a4f4f;line-height:1.5;">${item.body}</p>
            <a href="${appUrl}${item.url}" style="font-size:12px;color:#131919;text-decoration:underline;font-weight:500;">View →</a>
          </td>
        </tr>`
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
            <h1 style="font-size:24px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">📋 Daily Activity Summary</h1>
            <p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 8px;">${greeting}</p>
            <p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">
              Here's a summary of <strong>${items.length}</strong> event${items.length > 1 ? "s" : ""} from the past 24 hours:
            </p>
          </td>
        </tr>

        <!-- Items -->
        <tr>
          <td>
            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
              ${rows}
            </table>
          </td>
        </tr>

        <!-- Button -->
        <tr>
          <td style="text-align:center;padding:28px 0;">
            <a href="${appUrl}/admin" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">
              Open Dashboard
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
