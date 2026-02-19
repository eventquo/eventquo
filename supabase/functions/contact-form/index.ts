import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = "https://itineraryassistant.lovable.app";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { first_name, last_name, email, phone, message } = await req.json();

    if (!first_name?.trim() || !last_name?.trim() || !email?.trim()) {
      return new Response(JSON.stringify({ error: "Name and email are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { error } = await supabase.from("clients").insert({
      first_name: first_name.trim(),
      last_name: last_name.trim(),
      email: email.trim(),
      phone: phone?.trim() || null,
      notes: message?.trim() || null,
      client_type: "lead",
    });

    if (error) throw error;

    // Notify admins about new lead
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const { data: adminRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");

      const adminEmails: string[] = [];
      for (const role of adminRoles || []) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("email")
          .eq("id", role.user_id)
          .maybeSingle();
        if (profile?.email) adminEmails.push(profile.email);
      }

      if (adminEmails.length) {
        const clientName = `${first_name.trim()} ${last_name.trim()}`;
        const emailHtml = `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"></head>
          <body style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #faf9f6; color: #1a2238;">
            <div style="text-align: center; margin-bottom: 30px;">
              <h1 style="font-size: 24px; font-weight: 500; color: #1a2238; margin: 0;">New Lead Inquiry</h1>
            </div>
            <div style="background: white; border: 1px solid #e5e2db; padding: 30px; border-radius: 2px;">
              <p style="margin-top: 0;"><strong>${clientName}</strong> submitted a contact form.</p>
              <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
                <tr><td style="padding: 6px 0; color: #6b7280;">Email</td><td style="padding: 6px 0;">${email.trim()}</td></tr>
                ${phone?.trim() ? `<tr><td style="padding: 6px 0; color: #6b7280;">Phone</td><td style="padding: 6px 0;">${phone.trim()}</td></tr>` : ""}
              </table>
              ${message?.trim() ? `<div style="background: #f5f3ef; padding: 16px; border-radius: 2px; margin: 20px 0; font-style: italic; color: #4a5568;">"${message.trim().substring(0, 300)}"</div>` : ""}
              <div style="text-align: center; margin: 30px 0;">
                <a href="${SITE_URL}/admin/clients" style="display: inline-block; background: #c9a96e; color: #1a2238; padding: 14px 32px; text-decoration: none; font-size: 13px; letter-spacing: 2px; text-transform: uppercase; font-family: sans-serif; font-weight: 600; border-radius: 2px;">
                  View Clients
                </a>
              </div>
              <p style="margin-bottom: 0; color: #6b7280; font-size: 14px;">— The Itinerary Assistant</p>
            </div>
            <p style="text-align: center; font-size: 12px; color: #9ca3af; margin-top: 20px;">
              © ${new Date().getFullYear()} The Itinerary Assistant
            </p>
          </body>
          </html>
        `;

        fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "The Itinerary Assistant <onboarding@resend.dev>",
            to: adminEmails,
            subject: `New lead: ${clientName}`,
            html: emailHtml,
          }),
        }).catch((err) => console.error("[CONTACT NOTIFY] Failed:", err));
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Contact form error:", e);
    return new Response(JSON.stringify({ error: "Failed to submit" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
