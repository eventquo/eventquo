import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { client_id, trip_id, trip_name, portal_only } = await req.json();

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
      .select("first_name, last_name, email, user_id, has_portal_access")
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

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      console.error("[invite-contact] RESEND_API_KEY not configured");
      return new Response(JSON.stringify({ success: true, skipped: true, reason: "no_resend_key" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Portal-only invitation flow
    if (portal_only) {
      // If they already have a user account, send portal access email
      if (client.user_id) {
        await sendPortalAccessEmail(client.first_name, client.email, resendKey);
        // Update invite timestamp
        await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);
        return new Response(JSON.stringify({ success: true, already_registered: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Generate a signup invitation link
      const { data: inviteData, error: inviteError } = await supabase.auth.admin.generateLink({
        type: "invite",
        email: client.email,
        options: {
          redirectTo: `${SITE_URL}/auth`,
          data: {
            full_name: `${client.first_name} ${client.last_name}`,
          },
        },
      });

      if (inviteError) {
        console.error("[invite-contact] Invite error:", inviteError);
        if (inviteError.message?.includes("already been registered")) {
          const { data: existingUsers } = await supabase.auth.admin.listUsers();
          const existingUser = existingUsers?.users?.find((u: any) => u.email === client.email);
          if (existingUser) {
            await supabase.from("clients").update({ user_id: existingUser.id }).eq("id", client_id);
          }
          await sendPortalAccessEmail(client.first_name, client.email, resendKey);
          await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);
          return new Response(JSON.stringify({ success: true, already_registered: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: inviteError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;
      const emailHtml = buildPortalInviteEmail(client.first_name, actionLink);

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "EventQuo <notifications@eventquo.com>",
          to: [client.email],
          subject: `Your Client Portal is Ready — Set Up Your Account`,
          html: emailHtml,
        }),
      });

      // Update invite timestamp
      await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);

      return new Response(JSON.stringify({ success: true, invited: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- Original event-based invitation flow ----

    // If they already have a user account, send event notification
    if (client.user_id) {
      await sendEventNotificationEmail(client, trip_name || "an event", resendKey);
      return new Response(JSON.stringify({ success: true, already_registered: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Generate a signup invitation link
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
      if (inviteError.message?.includes("already been registered")) {
        const { data: existingUsers } = await supabase.auth.admin.listUsers();
        const existingUser = existingUsers?.users?.find((u: any) => u.email === client.email);
        if (existingUser) {
          await supabase.from("clients").update({ user_id: existingUser.id }).eq("id", client_id);
        }
        await sendEventNotificationEmail(client, trip_name || "an event", resendKey);
        return new Response(JSON.stringify({ success: true, already_registered: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: inviteError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const actionLink = inviteData?.properties?.action_link || `${SITE_URL}/auth`;
    const emailHtml = buildInviteEmail(client.first_name, trip_name || "your event", actionLink);

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "EventQuo <notifications@eventquo.com>",
        to: [client.email],
        subject: `You've been added to ${trip_name || "an event"} — Set up your portal`,
        html: emailHtml,
      }),
    });

    // Update invite timestamp
    await supabase.from("clients").update({ portal_invite_sent_at: new Date().toISOString() }).eq("id", client_id);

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

async function sendEventNotificationEmail(client: { first_name: string; email: string }, tripName: string, resendKey: string) {
  if (!client.email) return;
  const emailHtml = buildNotificationEmail(client.first_name, tripName);
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "EventQuo <notifications@eventquo.com>",
      to: [client.email],
      subject: `You've been added to ${tripName}`,
      html: emailHtml,
    }),
  }).catch(err => console.error("[invite-contact] Notification email failed:", err));
}

async function sendPortalAccessEmail(firstName: string, email: string, resendKey: string) {
  const emailHtml = buildPortalAccessEmail(firstName);
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "EventQuo <notifications@eventquo.com>",
      to: [email],
      subject: `Your Client Portal — Quick Access Link`,
      html: emailHtml,
    }),
  }).catch(err => console.error("[invite-contact] Portal access email failed:", err));
}

function emailShell(heading: string, bodyContent: string, footerNote?: string): string {
  const logoUrl = "https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${heading}</title></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins','Raleway','Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;padding:40px 20px;"><tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:8px;padding:40px 32px;">
<tr><td style="text-align:center;padding-bottom:24px;"><img src="${logoUrl}" alt="EventQuo" width="160" style="display:block;margin:0 auto;" /></td></tr>
<tr><td style="border-top:1px solid #f0ece8;margin:0;padding:0;height:1px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding-top:24px;">
<h1 style="font-size:24px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">${heading}</h1>
${bodyContent}
</td></tr>
<tr><td style="border-top:1px solid #f0ece8;padding-top:24px;">
${footerNote ? `<p style="font-size:12px;color:#8a8f8f;margin:0 0 8px;line-height:1.5;">${footerNote}</p>` : ""}
<p style="font-size:11px;color:#b0b5b5;margin:0;letter-spacing:0.02em;">© EventQuo · Thoughtfully planned. Locally curated.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function emailButton(label: string, href: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td align="center">
<a href="${href}" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">${label}</a>
</td></tr></table>`;
}

function emailText(content: string): string {
  return `<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">${content}</p>`;
}

function buildPortalInviteEmail(firstName: string, actionLink: string): string {
  return emailShell("Your Client Portal is Ready", `
${emailText(`Hi ${firstName},`)}
${emailText("Your personal Client Portal is ready! From here you can view your events, manage payments, sign agreements, and stay updated on all the details.")}
${emailText("Click below to create your account and access your portal:")}
${emailButton("Set Up My Account", actionLink)}
${emailText(`<span style="font-size:12px;color:#8a8f8f;">If the button doesn't work, copy and paste this link into your browser: <a href="${actionLink}" style="color:#131919;">${actionLink}</a></span>`)}
  `, "If you weren't expecting this invitation, you can safely ignore this email.");
}

function buildPortalAccessEmail(firstName: string): string {
  return emailShell("Your Client Portal — Quick Access", `
${emailText(`Hi ${firstName},`)}
${emailText("Here's your quick access link to your Client Portal. From here you can view your events, manage payments, sign agreements, and stay updated.")}
${emailButton("Access My Portal", "https://eventquo.com/auth")}
${emailText(`<span style="font-size:12px;color:#8a8f8f;">Bookmark this link for quick access anytime: <a href="https://eventquo.com/auth" style="color:#131919;">https://eventquo.com/auth</a></span>`)}
  `);
}

function buildInviteEmail(firstName: string, tripName: string, actionLink: string): string {
  return emailShell(`You've been added to ${tripName}`, `
${emailText(`Hi ${firstName},`)}
${emailText(`You've been added to <strong>${tripName}</strong>. We've set up a personal portal where you can view your itinerary, manage payments, and stay updated on all the details.`)}
${emailText("Click below to create your account and access your portal:")}
${emailButton("Set Up My Account", actionLink)}
${emailText(`<span style="font-size:12px;color:#8a8f8f;">If the button doesn't work, copy and paste this link into your browser: <a href="${actionLink}" style="color:#131919;">${actionLink}</a></span>`)}
  `, "If you weren't expecting this invitation, you can safely ignore this email.");
}

function buildNotificationEmail(firstName: string, tripName: string): string {
  return emailShell(`You've been added to ${tripName}`, `
${emailText(`Hi ${firstName},`)}
${emailText(`You've been added to <strong>${tripName}</strong>. Log in to your portal to view the latest details.`)}
${emailButton("View My Portal", "https://eventquo.com/auth")}
  `);
}