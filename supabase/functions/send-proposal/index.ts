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

    // Verify caller via getClaims (compatible with new signing keys)
    const authHeader = req.headers.get("Authorization");
    console.log("[send-proposal] hasAuth:", !!authHeader, "len:", authHeader?.length);
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Unauthorized: missing bearer");
    const token = authHeader.replace("Bearer ", "");
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claims, error: claimsErr } = await anonClient.auth.getClaims(token);
    console.log("[send-proposal] claims sub:", claims?.claims?.sub, "err:", claimsErr?.message);
    if (!claims?.claims?.sub) throw new Error("Unauthorized: no claims");


    const { data: p } = await admin.from("proposals").select("*, clients:contact_id(first_name, last_name, email), organizations:org_id(name, brand_color)").eq("id", proposal_id).single();
    if (!p) throw new Error("Proposal not found");
    if (!p.clients?.email) throw new Error("Contact has no email address");

    const appUrl = Deno.env.get("APP_URL") || "https://eventquo.com";
    const link = `${appUrl}/p/${p.public_token}`;

    // Send branded email via Resend
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const orgName = (p as any).organizations?.name || "Your planner";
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
