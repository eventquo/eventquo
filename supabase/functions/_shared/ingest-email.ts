// Shared helper to ingest a Nylas-shaped message into the `emails` table.
// Used by both `email-webhook` (real-time inbound) and `pull-sent-mail` (sent-folder polling).

export interface ConnectedAccount {
  id: string;
  user_id: string;
  email_address: string | null;
}

export interface IngestResult {
  status: "inserted" | "duplicate" | "skipped";
  reason?: string;
  emailId?: string;
}

export function extractEmail(input: unknown): string {
  if (!input) return "";
  if (Array.isArray(input)) return extractEmail(input[0]);
  if (typeof input === "string") {
    const match = input.match(/<([^>]+)>/);
    return (match ? match[1] : input).trim().toLowerCase();
  }
  if (typeof input === "object" && input !== null) {
    const v = (input as any).email || (input as any).address || "";
    return String(v).trim().toLowerCase();
  }
  return "";
}

function extractAllEmails(input: unknown): string[] {
  if (!input) return [];
  const arr = Array.isArray(input) ? input : [input];
  const out: string[] = [];
  for (const item of arr) {
    const e = extractEmail(item);
    if (e) out.push(e);
  }
  return out;
}

/**
 * Ingest a single Nylas message into `emails`.
 * - Dedupes by external_message_id (RFC + Nylas id).
 * - Computes direction by comparing sender to account email.
 * - Matches contact across all `to[]` recipients (case-insensitive).
 */
export async function ingestNylasMessage(
  supabaseAdmin: any,
  account: ConnectedAccount,
  message: any,
): Promise<IngestResult> {
  const accountEmail = (account.email_address || "").toLowerCase();

  const senderEmail = extractEmail(message.from?.[0] || message.from || message.sender);
  const toEmails = extractAllEmails(message.to);
  const ccEmails = extractAllEmails(message.cc);
  const recipientEmail = toEmails[0] || extractEmail(message.recipient) || "";

  const direction: "inbound" | "outbound" =
    senderEmail && senderEmail === accountEmail ? "outbound" : "inbound";

  // Dedup keys
  const rfcMessageId = message.message_id;
  const nylasId = message.id;
  const idsToCheck = [rfcMessageId, nylasId].filter(Boolean);

  for (const checkId of idsToCheck) {
    const { data: existing } = await supabaseAdmin
      .from("emails")
      .select("id")
      .eq("external_message_id", checkId)
      .limit(1);
    if (existing && existing.length > 0) {
      return { status: "duplicate", reason: "external_message_id", emailId: existing[0].id };
    }
  }

  // Catch-all dedup for outbound: same user/recipient/subject within last 5 min
  if (direction === "outbound" && message.subject) {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: recentDup } = await supabaseAdmin
      .from("emails")
      .select("id")
      .eq("user_id", account.user_id)
      .eq("direction", "outbound")
      .eq("subject", message.subject || "")
      .eq("recipient", recipientEmail || "")
      .gte("created_at", fiveMinAgo)
      .limit(1);
    if (recentDup && recentDup.length > 0) {
      return { status: "duplicate", reason: "recent_match", emailId: recentDup[0].id };
    }
  }

  // Contact matching: for outbound, check all to[] recipients; for inbound, check sender.
  let clientId: string | null = null;
  const candidates: string[] =
    direction === "outbound"
      ? [...toEmails, ...ccEmails].filter(Boolean)
      : [senderEmail].filter(Boolean);

  // Only ever match contacts inside the mailbox owner's own organization(s).
  const { data: ownerRoles } = await supabaseAdmin
    .from("user_roles")
    .select("org_id")
    .eq("user_id", account.user_id)
    .eq("role", "admin");
  const ownerOrgIds = (ownerRoles || []).map((r: any) => r.org_id).filter(Boolean);

  if (ownerOrgIds.length > 0) {
    for (const candidate of candidates) {
      const { data: client } = await supabaseAdmin
        .from("clients")
        .select("id")
        .in("org_id", ownerOrgIds)
        .ilike("email", candidate)
        .limit(1);
      if (client && client.length > 0) {
        clientId = client[0].id;
        break;
      }
    }
  }

  // Build the recipient string (comma-joined for multi-recipient sends)
  const recipientStr = toEmails.length > 0 ? toEmails.join(", ") : recipientEmail;
  const ccStr = ccEmails.length > 0 ? ccEmails.join(", ") : null;

  const externalId = rfcMessageId || nylasId || null;
  const messageDate = message.date
    ? new Date(typeof message.date === "number" ? message.date * 1000 : message.date).toISOString()
    : new Date().toISOString();

  const { data: inserted, error: insertErr } = await supabaseAdmin
    .from("emails")
    .insert({
      user_id: account.user_id,
      account_id: account.id,
      external_message_id: externalId,
      thread_id: message.thread_id || null,
      subject: message.subject || "(no subject)",
      body: message.body || message.snippet || "",
      sender: senderEmail || "",
      recipient: recipientStr,
      cc: ccStr,
      direction,
      client_id: clientId,
      received_at: direction === "inbound" ? messageDate : null,
      sent_at: direction === "outbound" ? messageDate : null,
      is_read: direction === "outbound",
    })
    .select("id")
    .single();

  if (insertErr) {
    console.error("ingestNylasMessage insert error:", insertErr);
    return { status: "skipped", reason: insertErr.message };
  }

  return { status: "inserted", emailId: inserted?.id };
}
