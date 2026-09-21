// Emails hello@eventquo.com when an org admin starts a support chat,
// so the team knows to log into Super Admin and reply.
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
const THROTTLE_MINUTES = 15;

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const json = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const body = await req.json().catch(() => ({} as any));
    const orgId = body?.org_id as string | undefined;
    const preview = String(body?.message ?? "").slice(0, 300);
    if (!orgId) return json({ error: "org_id required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Throttle: only alert once per conversation burst
    const since = new Date(Date.now() - THROTTLE_MINUTES * 60_000).toISOString();
    const { count } = await supabase
      .from("support_messages")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .eq("sender_role", "admin")
      .gte("created_at", since);
    if ((count ?? 0) > 1) return json({ skipped: "throttled" });

    const { data: org } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", orgId)
      .maybeSingle();
    const orgName = org?.name || "An EventQuo account";

    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) return json({ error: "RESEND_API_KEY missing" }, 500);

    const html = `<div style="font-family:Poppins,Arial,sans-serif;color:#131919;background:#faf7f4;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2dad4;border-radius:12px;padding:24px;">
        <h2 style="margin:0 0 8px;font-size:18px;">New support chat from ${esc(orgName)}</h2>
        <p style="margin:0 0 16px;color:#5b5b5b;font-size:14px;">Log into Super Admin and check the support chats to reply.</p>
        ${preview ? `<blockquote style="margin:0 0 16px;padding:12px 14px;background:#faf7f4;border-left:3px solid #e2dad4;font-size:14px;">${esc(preview)}</blockquote>` : ""}
        <a href="${APP_URL}/super-admin/support" style="display:inline-block;background:#131919;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;">Open Super Admin Support</a>
      </div></div>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to: [ALERT_TO],
        subject: `New support chat — ${orgName}`,
        html,
      }),
    });
    if (!res.ok) {
      console.error("Resend error:", res.status, await res.text());
      return json({ error: "send failed" }, 500);
    }
    return json({ sent: true });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
