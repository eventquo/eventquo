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
    const magicLink = `${supabaseUrl}/auth/v1/verify?token=${token_hash}&type=${email_action_type}&redirect_to=${redirect_to || "https://itineraryassistant.lovable.app/dashboard"}`;

    // Determine content based on action type
    let subject = "Sign in to The Itinerary Assistant";
    let heading = "Sign In";
    let bodyText = "Click the button below to securely sign in to your client portal. This link expires in 1 hour and can only be used once.";
    let buttonLabel = "Sign In to My Portal";

    if (email_action_type === "signup") {
      subject = "Welcome to The Itinerary Assistant";
      heading = "Confirm Your Account";
      bodyText = "Welcome! Click the button below to confirm your email address and access your client portal.";
      buttonLabel = "Confirm My Account";
    } else if (email_action_type === "recovery") {
      subject = "Reset Your Password — The Itinerary Assistant";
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
        <title>${subject}</title>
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
                  <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5; font-weight: normal;">${heading}</p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                  <p style="margin: 0 0 24px; font-size: 15px; color: #4a5568; line-height: 1.8;">${bodyText}</p>

                  <!-- CTA Button -->
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin: 0 0 32px;">
                    <tr>
                      <td align="center">
                        <a href="${magicLink}" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                          ${buttonLabel}
                        </a>
                      </td>
                    </tr>
                  </table>

                  <div style="background-color: #f5f3ef; border-left: 3px solid #c9a96e; padding: 14px 18px; margin: 0 0 24px; border-radius: 0 2px 2px 0;">
                    <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #6b7280; line-height: 1.6;">
                      If you didn't request this, you can safely ignore this email. If the button above doesn't work, copy and paste this link into your browser:
                    </p>
                    <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 11px; color: #c9a96e; word-break: break-all;">${magicLink}</p>
                  </div>

                  <p style="margin: 0; font-size: 13px; color: #9ca3af; font-family: sans-serif; line-height: 1.6;">
                    For security, check your Junk or Spam folder if you don't see this email in your inbox.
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

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "The Itinerary Assistant <hello@itineraryassistant.ca>",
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
