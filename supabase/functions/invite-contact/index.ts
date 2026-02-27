import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = "https://event-flow-application.lovable.app";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { client_id, trip_id, trip_name } = await req.json();

    if (!client_id) {
      return new Response(JSON.stringify({ error: "client_id is required" }), {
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
      .select("first_name, last_name, email, user_id")
      .eq("id", client_id)
      .maybeSingle();

    if (clientError || !client) {
      return new Response(JSON.stringify({ error: "Contact not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!client.email) {
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "no_email" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // If they already have a user account, no need to invite
    if (client.user_id) {
      // Still send a notification that they've been added to an event
      await sendEventNotificationEmail(client, trip_name || "an event");
      return new Response(JSON.stringify({ success: true, already_registered: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Generate a signup invitation link using Supabase admin API
    const { data: inviteData, error: inviteError } = await supabase.auth.admin.generateLink({
      type: "invite",
      email: client.email,
      options: {
        redirectTo: `${SITE_URL}/auth`,
        data: {
          full_name: `${client.first_name} ${client.last_name}`,
          invited_for_event: trip_name || "",
        },
      },
    });

    if (inviteError) {
      console.error("[invite-contact] Invite error:", inviteError);
      // If user already exists, just send the notification
      if (inviteError.message?.includes("already been registered")) {
        // Link the existing auth user to the client record
        const { data: existingUsers } = await supabase.auth.admin.listUsers();
        const existingUser = existingUsers?.users?.find(u => u.email === client.email);
        if (existingUser) {
          await supabase.from("clients").update({ user_id: existingUser.id }).eq("id", client_id);
        }
        await sendEventNotificationEmail(client, trip_name || "an event");
        return new Response(JSON.stringify({ success: true, already_registered: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: inviteError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Send branded invitation email via Resend
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      console.error("[invite-contact] RESEND_API_KEY not configured");
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "no_resend_key" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // The invite link from generateLink
    const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;

    const emailHtml = buildInviteEmail(client.first_name, trip_name || "your event", actionLink);

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "The Itinerary Assistant <itineraryassistant@gmail.com>",
        to: [client.email],
        subject: `You've been added to ${trip_name || "an event"} — Set up your portal`,
        html: emailHtml,
      }),
    });

    const emailResText = await emailRes.text();
    console.log("[invite-contact] Resend status:", emailRes.status, "body:", emailResText);

    return new Response(JSON.stringify({ success: true, invited: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[invite-contact] Error:", e);
    return new Response(JSON.stringify({ error: "Failed to send invite" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function sendEventNotificationEmail(client: { first_name: string; email: string }, tripName: string) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey || !client.email) return;

  const emailHtml = buildNotificationEmail(client.first_name, tripName);

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "The Itinerary Assistant <itineraryassistant@gmail.com>",
      to: [client.email],
      subject: `You've been added to ${tripName}`,
      html: emailHtml,
    }),
  }).catch(err => console.error("[invite-contact] Notification email failed:", err));
}

function buildInviteEmail(firstName: string, tripName: string, actionLink: string): string {
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>You're Invited</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
        <tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
            <tr>
              <td style="background-color: #1a2238; padding: 32px 40px; text-align: center; border-radius: 2px 2px 0 0;">
                <p style="margin: 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e;">The Itinerary Assistant</p>
                <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: #c9a96e; opacity: 0.5;"></div>
                <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5;">You're Invited</p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                <p style="margin: 0 0 20px; font-size: 16px; color: #1a2238; line-height: 1.6;">
                  Hi ${firstName},
                </p>
                <p style="margin: 0 0 24px; font-size: 15px; color: #4a5568; line-height: 1.7;">
                  You've been added to <strong>${tripName}</strong>. We've set up a personal portal where you can view your itinerary, manage payments, and stay updated on all the details.
                </p>
                <p style="margin: 0 0 28px; font-size: 15px; color: #4a5568; line-height: 1.7;">
                  Click below to create your account and access your portal:
                </p>
                <table width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 32px;">
                  <tr>
                    <td align="center">
                      <a href="${actionLink}" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                        Set Up My Account
                      </a>
                    </td>
                  </tr>
                </table>
                <div style="background-color: #f5f3ef; border-left: 3px solid #c9a96e; padding: 14px 18px; margin: 0 0 24px; border-radius: 0 2px 2px 0;">
                  <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #6b7280; line-height: 1.6;">
                    If the button doesn't work, copy and paste this link into your browser:
                  </p>
                  <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 11px; color: #c9a96e; word-break: break-all;">${actionLink}</p>
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color: #1a2238; padding: 24px 40px; text-align: center; border-radius: 0 0 2px 2px;">
                <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
                  Thoughtfully planned. Locally curated. Stress-free.
                </p>
                <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 10px; color: #4a5568;">
                  © ${new Date().getFullYear()} The Itinerary Assistant · Okanagan, BC
                </p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
}

function buildNotificationEmail(firstName: string, tripName: string): string {
  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Added to Event</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
        <tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
            <tr>
              <td style="background-color: #1a2238; padding: 32px 40px; text-align: center; border-radius: 2px 2px 0 0;">
                <p style="margin: 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e;">The Itinerary Assistant</p>
                <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: #c9a96e; opacity: 0.5;"></div>
                <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5;">Event Update</p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                <p style="margin: 0 0 20px; font-size: 16px; color: #1a2238; line-height: 1.6;">
                  Hi ${firstName},
                </p>
                <p style="margin: 0 0 24px; font-size: 15px; color: #4a5568; line-height: 1.7;">
                  You've been added to <strong>${tripName}</strong>. Log in to your portal to view the latest details.
                </p>
                <table width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 32px;">
                  <tr>
                    <td align="center">
                      <a href="${"https://event-flow-application.lovable.app"}/my-trips" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                        View My Portal
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="background-color: #1a2238; padding: 24px 40px; text-align: center; border-radius: 0 0 2px 2px;">
                <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
                  Thoughtfully planned. Locally curated. Stress-free.
                </p>
                <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 10px; color: #4a5568;">
                  © ${new Date().getFullYear()} The Itinerary Assistant · Okanagan, BC
                </p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
}
