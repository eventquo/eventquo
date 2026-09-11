// Notifies hello@eventquo.com when a support ticket is created,
// and sends a daily reminder digest of every unresolved ticket.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALERT_TO = "hello@eventquo.com";
const FROM = "EventQuo Support <notifications@eventquo.com>";
const APP_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

async function sendMail(subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.error("RESEND_API_KEY missing");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [ALERT_TO], subject, html }),
  });
  if (!res.ok) console.error("Resend error:", res.status, await res.text());
  return res.ok;
}

function shell(inner: string) {
  return `<div style="font-family:Poppins,Arial,sans-serif;color:#131919;background:#faf7f4;padding:24px;">
    <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2dad4;border-radius:12px;padding:24px;">
      ${inner}
    </div></div>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: any = {};
  try { body = await req.json(); } catch { /* ignore */ }

  const json = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    // ---- Daily digest of unresolved tickets ----
    if (body?.digest === true) {
      const { data: tickets } = await supabase
        .from("support_tickets")
        .select("id, ticket_number, subject, status, priority, requester_email, requester_name, created_at")
        .not("status", "in", '("resolved","closed")')
        .order("created_at", { ascending: true });

      const list = tickets || [];
      if (list.length === 0) return json({ ok: true, open: 0, sent: false });

      const rows = list.map((t: any) => {
        const ageDays = Math.floor(
          (Date.now() - new Date(t.created_at).getTime()) / 86400000,
        );
        return `<tr>
          <td style="padding:8px;border-bottom:1px solid #eee;">#${esc(t.ticket_number)}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">
            <a href="${APP_URL}/super-admin/tickets" style="color:#131919;">${esc(t.subject)}</a><br/>
            <span style="font-size:12px;color:#777;">${esc(t.requester_name || t.requester_email)}</span>
          </td>
          <td style="padding:8px;border-bottom:1px solid #eee;text-transform:capitalize;">${esc(t.status)}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;text-transform:capitalize;">${esc(t.priority)}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${ageDays}d</td>
        </tr>`;
      }).join("");

      await sendMail(
        `⏰ ${list.length} unresolved support ticket${list.length === 1 ? "" : "s"}`,
        shell(`<h2 style="margin:0 0 12px;font-size:18px;">Unresolved support tickets</h2>
          <p style="margin:0 0 16px;color:#555;">These tickets are still open. They'll keep appearing daily until resolved or closed.</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr style="text-align:left;font-size:12px;color:#777;">
              <th style="padding:8px;">#</th><th style="padding:8px;">Subject</th>
              <th style="padding:8px;">Status</th><th style="padding:8px;">Priority</th><th style="padding:8px;">Age</th>
            </tr>${rows}
          </table>
          <p style="margin:20px 0 0;"><a href="${APP_URL}/super-admin/tickets" style="background:#131919;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">Open ticket queue</a></p>`),
      );
      return json({ ok: true, open: list.length, sent: true });
    }

    // ---- New ticket alert ----
    const ticketId = body?.ticket_id;
    if (!ticketId) return json({ error: "ticket_id required" }, 400);

    const { data: t } = await supabase
      .from("support_tickets")
      .select("id, ticket_number, subject, description_html, priority, requester_email, requester_name, requester_role, org_id")
      .eq("id", ticketId)
      .maybeSingle();

    if (!t) return json({ error: "Ticket not found" }, 404);

    let orgName = "Unassigned";
    if ((t as any).org_id) {
      const { data: org } = await supabase
        .from("organizations").select("name").eq("id", (t as any).org_id).maybeSingle();
      orgName = (org as any)?.name || orgName;
    }

    await sendMail(
      `🎫 New ticket #${(t as any).ticket_number}: ${(t as any).subject}`,
      shell(`<h2 style="margin:0 0 12px;font-size:18px;">New support ticket</h2>
        <p style="margin:0 0 6px;"><strong>${esc((t as any).subject)}</strong></p>
        <p style="margin:0 0 16px;font-size:13px;color:#555;">
          From ${esc((t as any).requester_name || (t as any).requester_email)} (${esc((t as any).requester_email)})<br/>
          Role: ${esc((t as any).requester_role)} &nbsp;•&nbsp; Org: ${esc(orgName)} &nbsp;•&nbsp; Priority: ${esc((t as any).priority)}
        </p>
        <div style="background:#faf7f4;border-radius:8px;padding:14px;font-size:14px;">${(t as any).description_html || ""}</div>
        <p style="margin:20px 0 0;"><a href="${APP_URL}/super-admin/tickets" style="background:#131919;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">View ticket</a></p>`),
    );

    return json({ ok: true, ticket_number: (t as any).ticket_number });
  } catch (e) {
    console.error("support-ticket-alert error:", e);
    return json({ error: "Failed" }, 500);
  }
});
