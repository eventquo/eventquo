// Inbound email webhook for the Support Ticketing system.
// Accepts payloads from the Cloudflare Email Worker (preferred) and from
// Postmark / Mailgun / SendGrid Inbound Parse-style providers.
//
// Behavior:
//   - If subject matches /\[Ticket #(\d+)\]/ -> append a reply message to that ticket.
//   - Otherwise -> create a new ticket and first message.
//   - Requester is resolved by sender email across profiles/clients/vendors/partner_users
//     and the ticket is scoped to that user's org when found. If not found, the ticket
//     lands unassigned in the super-admin "Unassigned" queue with org_id null.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-eq-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function extractSender(p: any): string | null {
  const raw =
    p?.from ?? p?.From ?? p?.sender ?? p?.FromFull?.Email ?? p?.headers?.from ?? null;
  if (!raw) return null;
  const m = String(raw).match(/<([^>]+)>/);
  return (m ? m[1] : String(raw)).trim().toLowerCase();
}

function extractSubject(p: any): string {
  return String(p?.subject ?? p?.Subject ?? p?.headers?.subject ?? "(no subject)").trim();
}

function extractName(p: any): string | null {
  const raw = p?.from ?? p?.From ?? p?.FromFull?.Name ?? null;
  if (!raw) return null;
  const m = String(raw).match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : null;
}

function extractBodyHtml(p: any): string {
  if (typeof p?.html === "string" && p.html.length) return p.html;
  if (typeof p?.HtmlBody === "string" && p.HtmlBody.length) return p.HtmlBody;
  const text =
    p?.text ?? p?.TextBody ?? p?.body_plain ?? p?.body ?? p?.plain ?? "";
  return String(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!)))
    .join("<br/>");
}

function extractMessageId(p: any): string | null {
  return p?.message_id ?? p?.MessageID ?? p?.headers?.["message-id"] ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Optional shared secret (set INBOUND_SHARED_SECRET to enforce).
  const expectedSecret = Deno.env.get("INBOUND_SHARED_SECRET");
  if (expectedSecret) {
    const provided = req.headers.get("x-eq-secret");
    let bodySecret: string | null = null;
    try {
      const peek = await req.clone().json();
      if (typeof peek?._secret === "string") bodySecret = peek._secret;
    } catch { /* ignore */ }
    if (provided !== expectedSecret && bodySecret !== expectedSecret) {
      return new Response(JSON.stringify({ error: "Invalid or missing secret" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const sender = extractSender(payload);
  if (!sender) {
    return new Response(JSON.stringify({ error: "Could not determine sender" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const subject = extractSubject(payload);
  const bodyHtml = extractBodyHtml(payload);
  const externalMessageId = extractMessageId(payload);
  const senderName = extractName(payload);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Resolve requester identity (best-effort, never blocks ticket creation).
  let requesterUserId: string | null = null;
  let requesterRole: string = "external";
  let orgId: string | null = null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id, org_id, full_name")
    .eq("email", sender)
    .maybeSingle();
  if (profile) {
    requesterUserId = (profile as any).user_id;
    orgId = (profile as any).org_id ?? null;
    requesterRole = "admin";
  }

  if (!orgId) {
    const { data: client } = await supabase
      .from("clients")
      .select("id, org_id, user_id")
      .eq("email", sender)
      .maybeSingle();
    if (client) {
      orgId = (client as any).org_id ?? null;
      requesterUserId = requesterUserId ?? (client as any).user_id ?? null;
      requesterRole = "client";
    }
  }

  if (!orgId) {
    const { data: vendor } = await supabase
      .from("vendors")
      .select("id, org_id, user_id, contact_email")
      .or(`contact_email.eq.${sender},email.eq.${sender}`)
      .maybeSingle();
    if (vendor) {
      orgId = (vendor as any).org_id ?? null;
      requesterUserId = requesterUserId ?? (vendor as any).user_id ?? null;
      requesterRole = "vendor";
    }
  }

  if (!orgId) {
    const { data: pu } = await supabase
      .from("partner_users")
      .select("user_id, partner_id")
      .eq("email", sender)
      .maybeSingle();
    if (pu) {
      requesterUserId = requesterUserId ?? (pu as any).user_id ?? null;
      requesterRole = "partner_admin";
    }
  }

  // Reply detection: [Ticket #N]
  const replyMatch = subject.match(/\[Ticket #(\d+)\]/i);
  if (replyMatch) {
    const ticketNumber = parseInt(replyMatch[1], 10);
    const { data: ticket } = await supabase
      .from("support_tickets")
      .select("id, status")
      .eq("ticket_number", ticketNumber)
      .maybeSingle();

    if (ticket) {
      // Dedupe by external message id.
      if (externalMessageId) {
        const { data: existing } = await supabase
          .from("support_ticket_messages")
          .select("id")
          .eq("email_message_id", externalMessageId)
          .maybeSingle();
        if (existing) {
          return new Response(JSON.stringify({ ok: true, deduped: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      await supabase.from("support_ticket_messages").insert({
        ticket_id: (ticket as any).id,
        author_user_id: requesterUserId,
        author_role: requesterRole,
        body_html: bodyHtml,
        is_internal_note: false,
        email_message_id: externalMessageId,
      });

      // Re-open if it was resolved/closed.
      if (["resolved", "closed"].includes((ticket as any).status)) {
        await supabase
          .from("support_tickets")
          .update({ status: "open" })
          .eq("id", (ticket as any).id);
      }

      return new Response(
        JSON.stringify({ ok: true, mode: "reply", ticket_id: (ticket as any).id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    // Fall through to create a new ticket if number not found.
  }

  // Create a new ticket.
  const { data: created, error: createErr } = await supabase
    .from("support_tickets")
    .insert({
      org_id: orgId,
      requester_user_id: requesterUserId,
      requester_email: sender,
      requester_name: senderName,
      requester_role: requesterRole,
      subject,
      description_html: bodyHtml,
      status: "open",
      priority: "normal",
      source: "email",
      external_message_id: externalMessageId,
    })
    .select("id, ticket_number")
    .single();

  if (createErr) {
    console.error("support-inbound-email create error:", createErr);
    return new Response(
      JSON.stringify({ error: "Failed to create ticket", details: createErr.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  await supabase.from("support_ticket_messages").insert({
    ticket_id: (created as any).id,
    author_user_id: requesterUserId,
    author_role: requesterRole,
    body_html: bodyHtml,
    is_internal_note: false,
    email_message_id: externalMessageId,
  });

  return new Response(
    JSON.stringify({
      ok: true,
      mode: "new",
      ticket_id: (created as any).id,
      ticket_number: (created as any).ticket_number,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
