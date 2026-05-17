import DOMPurify from "dompurify";

/**
 * Sanitize untrusted HTML before rendering via dangerouslySetInnerHTML.
 * Use for inbound emails, admin-authored rich text shown to clients, etc.
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur"],
  });
}
