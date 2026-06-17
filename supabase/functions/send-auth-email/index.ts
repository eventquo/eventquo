const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const { user, email_data } = payload;

    const email = user?.email;
    if (!email) {
      return new Response(JSON.stringify({ error: "No email in payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { token_hash, redirect_to, email_action_type } = email_data;
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const resendKey = Deno.env.get("RESEND_API_KEY")!;

    // Build the verification link
    const magicLink = `${supabaseUrl}/auth/v1/verify?token=${token_hash}&type=${email_action_type}&redirect_to=${encodeURIComponent(redirect_to || (Deno.env.get("APP_URL") || "https://app.eventquo.com") + "/dashboard")}`;

    // Determine content based on action type
    let subject = "Sign in to EventQuo";
    let heading = "Sign In";
    let bodyText = "Click the button below to securely sign in to your client portal. This link expires in 1 hour and can only be used once.";
    let buttonLabel = "Sign In to My Portal";

    if (email_action_type === "signup") {
      subject = "Welcome to EventQuo";
      heading = "Confirm Your Account";
      bodyText = "Welcome! Click the button below to confirm your email address and access your client portal.";
      buttonLabel = "Confirm My Account";
    } else if (email_action_type === "recovery") {
      subject = "Reset Your Password — EventQuo";
      heading = "Password Reset";
      bodyText = "You requested a password reset. Click the button below to set a new password for your account.";
      buttonLabel = "Reset My Password";
    } else if (email_action_type === "email_change_new" || email_action_type === "email_change_current") {
      subject = "Confirm Your Email Change";
      heading = "Email Change";
      bodyText = "Click the button below to confirm this email address as your new login.";
      buttonLabel = "Confirm Email Change";
    }

    const emailHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta name="color-scheme" content="light">
        <meta name="supported-color-schemes" content="light">
        <title>${subject}</title>
        <style>
          :root { color-scheme: light; }
          body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
        </style>
      </head>
      <body style="margin: 0; padding: 0; background-color: #f0ece8; font-family: 'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif; color-scheme: light;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f0ece8; padding: 48px 20px;">
          <tr><td align="center">
            <table width="560" cellpadding="0" cellspacing="0" style="max-width: 560px; width: 100%;">

              <!-- Header -->
              <tr>
                <td style="background-color: #131919; padding: 36px 40px; text-align: center; border-radius: 12px 12px 0 0;">
                  <p style="margin: 0; font-family: 'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 22px; font-weight: 600; letter-spacing: 1px; color: #e2dad4;">EventQuo</p>
                  <div style="margin: 14px auto 0; width: 36px; height: 2px; background-color: #e2dad4; opacity: 0.4; border-radius: 1px;"></div>
                  <p style="margin: 14px 0 0; font-family: 'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; color: #e2dad4; opacity: 0.7; font-weight: 500;">${heading}</p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="background-color: #ffffff; padding: 44px 40px; border-left: 1px solid #e2dad4; border-right: 1px solid #e2dad4;">
                  <p style="margin: 0 0 28px; font-family: 'Raleway', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 15px; color: #4a4a4a; line-height: 1.8;">${bodyText}</p>

                  <!-- CTA Button -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 36px;">
                    <tr>
                      <td align="center">
                        <!--[if mso]>
                        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${magicLink}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="17%" fill="t">
                          <v:fill type="tile" color="#131919" />
                          <w:anchorlock/>
                          <center style="color:#e2dad4;font-family:'Poppins',Helvetica,Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">${buttonLabel}</center>
                        </v:roundrect>
                        <![endif]-->
                        <!--[if !mso]><!-->
                        <a href="${magicLink}" style="display: inline-block; background-color: #131919; color: #e2dad4; padding: 15px 40px; text-decoration: none; font-family: 'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; border-radius: 8px; mso-hide: all;">
                          ${buttonLabel}
                        </a>
                        <!--<![endif]-->
                      </td>
                    </tr>
                  </table>

                  <div style="background-color: #f0ece8; border-left: 3px solid #e2dad4; padding: 16px 20px; margin: 0 0 28px; border-radius: 0 8px 8px 0;">
                    <p style="margin: 0; font-family: 'Raleway', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 12px; color: #6b7280; line-height: 1.7;">
                      If you didn't request this, you can safely ignore this email. If the button above doesn't work, copy and paste this link into your browser:
                    </p>
                    <p style="margin: 10px 0 0; font-family: 'Raleway', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; color: #131919; word-break: break-all; opacity: 0.7;">${magicLink}</p>
                  </div>

                  <p style="margin: 0; font-size: 12px; color: #9ca3af; font-family: 'Raleway', 'Helvetica Neue', Helvetica, Arial, sans-serif; line-height: 1.7;">
                    For security, check your Junk or Spam folder if you don't see this email in your inbox.
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color: #131919; padding: 28px 40px; text-align: center; border-radius: 0 0 12px 12px;">
                  <p style="margin: 0; font-family: 'Poppins', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; color: #e2dad4; letter-spacing: 2px; opacity: 0.7;">
                    Plan · Share · Flow
                  </p>
                  <p style="margin: 10px 0 0; font-family: 'Raleway', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 10px; color: #e2dad4; opacity: 0.4;">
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

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "EventQuo <notifications@eventquo.com>",
        to: [email],
        subject,
        html: emailHtml,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[send-auth-email] Resend error:", err);
      return new Response(JSON.stringify({ error: "Failed to send email" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    console.log("[send-auth-email] Sent to:", email, "action:", email_action_type);

    // Must return empty object for Supabase auth hook to succeed
    return new Response(JSON.stringify({}), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[send-auth-email] Error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});