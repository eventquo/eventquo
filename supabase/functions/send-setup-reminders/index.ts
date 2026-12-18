import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { corsHeaders } from "npm:@supabase/supabase-js@2.120.1/cors";
import { z } from "npm:zod@3.23.8";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { enqueueManagedEmail } from "../_shared/enqueue-managed-email.ts";
import { getRecentReminderEmailsNewestFirst, shouldSendSetupReminder } from "../_shared/setup-reminder.ts";

const BodySchema = z.object({ confirm: z.literal(true) });
const APP_URL = (Deno.env.get("APP_URL") || "https://app.eventquo.com").replace(/\/+$/, "");
const REMINDER_LABEL = "setup_account_reminder";
const REMINDER_COOLDOWN_HOURS = 22;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

function reminderHtml(actionLink: string): string {
  const safeLink = escapeHtml(actionLink);
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#ffffff;font-family:Poppins,Arial,sans-serif;color:#131919;">
    <div style="max-width:480px;margin:40px auto;padding:32px 28px;border:1px solid #e2dad4;border-radius:6px;">
      <img src="https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/eventquo-logo-dark.png" alt="EventQuo" width="160" style="display:block;margin:0 0 24px;" />
      <h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:600;">Finish setting up your account</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4a4a4a;">We noticed you signed up for EventQuo but haven't finished setting up your account yet.</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4a4a4a;">Use the secure button below to sign in and complete your setup. Your workspace will be created automatically.</p>
      <div style="text-align:center;padding:8px 0 28px;">
        <a href="${safeLink}" style="display:inline-block;background:#131919;color:#e2dad4;font-size:14px;font-weight:500;border-radius:6px;padding:12px 24px;text-decoration:none;">Finish account setup</a>
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#777777;">If the button doesn't work, copy and paste this link into your browser:<br /><a href="${safeLink}" style="color:#131919;overflow-wrap:anywhere;">${safeLink}</a></p>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#999999;">If you didn't sign up for EventQuo, you can safely ignore this email.</p>
    </div>
  </body>
</html>`;
}

function reminderText(actionLink: string): string {
  return `Finish setting up your EventQuo account\n\nWe noticed you signed up for EventQuo but haven't finished setting up your account yet.\n\nUse this secure link to sign in and complete your setup. Your workspace will be created automatically:\n${actionLink}\n\nIf you didn't sign up for EventQuo, you can safely ignore this email.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const cronDenied = authenticateCronRequest(req);

    if (cronDenied) {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "Missing auth" }, 401);

      const callerClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: userError } = await callerClient.auth.getUser(
        authHeader.replace(/^Bearer\s+/i, ""),
      );
      if (userError || !user) return json({ error: "Invalid user" }, 401);

      const { data: superAdminRole, error: roleError } = await callerClient
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", "super_admin")
        .maybeSingle();
      if (roleError || !superAdminRole) return json({ error: "Forbidden" }, 403);
    }

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }
    const parsed = BodySchema.safeParse(requestBody);
    if (!parsed.success) {
      return json({ error: parsed.error.flatten().fieldErrors }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const users: any[] = [];
    const perPage = 1000;
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error(`Could not list users: ${error.message}`);
      users.push(...(data?.users || []));
      if (!data?.users || data.users.length < perPage) break;
    }

    if (users.length === 0) {
      return json({ success: true, candidates: 0, sent: 0, skipped_recent: 0, failed: 0 });
    }

    const userIds = users.map((user) => user.id);
    const since = new Date(Date.now() - REMINDER_COOLDOWN_HOURS * 60 * 60 * 1000).toISOString();
    const [rolesResult, organizationsResult, profilesResult, remindersResult] = await Promise.all([
      admin.from("user_roles").select("user_id").in("user_id", userIds),
      admin.from("organizations").select("owner_id").in("owner_id", userIds),
      admin.from("profiles").select("id, status").in("id", userIds),
      admin.from("email_send_log")
        .select("recipient_email, status")
        .eq("template_name", REMINDER_LABEL)
        .gte("created_at", since)
        .order("created_at", { ascending: false }),
    ]);

    for (const result of [rolesResult, organizationsResult, profilesResult, remindersResult]) {
      if (result.error) throw new Error(`Could not check reminder eligibility: ${result.error.message}`);
    }

    const roleUserIds = new Set((rolesResult.data || []).map((row) => row.user_id));
    const organizationOwnerIds = new Set((organizationsResult.data || []).map((row) => row.owner_id));
    const profileStatuses = new Map((profilesResult.data || []).map((row) => [row.id, row.status]));
    const recentReminderEmails = getRecentReminderEmailsNewestFirst(remindersResult.data || []);

    const eligibleBeforeCooldown = users.filter((user) => shouldSendSetupReminder({
      email: user.email,
      emailConfirmedAt: user.email_confirmed_at,
      hasRole: roleUserIds.has(user.id),
      hasOrganization: organizationOwnerIds.has(user.id),
      profileStatus: profileStatuses.get(user.id),
      hasRecentReminder: false,
    }));
    const candidates = eligibleBeforeCooldown.filter((user) =>
      !recentReminderEmails.has(String(user.email).toLowerCase())
    );
    const skippedRecent = eligibleBeforeCooldown.length - candidates.length;

    let sent = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const [index, user] of candidates.entries()) {
      const email = String(user.email).toLowerCase();
      try {
        const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
          type: "magiclink",
          email,
          options: { redirectTo: `${APP_URL}/dashboard` },
        });
        const actionLink = linkData?.properties?.action_link;
        if (linkError || !actionLink) {
          throw new Error(linkError?.message || "No sign-in link returned");
        }

        await enqueueManagedEmail(admin as any, {
          fromName: "EventQuo",
          to: email,
          subject: "Finish setting up your EventQuo account",
          label: REMINDER_LABEL,
          html: reminderHtml(actionLink),
          text: reminderText(actionLink),
        });
        sent++;
      } catch (error) {
        failed++;
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[send-setup-reminders] recipient ${index + 1} failed: ${message}`);
        errors.push(`Recipient ${index + 1}: ${message}`);
      }
    }

    return json({
      success: true,
      candidates: candidates.length,
      sent,
      skipped_recent: skippedRecent,
      failed,
      errors: errors.slice(0, 5),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[send-setup-reminders] ${message}`);
    return json({ error: message }, 500);
  }
});
