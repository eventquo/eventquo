export interface AlertMeta {
  from?: string | null;
  sender?: string | null;
  subject?: string | null;
  preview?: string | null;
  channel?: string | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function truncate(value: string, max = 160): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Small "From / Subject / Preview" block shown under an alert. */
export function detailBlockHtml(meta?: AlertMeta | null): string {
  if (!meta) return "";
  const from = meta.from || meta.sender;
  const rows: string[] = [];
  if (from) {
    rows.push(
      `<p style="margin:0 0 4px;font-size:13px;color:#131919;"><strong>From:</strong> ${escapeHtml(truncate(String(from), 120))}</p>`,
    );
  }
  if (meta.subject) {
    rows.push(
      `<p style="margin:0 0 4px;font-size:13px;color:#131919;"><strong>Subject:</strong> ${escapeHtml(truncate(String(meta.subject), 140))}</p>`,
    );
  }
  if (meta.preview) {
    rows.push(
      `<p style="margin:0;font-size:13px;color:#4a4f4f;line-height:1.5;">${escapeHtml(truncate(String(meta.preview), 220))}</p>`,
    );
  }
  if (rows.length === 0) return "";
  return `<div style="background-color:#faf8f6;border:1px solid #f0ece8;border-radius:6px;padding:14px 16px;margin:0 0 8px;">${rows.join("")}</div>`;
}
