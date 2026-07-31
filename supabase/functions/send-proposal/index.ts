import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { proposal_id } = await req.json();
    if (!proposal_id) throw new Error("proposal_id required");

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Verify caller
    const authHeader = req.headers.get("Authorization");
    console.log("[send-proposal] hasAuth:", !!authHeader, "len:", authHeader?.length);
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Unauthorized: missing bearer");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    console.log("[send-proposal] user:", userData?.user?.id, "err:", userErr?.message);
    if (!userData?.user?.id) throw new Error("Unauthorized: " + (userErr?.message || "no user"));




    const { data: p, error: pErr } = await admin.from("proposals").select("*, clients:contact_id(first_name, last_name, email)").eq("id", proposal_id).single();
    console.log("[send-proposal] proposal err:", pErr?.message, "hasContact:", !!p?.clients);
    if (!p) throw new Error("Proposal not found: " + (pErr?.message || ""));
    if (!p.clients?.email) throw new Error("Contact has no email address");

    // Caller must belong to the proposal's org (or be super_admin)
    const { data: callerRoles } = await admin
      .from("user_roles").select("org_id, role").eq("user_id", userData.user.id);
    const allowed = (callerRoles || []).some((r: any) =>
      r.role === "super_admin" || (r.org_id === p.org_id && ["admin", "staff"].includes(r.role)));
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: org } = await admin.from("organizations").select("name, brand_color").eq("id", p.org_id).single();

    const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";
    const link = `${appUrl}/p/${p.public_token}`;

    // Send branded email via Resend
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const orgName = org?.name || "Your planner";
      const html = `
        <div style="font-family: -apple-system, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
          <h2 style="color:#131919;">Hi ${p.clients.first_name},</h2>
          <p>${orgName} put together a proposal for you: <strong>${p.title}</strong>.</p>
          <p>Review the details, optional add-ons, and approve when you're ready.</p>
          <p style="margin: 28px 0;">
            <a href="${link}" style="background:#131919;color:#e2dad4;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:600;">View Proposal</a>
          </p>
          <p style="color:#666;font-size:12px;">Or open this link: ${link}</p>
        </div>
      `;
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `${orgName} <noreply@eventquo.com>`,
          to: [p.clients.email],
          subject: `Your proposal from ${orgName}: ${p.title}`,
          html,
        }),
      });
    }

    await admin.from("proposals").update({
      status: p.status === "draft" ? "sent" : p.status,
      sent_at: new Date().toISOString(),
    }).eq("id", proposal_id);

    await admin.from("proposal_activity").insert({
      proposal_id, event: "sent", actor: "admin", meta: { to: p.clients.email },
    });

    return new Response(JSON.stringify({ ok: true, link }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
