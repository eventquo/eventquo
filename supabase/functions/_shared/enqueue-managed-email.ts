import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const SENDER_DOMAIN = "notify.eventquo.com";

export async function enqueueManagedEmail(
  supabase: ReturnType<typeof createClient>,
  input: {
    to: string;
    subject: string;
    html: string;
    label: string;
    fromName?: string;
    text?: string;
  },
): Promise<void> {
  const messageId = crypto.randomUUID();
  const unsubscribeToken = crypto.randomUUID();
  const { error: unsubscribeError } = await supabase.from("email_unsubscribe_tokens").insert({
    email: input.to,
    token: unsubscribeToken,
    used_at: null,
    org_id: null,
  });
  if (unsubscribeError) throw new Error(`Failed to create unsubscribe token: ${unsubscribeError.message}`);

  const { error: logError } = await supabase.from("email_send_log").insert({
    message_id: messageId,
    template_name: input.label,
    recipient_email: input.to,
    status: "pending",
  });

  if (logError) throw new Error(`Failed to log email: ${logError.message}`);

  const { error: enqueueError } = await supabase.rpc("enqueue_email", {
    queue_name: "transactional_emails",
    payload: {
      message_id: messageId,
      idempotency_key: messageId,
      to: input.to,
      from: `${input.fromName || "EventQuo"} <notifications@eventquo.com>`,
      sender_domain: SENDER_DOMAIN,
      subject: input.subject,
      html: input.html,
      text: input.text || input.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || input.subject,
      purpose: "transactional",
      label: input.label,
      unsubscribe_token: unsubscribeToken,
      queued_at: new Date().toISOString(),
    },
  });

  if (enqueueError) {
    await supabase.from("email_send_log").insert({
      message_id: messageId,
      template_name: input.label,
      recipient_email: input.to,
      status: "failed",
      error_message: enqueueError.message,
    });
    throw new Error(`Failed to enqueue email: ${enqueueError.message}`);
  }
}