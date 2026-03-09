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

  // Build mailto — use manual encoding to avoid URLSearchParams turning spaces into "+"
  const parts: string[] = [];
  if (subject) parts.push(`subject=${encodeURIComponent(subject)}`);
  parts.push(`body=${encodeURIComponent("** Your formatted email has been copied to clipboard — just paste (Ctrl+V / Cmd+V) here **")}`);
  if (bcc?.length) parts.push(`bcc=${encodeURIComponent(bcc.join(","))}`);

  let mailto = "mailto:";
  if (to) mailto += encodeURIComponent(to);
  if (parts.length) mailto += `?${parts.join("&")}`;

  window.open(mailto, "_blank");
}

function htmlToPlainText(html: string): string {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div.textContent || div.innerText || "";
}
