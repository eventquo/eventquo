import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is super_admin or admin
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
    } = await anonClient.auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Invalid user" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check caller roles
    const { data: callerRoles } = await supabase
      .from("user_roles")
      .select("role, org_id")
      .eq("user_id", user.id);

    const isSuperAdmin = callerRoles?.some((r: any) => r.role === "super_admin");
    const isAdmin = callerRoles?.some((r: any) => r.role === "admin");
    const callerOrgId = callerRoles?.find((r: any) => r.role === "admin")?.org_id;

    if (!isSuperAdmin && !isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { action, userId, email, fullName, roles, status } = await req.json();

    if (!userId) {
      return new Response(JSON.stringify({ error: "userId required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // For admin (non-super_admin), verify target user is in their org
    if (!isSuperAdmin) {
      const { data: targetRoles } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", userId);

      const targetInOrg = targetRoles?.some((r: any) => r.org_id === callerOrgId);
      if (!targetInOrg) {
        return new Response(JSON.stringify({ error: "User not in your organization" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Prevent self-deletion / self-deactivation
    if ((action === "delete" || action === "deactivate") && userId === user.id) {
      return new Response(JSON.stringify({ error: `Cannot ${action} yourself` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── SET STATUS (activate / deactivate / suspend) ──
    if (action === "set_status") {
      if (!status || !["active", "inactive", "suspended"].includes(status)) {
        return new Response(JSON.stringify({ error: "Invalid status" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update profile status
      await supabase
        .from("profiles")
        .update({ status })
        .eq("id", userId);

      // If deactivating/suspending, also ban from auth so they can't log in
      if (status === "inactive" || status === "suspended") {
        await supabase.auth.admin.updateUserById(userId, {
          ban_duration: "876000h", // ~100 years
        });
      } else {
        // Reactivating — unban
        await supabase.auth.admin.updateUserById(userId, {
          ban_duration: "none",
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── REVOKE ACCESS (remove all roles) ──
    if (action === "revoke_access") {
      // Prevent revoking own super_admin
      if (userId === user.id) {
        return new Response(JSON.stringify({ error: "Cannot revoke your own access" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (isSuperAdmin) {
        // Super admin can revoke all roles
        await supabase.from("user_roles").delete().eq("user_id", userId);
      } else {
        // Admin can only revoke roles in their org
        await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .eq("org_id", callerOrgId);
      }

      // Also set profile to inactive
      await supabase
        .from("profiles")
        .update({ status: "inactive" })
        .eq("id", userId);

      // Ban from auth
      await supabase.auth.admin.updateUserById(userId, {
        ban_duration: "876000h",
      });

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── UPDATE ──
    if (action === "update") {
      if (!isSuperAdmin) {
        return new Response(JSON.stringify({ error: "Only super admins can edit users" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (email) {
        const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
          email,
          email_confirm: false,
        });
        if (authError) {
          return new Response(JSON.stringify({ error: authError.message }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      if (fullName !== undefined) {
        await supabase
          .from("profiles")
          .update({ full_name: fullName })
          .eq("id", userId);
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── MANAGE ROLES ──
    if (action === "manage_roles") {
      if (!isSuperAdmin) {
        return new Response(JSON.stringify({ error: "Only super admins can manage roles" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!roles) {
        return new Response(JSON.stringify({ error: "roles required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (roles.remove?.includes("super_admin") && userId === user.id) {
        return new Response(JSON.stringify({ error: "Cannot remove super_admin from yourself" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: existingRoles } = await supabase
        .from("user_roles")
        .select("role, org_id")
        .eq("user_id", userId);

      const currentOrgId = existingRoles?.find((r: any) => r.org_id)?.org_id || null;

      if (roles.remove && roles.remove.length > 0) {
        for (const role of roles.remove) {
          await supabase
            .from("user_roles")
            .delete()
            .eq("user_id", userId)
            .eq("role", role);
        }
      }

      if (roles.add && roles.add.length > 0) {
        for (const role of roles.add) {
          const { data: existing } = await supabase
            .from("user_roles")
            .select("id")
            .eq("user_id", userId)
            .eq("role", role)
            .maybeSingle();

          if (!existing) {
            await supabase.from("user_roles").insert({
              user_id: userId,
              role,
              org_id: (role === "admin" || role === "staff") ? currentOrgId : null,
            });
          }
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── DELETE ──
    if (action === "delete") {
      await supabase.from("user_roles").delete().eq("user_id", userId);
      await supabase.from("profiles").delete().eq("id", userId);

      const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
      if (deleteError) {
        return new Response(JSON.stringify({ error: deleteError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
