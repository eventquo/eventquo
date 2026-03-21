import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Get calling user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing auth" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const {
      data: { user },
      error: userError,
    } = await anonClient.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Invalid user" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get user's org
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleData?.org_id) {
      return new Response(JSON.stringify({ error: "Not an admin" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, invite_role } = await req.json();
    const role = invite_role || "admin";
    if (!email) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get org name for the email
    const { data: org } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", roleData.org_id)
      .maybeSingle();

    // Create invite record
    const { error: insertError } = await supabase
      .from("admin_invites")
      .upsert(
        {
          org_id: roleData.org_id,
          email: email.toLowerCase(),
          invited_by: user.id,
          status: "pending",
          invite_role: role,
        },
        { onConflict: "org_id,email" }
      );

    if (insertError) {
      return new Response(JSON.stringify({ error: insertError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Send invite email via Resend
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      // Generate an invite link
      const { data: inviteData, error: inviteError } =
        await supabase.auth.admin.generateLink({
          type: "invite",
          email: email.toLowerCase(),
          options: {
            redirectTo: `${SITE_URL}/auth`,
            data: {
              admin_invite: true,
              org_name: org?.name || "",
            },
          },
        });

      const actionLink =
        inviteData?.properties?.action_link || `${SITE_URL}/auth`;

      const emailHtml = `
        <!DOCTYPE html>
        <html lang="en">
        <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
        <body style="margin:0;padding:0;background-color:#f5f3ef;font-family:Georgia,'Times New Roman',serif;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f3ef;padding:40px 20px;">
            <tr><td align="center">
              <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
                <tr>
                  <td style="background-color:#1a2238;padding:32px 40px;text-align:center;border-radius:2px 2px 0 0;">
                    <p style="margin:0;font-family:Georgia,serif;font-size:11px;letter-spacing:4px;text-transform:uppercase;color:#c9a96e;">${org?.name || "EventQuo"}</p>
                    <div style="margin:12px auto 0;width:40px;height:1px;background-color:#c9a96e;opacity:0.5;"></div>
                    <p style="margin:12px 0 0;font-family:Georgia,serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#8a9ab5;">Team Invitation</p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#ffffff;padding:40px;border-left:1px solid #e5e2db;border-right:1px solid #e5e2db;">
                     <p style="margin:0 0 20px;font-size:16px;color:#1a2238;line-height:1.6;">
                       You've been invited to join <strong>${org?.name || "a team"}</strong> as ${role === "staff" ? "a staff member" : "an admin"}.
                     </p>
                    <p style="margin:0 0 28px;font-size:15px;color:#4a5568;line-height:1.7;">
                      Click below to create your account and start managing events, contacts, and more.
                    </p>
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 32px;">
                      <tr>
                        <td align="center">
                          <a href="${actionLink}" style="display:inline-block;background-color:#c9a96e;color:#1a2238;padding:14px 36px;text-decoration:none;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;border-radius:2px;">
                            Accept Invitation
                          </a>
                        </td>
                      </tr>
                    </table>
                    <div style="background-color:#f5f3ef;border-left:3px solid #c9a96e;padding:14px 18px;border-radius:0 2px 2px 0;">
                      <p style="margin:0;font-family:sans-serif;font-size:11px;color:#6b7280;line-height:1.6;">
                        If the button doesn't work, copy and paste this link:
                      </p>
                      <p style="margin:8px 0 0;font-family:sans-serif;font-size:11px;color:#c9a96e;word-break:break-all;">${actionLink}</p>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td style="background-color:#1a2238;padding:24px 40px;text-align:center;border-radius:0 0 2px 2px;">
                    <p style="margin:0;font-family:sans-serif;font-size:10px;color:#4a5568;">
                      © ${new Date().getFullYear()} ${org?.name || "EventQuo"}
                    </p>
                  </td>
                </tr>
              </table>
            </td></tr>
          </table>
        </body>
        </html>
      `;

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "EventQuo <notifications@eventquo.com>",
          to: [email.toLowerCase()],
          subject: `You've been invited to join ${org?.name || "a team"} as ${role === "staff" ? "a staff member" : "an admin"}`,
          html: emailHtml,
        }),
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[invite-admin] Error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
