import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://eventquo.lovable.app";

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

    // Generate auth link — try invite first, fall back to magic link for existing users
    const redirectUrl = `${SITE_URL}/complete-profile`;
    let actionLink = `${SITE_URL}/auth`;

    // First try: invite (for new users)
    const { data: inviteData, error: inviteError } =
      await supabase.auth.admin.generateLink({
        type: "invite",
        email: email.toLowerCase(),
        options: {
          redirectTo: redirectUrl,
          data: {
            admin_invite: true,
            org_name: org?.name || "",
          },
        },
      });

    if (inviteError && inviteError.message?.includes("already been registered")) {
      // Existing user — update their metadata and generate a magic link instead
      const { data: existingUser } = await supabase.auth.admin.listUsers();
      const targetUser = existingUser?.users?.find(
        (u: any) => u.email?.toLowerCase() === email.toLowerCase()
      );

      if (targetUser) {
        // Set admin_invite metadata so CompleteProfile flow triggers
        await supabase.auth.admin.updateUserById(targetUser.id, {
          user_metadata: {
            ...targetUser.user_metadata,
            admin_invite: true,
            org_name: org?.name || "",
            profile_complete: false,
          },
        });

        // Generate magic link for existing user
        const { data: magicData } = await supabase.auth.admin.generateLink({
          type: "magiclink",
          email: email.toLowerCase(),
          options: {
            redirectTo: redirectUrl,
          },
        });

        if (magicData?.properties?.action_link) {
          actionLink = magicData.properties.action_link;
        }
      }
    } else if (!inviteError && inviteData?.properties?.action_link) {
      actionLink = inviteData.properties.action_link;
    }

    // Send invite email via Resend
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (resendKey) {
      const logoUrl = "https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png";
      const roleLabel = role === "staff" ? "a staff member" : "an admin";
      const emailHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins','Raleway','Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;padding:40px 20px;"><tr><td align="center">
<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:8px;padding:40px 32px;">
<tr><td style="text-align:center;padding-bottom:24px;"><img src="${logoUrl}" alt="EventQuo" width="160" style="display:block;margin:0 auto;" /></td></tr>
<tr><td style="border-top:1px solid #f0ece8;height:1px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding-top:24px;">
<h1 style="font-size:24px;font-weight:600;color:#131919;margin:0 0 16px;letter-spacing:-0.01em;">You've been invited</h1>
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">You've been invited to join <strong>${org?.name || "a team"}</strong> as ${roleLabel}.</p>
<p style="font-size:15px;color:#4a4f4f;line-height:1.6;margin:0 0 16px;">Click below to set up your account and start managing events, contacts, and more.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;"><tr><td align="center">
<a href="${actionLink}" style="display:inline-block;background-color:#131919;color:#e2dad4;font-size:14px;font-weight:600;border-radius:6px;padding:14px 28px;text-decoration:none;letter-spacing:0.02em;">Accept Invitation</a>
</td></tr></table>
<p style="font-size:12px;color:#8a8f8f;margin:0 0 16px;line-height:1.5;">If the button doesn't work, copy and paste this link into your browser: <a href="${actionLink}" style="color:#131919;">${actionLink}</a></p>
</td></tr>
<tr><td style="border-top:1px solid #f0ece8;padding-top:24px;">
<p style="font-size:12px;color:#8a8f8f;margin:0 0 8px;line-height:1.5;">If you weren't expecting this invitation, you can safely ignore this email.</p>
<p style="font-size:11px;color:#b0b5b5;margin:0;letter-spacing:0.02em;">© EventQuo · Thoughtfully planned. Locally curated.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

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
