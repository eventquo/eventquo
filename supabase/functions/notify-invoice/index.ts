import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = "https://itineraryassistant.lovable.app";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { client_id, amount, currency, package_type, due_date, trip_id } = await req.json();

    if (!client_id || !amount) {
      return new Response(JSON.stringify({ error: "client_id and amount are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get client info
    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("first_name, last_name, email")
      .eq("id", client_id)
      .maybeSingle();

    if (clientError || !client) {
      console.error("Client not found:", clientError);
      return new Response(JSON.stringify({ error: "Client not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!client.email) {
      console.log("Client has no email, skipping notification");
      return new Response(JSON.stringify({ success: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get trip name if trip_id provided
    let tripName = "";
    if (trip_id) {
      const { data: trip } = await supabase.from("trips").select("name").eq("id", trip_id).maybeSingle();
      if (trip) tripName = trip.name;
    }

    const formattedAmount = new Intl.NumberFormat("en-CA", { style: "currency", currency: (currency || "cad").toUpperCase() }).format(amount);
    const clientName = `${client.first_name} ${client.last_name}`;
    const dueDateFormatted = due_date
      ? new Date(due_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : null;

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      console.error("RESEND_API_KEY not configured");
      return new Response(JSON.stringify({ success: true, skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const emailHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>New Invoice</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
          <tr><td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

              <!-- Header -->
              <tr>
                <td style="background-color: #1a2238; padding: 32px 40px; text-align: center; border-radius: 2px 2px 0 0;">
                  <p style="margin: 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e;">The Itinerary Assistant</p>
                  <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: #c9a96e; opacity: 0.5;"></div>
                  <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5; font-weight: normal;">
                    New Invoice
                  </p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                  <p style="margin: 0 0 20px; font-size: 16px; color: #1a2238; line-height: 1.6;">
                    Hi ${client.first_name},
                  </p>
                  <p style="margin: 0 0 24px; font-size: 15px; color: #4a5568; line-height: 1.7;">
                    A new invoice has been created for your account. You can view and pay it directly from your trip portal.
                  </p>

                  <!-- Invoice Amount -->
                  <div style="background-color: #f5f3ef; border-radius: 2px; padding: 24px; text-align: center; margin: 0 0 24px;">
                    <p style="margin: 0 0 4px; font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Amount Due</p>
                    <p style="margin: 0; font-size: 32px; font-weight: bold; color: #1a2238;">${formattedAmount}</p>
                  </div>

                  <!-- Details table -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 0 0 24px;">
                    ${package_type ? `
                    <tr>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; width: 100px;">
                        <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Description</span>
                      </td>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${package_type}</td>
                    </tr>` : ""}
                    ${tripName ? `
                    <tr>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8;">
                        <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Trip</span>
                      </td>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${tripName}</td>
                    </tr>` : ""}
                    ${dueDateFormatted ? `
                    <tr>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8;">
                        <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Due Date</span>
                      </td>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${dueDateFormatted}</td>
                    </tr>` : ""}
                  </table>

                  <!-- CTA Button -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin: 8px 0;">
                    <tr>
                      <td align="center">
                        <a href="${SITE_URL}/my-trips" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                          View &amp; Pay Invoice
                        </a>
                      </td>
                    </tr>
                  </table>

                  <p style="margin: 20px 0 0; font-size: 13px; color: #888; line-height: 1.6; text-align: center;">
                    You can pay by credit card or Interac e-Transfer directly from your portal.
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color: #1a2238; padding: 24px 40px; text-align: center; border-radius: 0 0 2px 2px;">
                  <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
                    Thoughtfully planned. Locally curated. Stress-free.
                  </p>
                  <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 10px; color: #4a5568;">
                    © ${new Date().getFullYear()} The Itinerary Assistant &nbsp;·&nbsp; Okanagan, BC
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
          from: "The Itinerary Assistant <onboarding@resend.dev>",
          to: [client.email],
          subject: `New Invoice: ${formattedAmount} — The Itinerary Assistant`,
          html: emailHtml,
        }),
      });
      const emailResText = await emailRes.text();
      console.log("[INVOICE NOTIFY] Resend status:", emailRes.status, "body:", emailResText);
    } catch (err) {
      console.error("[INVOICE NOTIFY] Failed:", err);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("notify-invoice error:", e);
    return new Response(JSON.stringify({ error: "Failed to send notification" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
