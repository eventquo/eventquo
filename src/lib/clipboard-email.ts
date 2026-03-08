/**
 * Copy rich HTML content to clipboard and open mailto with a placeholder body.
 * Most email clients (Gmail, Outlook, Apple Mail) preserve formatting on paste.
 */
export async function copyAndOpenMailto({
  to,
  bcc,
  subject,
  htmlBody,
}: {
  to?: string;
  bcc?: string[];
  subject: string;
  htmlBody: string;
}) {
  // Copy rich text (HTML) to clipboard
  try {
    const blob = new Blob([htmlBody], { type: "text/html" });
    const plainBlob = new Blob([htmlToPlainText(htmlBody)], { type: "text/plain" });
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": blob,
        "text/plain": plainBlob,
      }),
    ]);
  } catch {
    // Fallback: copy plain text
    try {
      await navigator.clipboard.writeText(htmlToPlainText(htmlBody));
    } catch {
      // silently fail
    }
  }

  // Build mailto
  const params = new URLSearchParams();
  if (subject) params.set("subject", subject);
  params.set("body", "** Your formatted email has been copied to clipboard — just paste (Ctrl+V / Cmd+V) here **");

  let mailto = "mailto:";
  if (to) mailto += encodeURIComponent(to);
  if (bcc?.length) params.set("bcc", bcc.join(","));

  const qs = params.toString();
  if (qs) mailto += `?${qs}`;

  window.open(mailto, "_blank");
}

function htmlToPlainText(html: string): string {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div.textContent || div.innerText || "";
}
