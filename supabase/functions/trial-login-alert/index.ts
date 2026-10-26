// Emails hello@eventquo.com when a trial user logs into their app,
// so the team can reach out while the user is active.
// Throttled to at most one alert per org per 12 hours.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
import { enqueueManagedEmail } from "../_shared/enqueue-managed-email.ts";

const ALERT_TO = "hello@eventquo.com";
const APP_URL = (Deno.env.get("APP_URL") || "https://app.eventquo.com").replace(/\/+$/, "");
const THROTTLE_HOURS = 12;

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const json = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Identify the caller from their JWT
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    // Find their org
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"])
      .limit(1)
      .maybeSingle();
    if (!roleRow?.org_id) return json({ skipped: "no_org" });

    // Only alert for orgs currently on a free trial
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("id, name, plan, trial_ends_at, contact_email")
      .eq("id", roleRow.org_id)
      .maybeSingle();
    if (!org) return json({ skipped: "no_org" });

    const trialEnd = org.trial_ends_at ? new Date(org.trial_ends_at) : null;
    const onTrial = org.plan === "trial" && trialEnd && trialEnd.getTime() > Date.now();
    if (!onTrial) return json({ skipped: "not_on_trial" });

    // Throttle: one alert per org per 12 hours
    const since = new Date(Date.now() - THROTTLE_HOURS * 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("trial_login_alerts")
      .select("id", { count: "exact", head: true })
      .eq("org_id", org.id)
      .gte("created_at", since);
    if ((count || 0) > 0) return json({ skipped: "throttled" });

    const { error: insertErr } = await supabaseAdmin
      .from("trial_login_alerts")
      .insert({ org_id: org.id, user_id: user.id });
    if (insertErr) {
      console.error("trial_login_alerts insert failed:", insertErr);
      return json({ error: "Failed" }, 500);
    }

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("full_name, email, phone")
      .eq("id", user.id)
      .maybeSingle();

    const userName = profile?.full_name || profile?.email || user.email || "Unknown user";
    const userEmail = profile?.email || user.email || org.contact_email || "";
    const daysLeft = Math.max(0, Math.ceil((trialEnd!.getTime() - Date.now()) / 86400000));

    await enqueueManagedEmail(supabaseAdmin, {
      fromName: "EventQuo",
      to: ALERT_TO,
      subject: `🟢 Trial user is in the app: ${org.name}`,
      label: "trial-login",
      html: `<div style="font-family:Poppins,Arial,sans-serif;color:#131919;background:#faf7f4;padding:24px;">
  <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2dad4;border-radius:12px;padding:24px;">
    <h2 style="margin:0 0 12px;font-size:18px;">A trial user just logged in</h2>
    <p style="margin:0 0 16px;color:#555;">They're active right now — a great moment to reach out.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr><td style="padding:8px;border-bottom:1px solid #eee;color:#777;width:140px;">Account</td>
          <td style="padding:8px;border-bottom:1px solid #eee;"><strong>${esc(org.name)}</strong></td></tr>
      <tr><td style="padding:8px;border-bottom:1px solid #eee;color:#777;">User</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${esc(userName)}${userEmail ? ` &lt;${esc(userEmail)}&gt;` : ""}</td></tr>
      ${profile?.phone ? `<tr><td style="padding:8px;border-bottom:1px solid #eee;color:#777;">Phone</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${esc(profile.phone)}</td></tr>` : ""}
      <tr><td style="padding:8px;color:#777;">Trial</td>
          <td style="padding:8px;">${daysLeft} day${daysLeft === 1 ? "" : "s"} left (ends ${trialEnd!.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })})</td></tr>
    </table>
    <p style="margin:20px 0 0;"><a href="${APP_URL}/super-admin/planners" style="background:#131919;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">Open in Super Admin</a></p>
  </div>
</div>`,
    });

    return json({ sent: true });
  } catch (e) {
    console.error("trial-login-alert error:", e);
    return json({ error: "Failed" }, 500);
  }
});
