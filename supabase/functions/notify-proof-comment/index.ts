import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) throw new Error("RESEND_API_KEY not configured");

    const { proof_image_id, comment, sender_role } = await req.json();
    if (!proof_image_id || !comment) throw new Error("Missing required fields");

    const escapeHtml = (s: string) =>
      String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

    // Require an authenticated caller
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user: caller } } = await anonClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get proof image → proof set → trip → client + org
    const { data: img } = await supabaseAdmin
      .from("proof_images")
      .select("id, file_name, proof_set_id, org_id")
      .eq("id", proof_image_id)
      .single();
    if (!img) throw new Error("Proof image not found");

    // Caller must belong to the proof image's org (admin/staff), be super_admin,
    // or be the client this proof belongs to.
    const { data: callerRoles } = await supabaseAdmin
      .from("user_roles").select("org_id, role").eq("user_id", caller.id);
    let allowed = (callerRoles || []).some((r: any) =>
      r.role === "super_admin" || (r.org_id === img.org_id && ["admin", "staff"].includes(r.role)));
    if (!allowed) {
      const { data: callerClient } = await supabaseAdmin
        .from("clients").select("id").eq("user_id", caller.id).eq("org_id", img.org_id).maybeSingle();
      allowed = !!callerClient;
    }
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: ps } = await supabaseAdmin
      .from("proof_sets")
      .select("id, title, trip_id, created_by")
      .eq("id", img.proof_set_id)
      .single();
    if (!ps) throw new Error("Proof set not found");

    const { data: trip } = await supabaseAdmin
      .from("trips")
      .select("id, name, client_id")
      .eq("id", ps.trip_id)
      .single();
    if (!trip) throw new Error("Trip not found");

    // Get org info for branding
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("name, contact_email, automated_emails_paused")
      .eq("id", img.org_id)
      .single();

    if ((org as any)?.automated_emails_paused) {
      return new Response(JSON.stringify({ skipped: true, reason: "automated_emails_paused" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Determine recipient
    let recipientEmail: string | null = null;
    let recipientName = "";

    if (sender_role === "client" || sender_role === "system_approval") {
      // Notify the planner (admin who created the proof set)
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("email, full_name")
        .eq("id", ps.created_by)
        .single();
      recipientEmail = profile?.email || null;
      recipientName = profile?.full_name || "there";
    } else {
      // Notify the client
      const { data: client } = await supabaseAdmin
        .from("clients")
        .select("email, first_name")
        .eq("id", trip.client_id)
        .single();
      recipientEmail = client?.email || null;
      recipientName = client?.first_name || "there";
    }

    if (!recipientEmail) {
      return new Response(JSON.stringify({ skipped: true, reason: "No recipient email" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isApproval = sender_role === "system_approval";
    const subject = isApproval
      ? `✅ Design Approved — ${ps.title}`
      : `💬 New Comment on "${ps.title}" — ${img.file_name}`;

    const senderLabel = sender_role === "client" ? "Client" : sender_role === "system_approval" ? "Client (Approval)" : "Planner";
    const fromEmail = org?.contact_email ? `${org.name} <${org.contact_email}>` : `${org?.name || "EventQuo"} <noreply@eventquo.com>`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 520px; margin: 0 auto; padding: 24px;">
        <h2 style="font-size: 18px; margin: 0 0 8px;">${isApproval ? "🎉 Design Page Approved" : "New Comment"}</h2>
        <p style="color: #666; font-size: 14px; margin: 0 0 16px;">
          ${senderLabel} left ${isApproval ? "an approval" : "a comment"} on <strong>${escapeHtml(ps.title)}</strong> — page <strong>${escapeHtml(img.file_name)}</strong>
        </p>
        <div style="background: ${isApproval ? "#f0fdf4" : "#f8f9fa"}; border: 1px solid ${isApproval ? "#bbf7d0" : "#e5e7eb"}; border-radius: 8px; padding: 16px; margin: 0 0 16px;">
          <p style="margin: 0; font-size: 14px; color: #333;">${escapeHtml(comment)}</p>
        </div>
        <p style="font-size: 13px; color: #999;">Event: ${escapeHtml(trip.name)}</p>
      </div>
    `;

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromEmail,
        to: recipientEmail,
        subject,
        html,
      }),
    });

    if (!emailRes.ok) {
      const err = await emailRes.text();
      console.error("Resend error:", err);
    }

    return new Response(JSON.stringify({ sent: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("notify-proof-comment error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
