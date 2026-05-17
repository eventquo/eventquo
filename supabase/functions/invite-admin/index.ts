import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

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
    // Allowlist — org admins can only invite admin or staff, never super_admin
    if (!["admin", "staff"].includes(role)) {
      return new Response(JSON.stringify({ error: "Invalid invite_role" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!email) {
      return new Response(JSON.stringify({ error: "Email is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", roleData.org_id)
      .maybeSingle();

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

    const redirectUrl = `${SITE_URL}/complete-profile`;
    let actionLink = `${SITE_URL}/auth`;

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
      const { data: existingUser } = await supabase.auth.admin.listUsers();
      const targetUser = existingUser?.users?.find(
        (u: any) => u.email?.toLowerCase() === email.toLowerCase()
      );

      if (targetUser) {
        await supabase.auth.admin.updateUserById(targetUser.id, {
          user_metadata: {
            ...targetUser.user_metadata,
            admin_invite: true,
            org_name: org?.name || "",
            profile_complete: false,
          },
        });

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

    await sendSystemEmail({
      org_id: roleData.org_id,
      email_key: "team_invite",
      to: email.toLowerCase(),
      tokens: {
        invite_role: role === "staff" ? "a staff member" : "an admin",
        action_link: actionLink,
      },
      supabase,
    });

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
