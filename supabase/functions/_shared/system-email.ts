// Shared helper for sending customizable system emails.
// Loads org-level overrides from system_email_settings, falls back to
// global defaults from system_email_definitions, substitutes {{tokens}},
// wraps in a branded shell, and sends via Resend.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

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
  const accent = opts.brandColor || "#c9a96e";
  const logoBlock = opts.logoUrl
    ? `<img src="${opts.logoUrl}" alt="${escapeHtml(opts.orgName)}" style="max-height: 40px; max-width: 180px; display: inline-block;" />`
    : `<p style="margin: 0; font-family: Georgia, serif; font-size: 14px; letter-spacing: 4px; text-transform: uppercase; color: ${accent};">${escapeHtml(opts.orgName)}</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(opts.orgName)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
  ${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</div>` : ""}
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
        <tr>
          <td style="background-color: #1a2238; padding: 28px 40px; text-align: center; border-radius: 2px 2px 0 0;">
            ${logoBlock}
            <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: ${accent}; opacity: 0.5;"></div>
          </td>
        </tr>
        <tr>
          <td style="background-color: #ffffff; padding: 36px 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db; font-family: Georgia, 'Times New Roman', serif; font-size: 15px; line-height: 1.7; color: #1a2238;">
            ${opts.bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="background-color: #1a2238; padding: 20px 40px; text-align: center; border-radius: 0 0 2px 2px;">
            <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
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
      .select("name, logo_url, brand_color")
      .eq("id", params.org_id)
      .maybeSingle();
    if (org) {
      orgName = org.name || orgName;
      logoUrl = org.logo_url ?? null;
      brandColor = org.brand_color ?? null;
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
