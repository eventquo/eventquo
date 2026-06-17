// Shared helper for sending customizable system emails.
// Loads org-level overrides from system_email_settings, falls back to
// global defaults from system_email_definitions, substitutes {{tokens}},
// wraps in a branded shell, and sends via Resend.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

export interface SendSystemEmailParams {
  org_id: string | null | undefined;
  email_key: string;
  to: string | string[];
  tokens?: Record<string, string | number | null | undefined>;
  // Optional: pre-built supabase service-role client to reuse
  supabase?: ReturnType<typeof createClient>;
}

export interface SendSystemEmailResult {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  status?: number;
  body?: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function substituteTokens(
  template: string,
  tokens: Record<string, string | number | null | undefined>,
  escape = true,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
    const value = tokens[key];
    if (value === null || value === undefined) return "";
    const str = String(value);
    return escape ? escapeHtml(str) : str;
  });
}

function buildBrandedShell(opts: {
  bodyHtml: string;
  orgName: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  preheader?: string;
}): string {
  // Mirrors the EventQuo auth-email aesthetic:
  // white card, soft beige page bg, rounded corners, Poppins, dark accent.
  const headerBlock = opts.logoUrl
    ? `<img src="${opts.logoUrl}" alt="${escapeHtml(opts.orgName)}" style="max-height: 56px; max-width: 200px; display: block; margin: 0 auto;" />`
    : `<p style="margin: 0; font-family: 'Poppins', Arial, sans-serif; font-size: 20px; font-weight: 600; color: #131919; letter-spacing: 0.5px;">${escapeHtml(opts.orgName)}</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(opts.orgName)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #faf7f4; font-family: 'Poppins', Arial, sans-serif; color: #131919;">
  ${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</div>` : ""}
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #faf7f4; padding: 40px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 520px; width: 100%; background-color: #ffffff; border: 1px solid #e2dad4; border-radius: 12px; overflow: hidden;">
        <tr>
          <td style="padding: 32px 32px 8px 32px; text-align: center;">
            ${headerBlock}
          </td>
        </tr>
        <tr>
          <td style="padding: 16px 32px 32px 32px; font-family: 'Poppins', Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #4a4a4a;">
            ${opts.bodyHtml}
          </td>
        </tr>
      </table>
      <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 520px; width: 100%; margin-top: 16px;">
        <tr>
          <td style="text-align: center; padding: 8px 16px;">
            <p style="margin: 0; font-family: 'Poppins', Arial, sans-serif; font-size: 11px; color: #999999;">
              © ${new Date().getFullYear()} ${escapeHtml(opts.orgName)} · Powered by EventQuo
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/**
 * Render a system email (subject + html) for a given org without sending.
 * Useful for previews and tests.
 */
export async function renderSystemEmail(params: {
  org_id: string | null | undefined;
  email_key: string;
  tokens?: Record<string, any>;
  supabase?: ReturnType<typeof createClient>;
}): Promise<
  | { ok: true; subject: string; html: string; enabled: boolean; orgName: string }
  | { ok: false; reason: string }
> {
  const supabase = params.supabase || createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: def } = await supabase
    .from("system_email_definitions")
    .select("default_subject, default_body_html")
    .eq("key", params.email_key)
    .maybeSingle();

  if (!def) return { ok: false, reason: "definition_not_found" };

  let enabled = true;
  let subjectTpl: string = def.default_subject;
  let bodyTpl: string = def.default_body_html;

  let orgName = "EventQuo";
  let logoUrl: string | null = null;
  let brandColor: string | null = null;

  if (params.org_id) {
    const { data: setting } = await supabase
      .from("system_email_settings")
      .select("enabled, subject, body_html")
      .eq("org_id", params.org_id)
      .eq("email_key", params.email_key)
      .maybeSingle();

    if (setting) {
      enabled = setting.enabled;
      if (setting.subject) subjectTpl = setting.subject;
      if (setting.body_html) bodyTpl = setting.body_html;
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("name, logo_url, brand_color, automated_emails_paused")
      .eq("id", params.org_id)
      .maybeSingle();
    if (org) {
      orgName = org.name || orgName;
      logoUrl = org.logo_url ?? null;
      brandColor = org.brand_color ?? null;
      if ((org as any).automated_emails_paused) {
        enabled = false;
      }
    }
  }

  const tokens = {
    org_name: orgName,
    site_url: SITE_URL,
    ...(params.tokens || {}),
  };

  const subject = substituteTokens(subjectTpl, tokens, false);
  const renderedBody = substituteTokens(bodyTpl, tokens, false);
  const html = buildBrandedShell({
    bodyHtml: renderedBody,
    orgName,
    logoUrl,
    brandColor,
  });

  return { ok: true, subject, html, enabled, orgName };
}

/**
 * Send a system email. Returns a result object — never throws on email
 * provider failure; logs and returns success:false instead.
 */
export async function sendSystemEmail(params: SendSystemEmailParams): Promise<SendSystemEmailResult> {
  const supabase = params.supabase || createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const recipients = Array.isArray(params.to) ? params.to.filter(Boolean) : [params.to].filter(Boolean);
  if (recipients.length === 0) {
    return { success: true, skipped: true, reason: "no_recipient" };
  }

  const rendered = await renderSystemEmail({
    org_id: params.org_id,
    email_key: params.email_key,
    tokens: params.tokens,
    supabase,
  });

  if (!rendered.ok) {
    console.error(`[system-email:${params.email_key}] render failed:`, rendered.reason);
    return { success: false, reason: rendered.reason };
  }

  if (!rendered.enabled) {
    console.log(`[system-email:${params.email_key}] disabled for org ${params.org_id}, skipping`);
    return { success: true, skipped: true, reason: "disabled_by_org" };
  }

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    console.error(`[system-email:${params.email_key}] RESEND_API_KEY not configured`);
    return { success: true, skipped: true, reason: "no_resend_key" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${rendered.orgName} <notifications@eventquo.com>`,
        to: recipients,
        subject: rendered.subject,
        html: rendered.html,
      }),
    });
    const text = await res.text();
    console.log(`[system-email:${params.email_key}] Resend status ${res.status}`);

    // Log to email_send_log (best-effort)
    try {
      await supabase.from("email_send_log").insert({
        recipient_email: recipients.join(", "),
        status: res.ok ? "sent" : "failed",
        template_name: params.email_key,
        message_id: null,
        error_message: res.ok ? null : text.slice(0, 500),
        metadata: { org_id: params.org_id ?? null, system_email: true },
      });
    } catch (_logErr) {
      // ignore log failures
    }

    return { success: res.ok, status: res.status, body: text };
  } catch (err) {
    console.error(`[system-email:${params.email_key}] send failed:`, err);
    return { success: false, reason: String(err) };
  }
}
