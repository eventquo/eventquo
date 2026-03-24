import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { first_name, last_name, email, phone, message, source } = await req.json();
    const is50OffSubscriber = source === "exit_intent_50off";

    if (!first_name?.trim() || !email?.trim()) {
      return new Response(JSON.stringify({ error: "Name and email are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch site settings for notification emails and default org
    let notifyEmails = ["eventquocrm@gmail.com"];
    let defaultOrgId: string | null = null;

    try {
      const { data: settings } = await supabase.from("site_settings").select("key, value");
      if (settings) {
        const emailSetting = settings.find((s: any) => s.key === "form_notification_emails");
        const orgSetting = settings.find((s: any) => s.key === "default_lead_org_id");
        if (emailSetting?.value) {
          const parsed = typeof emailSetting.value === "string" ? JSON.parse(emailSetting.value) : emailSetting.value;
          if (Array.isArray(parsed) && parsed.length > 0) notifyEmails = parsed;
        }
        if (orgSetting?.value) {
          const orgVal = typeof orgSetting.value === "string" ? orgSetting.value.replace(/"/g, "") : String(orgSetting.value);
          if (orgVal && orgVal !== "00000000-0000-0000-0000-000000000000") defaultOrgId = orgVal;
        }
      }
    } catch (e) {
      console.error("[CONTACT-FORM] Failed to fetch site_settings:", e);
    }

    const { error } = await supabase.from("clients").insert({
      first_name: first_name.trim(),
      last_name: (last_name || "").trim() || null,
      email: email.trim(),
      phone: phone?.trim() || null,
      notes: is50OffSubscriber
        ? `🎟️ 50% OFF SUBSCRIBER\n${message?.trim() || ""}`
        : message?.trim() || null,
      client_type: "lead",
      source: source || "website",
      org_id: defaultOrgId,
    });

    if (error) throw error;

    // Trigger flow processing for new contact
    try {
      await fetch(`${supabaseUrl}/functions/v1/process-flows`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({}),
      });
    } catch (_) { /* best-effort */ }

    // Notify team about new lead
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const clientName = `${first_name.trim()} ${(last_name || "").trim()}`.trim();
        const emailHtml = `
          <!DOCTYPE html>
          <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${is50OffSubscriber ? "New 50% Off Subscriber" : "New Lead Inquiry"}</title>
          </head>
          <body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
            <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
              <tr><td align="center">
                <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

                  <!-- Header -->
                  <tr>
                    <td style="background-color: #1a2238; padding: 32px 40px; text-align: center; border-radius: 2px 2px 0 0;">
                      <p style="margin: 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e;">EventQuo</p>
                      <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: #c9a96e; opacity: 0.5;"></div>
                      <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5; font-weight: normal;">
                        ${is50OffSubscriber ? "🎟️ New 50% Off Subscriber" : "New Lead Inquiry"}
                      </p>
                    </td>
                  </tr>

                  <!-- Body -->
                  <tr>
                    <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                      <p style="margin: 0 0 20px; font-size: 16px; color: #1a2238; line-height: 1.6;">
                        <strong>${clientName}</strong> ${is50OffSubscriber ? "subscribed for the 50% off first itinerary draft offer." : "submitted a contact form on EventQuo."}
                      </p>

                      <!-- Details table -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 20px 0;">
                        <tr>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; width: 80px;">
                            <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Email</span>
                          </td>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${email.trim()}</td>
                        </tr>
                        ${phone?.trim() ? `
                        <tr>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8;">
                            <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Phone</span>
                          </td>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${phone.trim()}</td>
                        </tr>` : ""}
                        ${source ? `
                        <tr>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8;">
                            <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Source</span>
                          </td>
                          <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${source}</td>
                        </tr>` : ""}
                      </table>

                      ${message?.trim() ? `
                      <div style="background-color: #f5f3ef; border-left: 3px solid #c9a96e; padding: 16px 20px; margin: 24px 0; border-radius: 0 2px 2px 0;">
                        <p style="margin: 0; font-style: italic; color: #4a5568; font-size: 14px; line-height: 1.7;">"${message.trim().substring(0, 300)}"</p>
                      </div>` : ""}

                      <!-- CTA Button -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin: 32px 0 8px;">
                        <tr>
                          <td align="center">
                            <a href="${SITE_URL}/admin/clients" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                              View in CRM
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="background-color: #1a2238; padding: 24px 40px; text-align: center; border-radius: 0 0 2px 2px;">
                      <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
                        Thoughtfully planned. Locally curated. Stress-free.
                      </p>
                      <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 10px; color: #4a5568;">
                        © ${new Date().getFullYear()} EventQuo
                      </p>
                    </td>
                  </tr>

                </table>
              </td></tr>
            </table>
          </body>
          </html>
        `;

        try {
          const emailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "EventQuo <notifications@eventquo.com>",
              to: notifyEmails,
              subject: is50OffSubscriber ? `🎟️ 50% Off Subscriber: ${clientName}` : `New lead: ${clientName}`,
              html: emailHtml,
            }),
          });
          const emailResText = await emailRes.text();
          console.log("[CONTACT NOTIFY] Resend status:", emailRes.status, "body:", emailResText);
        } catch (err) {
          console.error("[CONTACT NOTIFY] Failed:", err);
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
