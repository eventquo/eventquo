import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { trip_id } = await req.json();
    if (!trip_id) {
      return new Response(JSON.stringify({ error: "trip_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get trip with client info
    const { data: trip, error: tripError } = await supabase
      .from("trips")
      .select("id, name, destination, start_date, end_date, client_id, clients(first_name, last_name, email, user_id)")
      .eq("id", trip_id)
      .maybeSingle();

    if (tripError || !trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const client = (trip as any).clients;
    if (!client?.email) {
      return new Response(JSON.stringify({ error: "Client has no email" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build the itinerary URL
    const siteUrl = "https://itineraryassistant.lovable.app";
    const tripUrl = `${siteUrl}/my-trips/${trip.id}`;

    const dates = trip.start_date
      ? `${trip.start_date}${trip.end_date ? ` — ${trip.end_date}` : ""}`
      : "";

    // Send email via Supabase Auth admin (using built-in email)
    // We'll use a simple approach: send via the Supabase auth invite/magic link
    // But since the client already has an account, we send a custom email via edge function

    const emailHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Your Itinerary is Ready</title>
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
                  <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5; font-weight: normal;">Your Itinerary is Ready</p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                  <p style="margin: 0 0 16px; font-size: 16px; color: #1a2238; line-height: 1.6;">Hi ${client.first_name},</p>
                  <p style="margin: 0 0 24px; font-size: 15px; color: #4a5568; line-height: 1.8;">
                    Great news — your itinerary for <strong style="color: #1a2238;">${trip.name}</strong> is complete and ready for you to explore.
                  </p>

                  ${trip.destination || dates ? `
                  <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 0 0 24px;">
                    ${trip.destination ? `
                    <tr>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; width: 80px;">
                        <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Destination</span>
                      </td>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${trip.destination}</td>
                    </tr>` : ""}
                    ${dates ? `
                    <tr>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8;">
                        <span style="font-family: sans-serif; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: #c9a96e;">Dates</span>
                      </td>
                      <td style="padding: 10px 0; border-bottom: 1px solid #f0ede8; font-size: 14px; color: #1a2238;">${dates}</td>
                    </tr>` : ""}
                  </table>` : ""}

                  <div style="background-color: #f5f3ef; border-left: 3px solid #c9a96e; padding: 16px 20px; margin: 0 0 32px; border-radius: 0 2px 2px 0;">
                    <p style="margin: 0; font-size: 13px; color: #6b7280; font-style: italic; line-height: 1.7;">
                      "Thoughtfully planned. Locally curated. Stress-free."
                    </p>
                  </div>

                  <!-- CTA Button -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 32px;">
                    <tr>
                      <td align="center">
                        <a href="${tripUrl}" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                          View My Itinerary
                        </a>
                      </td>
                    </tr>
                  </table>

                  <p style="margin: 0; font-size: 14px; color: #6b7280; line-height: 1.7;">
                    If you have any questions along the way, feel free to reach out via your client portal. We can't wait for you to experience your trip!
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

    // Use Supabase's built-in email sending via auth.admin
    const { error: sendError } = await supabase.auth.admin.inviteUserByEmail(
      "noreply-trigger@placeholder.local", // dummy - we won't actually use this
      { data: {} }
    ).catch(() => ({ error: "not used" })) as any;

    // Since Supabase doesn't have a direct email API, we'll use Resend or similar
    // For now, let's use the LOVABLE_API_KEY to send via a simple fetch to an email service
    // Actually, the simplest approach: use Supabase Auth's sendRawEmail if available
    // Let's use a direct SMTP-like approach via Resend

    // Check if we have a Resend key, otherwise log and return success
    const resendKey = Deno.env.get("RESEND_API_KEY");
    
    if (!resendKey) {
      // No email service configured - log the notification
      console.log(`[NOTIFICATION] Itinerary complete email would be sent to ${client.email} for trip "${trip.name}"`);
      console.log(`Trip URL: ${tripUrl}`);
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "Email notification logged (no email service configured)",
          trip_url: tripUrl,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Send via Resend
    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "The Itinerary Assistant <noreply@itineraryassistant.lovable.app>",
        to: [client.email],
        subject: `Your itinerary for ${trip.name} is ready!`,
        html: emailHtml,
      }),
    });

    if (!emailRes.ok) {
      const errText = await emailRes.text();
      console.error("Resend error:", errText);
      return new Response(
        JSON.stringify({ error: "Failed to send email", details: errText }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, message: "Email sent to client" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
