/**
 * Email-safe HTML signature renderer.
 *
 * Builds a 2-column table-based signature from a user's profile:
 *   ┌──────┬──────────────────────────────┐
 *   │      │ Name                         │
 *   │ [HC] │ Job Title                    │
 *   │      │ COMPANY                      │
 *   │      │ ─                            │
 *   │      │ ✉ email                      │
 *   │      │ ☎ phone                      │
 *   │      │ 🌐 website                   │
 *   └──────┴──────────────────────────────┘
 *
 * Uses inline styles + <table> layout — the only reliable way to render
 * 2-column emails across Gmail, Outlook, Apple Mail.
 */

export interface ProfileSignatureInput {
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile_phone?: string | null;
  phone_extension?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  website?: string | null;
  avatar_url?: string | null;
}

const ACCENT = "#b8954a"; // gold accent (matches --accent in HSL theme)
const TEXT = "#1a1a1a";
const MUTED = "#666666";
const BORDER = "#e5e5e5";

const escape = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getInitials = (first: string, last: string, email: string) => {
  const a = first.trim().charAt(0);
  const b = last.trim().charAt(0);
  const initials = `${a}${b}`.toUpperCase();
  return initials || email.trim().charAt(0).toUpperCase() || "?";
};

const getFullName = (p: ProfileSignatureInput) => {
  const fromParts = `${(p.first_name || "").trim()} ${(p.last_name || "").trim()}`.trim();
  return fromParts || (p.full_name || "").trim();
};

/**
 * Renders the profile signature as inline-styled HTML.
 * Returns "" if there is not enough data to render meaningfully (no name).
 */
export function buildProfileSignature(profile: ProfileSignatureInput | null | undefined): string {
  if (!profile) return "";

  const name = getFullName(profile);
  const email = (profile.email || "").trim();
  if (!name && !email) return "";

  const title = (profile.job_title || "").trim();
  const company = (profile.company_name || "").trim();
  const phone = (profile.phone || "").trim();
  const ext = (profile.phone_extension || "").trim();
  const mobile = (profile.mobile_phone || "").trim();
  const website = (profile.website || "").trim();
  const avatar = (profile.avatar_url || "").trim();

  const initials = getInitials(profile.first_name || "", profile.last_name || "", email);

  // Left column: avatar image OR initials chip
  // Wrap image in a fixed-size table cell so Gmail/Outlook can't squish it into an oval.
  const avatarCell = avatar
    ? `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;width:72px;height:72px;"><tr><td width="72" height="72" style="width:72px;height:72px;padding:0;line-height:0;font-size:0;"><img src="${escape(avatar)}" alt="${escape(name || "Profile")}" width="72" height="72" style="display:block;width:72px !important;height:72px !important;max-width:72px;max-height:72px;min-width:72px;min-height:72px;border-radius:36px;object-fit:cover;border:2px solid ${BORDER};outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;" /></td></tr></table>`
    : `<div style="width:72px;height:72px;border-radius:36px;background:${ACCENT}1a;color:${ACCENT};font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;line-height:72px;text-align:center;border:2px solid ${ACCENT}33;">${escape(initials)}</div>`;

  // Right column rows
  const rows: string[] = [];

  if (name) {
    rows.push(
      `<div style="font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:500;color:${TEXT};line-height:1.2;margin:0;">${escape(name)}</div>`
    );
  }
  if (title) {
    rows.push(
      `<div style="font-family:Arial,sans-serif;font-size:13px;color:${MUTED};line-height:1.3;margin:2px 0 0 0;">${escape(title)}</div>`
    );
  }
  if (company) {
    rows.push(
      `<div style="font-family:Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${TEXT};margin:6px 0 0 0;">${escape(company)}</div>`
    );
  }

  // Accent divider
  rows.push(`<div style="width:28px;height:2px;background:${ACCENT};margin:10px 0;font-size:0;line-height:0;">&nbsp;</div>`);

  // Lucide-style inline SVG icons (stroke-based, modern, currentColor-driven via accent)
  const svgIcon = (path: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${ACCENT}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;">${path}</svg>`;

  const ICON_MAIL = svgIcon('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>');
  const ICON_PHONE = svgIcon('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>');
  const ICON_SMARTPHONE = svgIcon('<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>');
  const ICON_GLOBE = svgIcon('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>');

  // Contact lines
  const contactLine = (icon: string, text: string, href?: string) => {
    const label = href
      ? `<a href="${escape(href)}" style="color:${MUTED};text-decoration:none;">${escape(text)}</a>`
      : escape(text);
    return `<div style="font-family:Arial,sans-serif;font-size:12px;color:${MUTED};line-height:1.6;margin:0;"><span style="display:inline-block;width:18px;">${icon}</span> ${label}</div>`;
  };

  if (email) {
    rows.push(contactLine(ICON_MAIL, email, `mailto:${email}`));
  }
  if (phone) {
    const phoneText = ext ? `${phone} ext. ${ext}` : phone;
    rows.push(contactLine(ICON_PHONE, phoneText, `tel:${phone.replace(/[^+\d]/g, "")}`));
  }
  if (mobile) {
    rows.push(contactLine(ICON_SMARTPHONE, `${mobile} (mobile)`, `tel:${mobile.replace(/[^+\d]/g, "")}`));
  }
  if (website) {
    const href = website.startsWith("http") ? website : `https://${website}`;
    rows.push(contactLine(ICON_GLOBE, website.replace(/^https?:\/\//, ""), href));
  }

  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;font-family:Arial,sans-serif;margin:0;padding:0;">
  <tr>
    <td valign="top" style="padding:0 16px 0 0;width:72px;">${avatarCell}</td>
    <td valign="top" style="padding:0;border-left:2px solid ${ACCENT}33;padding-left:16px;">${rows.join("")}</td>
  </tr>
</table>`;
}

/**
 * Wraps the signature with a leading separator for appending to email bodies.
 */
export function buildProfileSignatureBlock(profile: ProfileSignatureInput | null | undefined): string {
  const sig = buildProfileSignature(profile);
  if (!sig) return "";
  return `<br/><br/>--<br/>${sig}`;
}
