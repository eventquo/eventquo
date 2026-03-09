import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

    // Get user from auth header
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

    const { org_name, phone } = await req.json();

    // --- STEP 0: Check if user is an active beta tester ---
    // Must run BEFORE client matching, because a beta tester's email
    // may also appear in the clients table (added as a contact by an admin).
    // Beta testers should always get their own org + admin role.
    const { data: betaTester } = await supabase
      .from("beta_testers")
      .select("id, beta_ends_at")
      .eq("email", user.email)
      .eq("status", "active")
      .is("user_id", null)
      .maybeSingle();

    // --- STEP 1: Check if user matches an invited client ---
    // Skip this step if the user is a beta tester — they should get an admin org instead
    if (!betaTester) {
      const { data: clientMatch } = await supabase
        .from("clients")
        .select("id")
        .eq("email", user.email);

      if (clientMatch && clientMatch.length > 0) {
        // Link client records to this user
        for (const c of clientMatch) {
          await supabase.from("clients").update({ user_id: user.id }).eq("id", c.id);
        }
        // Ensure client role exists (idempotent)
        const { data: existingClientRole } = await supabase
          .from("user_roles")
          .select("id")
          .eq("user_id", user.id)
          .eq("role", "client")
          .maybeSingle();
        if (!existingClientRole) {
          await supabase.from("user_roles").insert({
            user_id: user.id,
            role: "client",
          });
        }
        // Remove any incorrectly-assigned admin role + orphan org
        await cleanupWrongAdminRole(supabase, user.id);

        return new Response(
          JSON.stringify({ success: true, client_setup: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // --- STEP 2: Check if user was invited as an admin or staff (team invite) ---
    const { data: adminInvite } = await supabase
      .from("admin_invites")
      .select("id, org_id, invite_role")
      .eq("email", user.email)
      .eq("status", "pending")
      .maybeSingle();

    if (adminInvite) {
      const inviteRole = adminInvite.invite_role || "admin";
      
      // Check if already accepted
      const { data: existingRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", inviteRole)
        .eq("org_id", adminInvite.org_id)
        .maybeSingle();

      if (!existingRole) {
        await supabase.from("user_roles").insert({
          user_id: user.id,
          role: inviteRole,
          org_id: adminInvite.org_id,
        });
      }
      await supabase
        .from("admin_invites")
        .update({ status: "accepted" })
        .eq("id", adminInvite.id);

      // Remove any incorrectly-assigned admin role + orphan org
      if (inviteRole !== "admin") {
        await cleanupWrongAdminRole(supabase, user.id);
      }

      return new Response(
        JSON.stringify({ success: true, [`${inviteRole}_invite_accepted`]: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- STEP 3: Check if user was invited as a vendor ---
    const { data: vendorMatch } = await supabase
      .from("vendors")
      .select("id")
      .eq("email", user.email)
      .is("user_id", null);

    if (vendorMatch && vendorMatch.length > 0) {
      for (const v of vendorMatch) {
        await supabase.from("vendors").update({ user_id: user.id }).eq("id", v.id);
      }
      const { data: existingVendorRole } = await supabase
        .from("user_roles")
        .select("id")
        .eq("user_id", user.id)
        .eq("role", "vendor")
        .maybeSingle();
      if (!existingVendorRole) {
        await supabase.from("user_roles").insert({
          user_id: user.id,
          role: "vendor",
        });
      }
      // Remove any incorrectly-assigned admin role + orphan org
      await cleanupWrongAdminRole(supabase, user.id);

      return new Response(
        JSON.stringify({ success: true, vendor_setup: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- STEP 4: No invite found — check if user already has a role ---
    const { data: existingRoles } = await supabase
      .from("user_roles")
      .select("id, role")
      .eq("user_id", user.id);

    if (existingRoles && existingRoles.length > 0) {
      return new Response(
        JSON.stringify({ success: true, already_setup: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- STEP 5: Check if user is a beta tester ---
    const { data: betaTester } = await supabase
      .from("beta_testers")
      .select("id, beta_ends_at")
      .eq("email", user.email)
      .eq("status", "active")
      .is("user_id", null)
      .maybeSingle();

    // --- STEP 6: Fresh signup — create org + admin role ---
    const displayName = org_name || `${user.email}'s Organization`;
    const rawName = org_name || `${user.email?.split("@")[0]}`;
    const slug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      || "org";
    const uniqueSlug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

    // If beta tester, give them package_three plan; otherwise trial
    const orgPlan = betaTester ? "package_three" : "trial";
    const trialEndsAt = betaTester ? betaTester.beta_ends_at : undefined;

    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .insert({
        name: displayName,
        owner_id: user.id,
        slug: uniqueSlug,
        ...(betaTester ? { plan: orgPlan, trial_ends_at: trialEndsAt } : {}),
      })
      .select("id")
      .single();

    if (orgError) {
      return new Response(JSON.stringify({ error: orgError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Save phone to profile if provided
    if (phone) {
      await supabase
        .from("profiles")
        .update({ phone })
        .eq("id", user.id);
    }

    const { error: roleError } = await supabase.from("user_roles").insert({
      user_id: user.id,
      role: "admin",
      org_id: org.id,
    });

    if (roleError) {
      return new Response(JSON.stringify({ error: roleError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Link beta tester to user account
    if (betaTester) {
      await supabase
        .from("beta_testers")
        .update({ user_id: user.id })
        .eq("id", betaTester.id);
    }

    return new Response(
      JSON.stringify({ success: true, org_id: org.id, beta_tester: !!betaTester }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * If a client/vendor signed up via the signup form (not magic link),
 * the Auth page may have called setup-account first and created an
 * orphan org + admin role before the Dashboard call detected the invite.
 * This helper removes that incorrect admin role and the orphan org.
 */
async function cleanupWrongAdminRole(supabase: any, userId: string) {
  // Find admin roles where the user owns the org (self-created org)
  const { data: adminRoles } = await supabase
    .from("user_roles")
    .select("id, org_id")
    .eq("user_id", userId)
    .eq("role", "admin");

  if (!adminRoles || adminRoles.length === 0) return;

  for (const ar of adminRoles) {
    if (!ar.org_id) continue;
    // Check if this org was auto-created (user is the owner)
    const { data: org } = await supabase
      .from("organizations")
      .select("id, owner_id")
      .eq("id", ar.org_id)
      .eq("owner_id", userId)
      .maybeSingle();

    if (org) {
      // Check if org has any real data (clients, trips, etc.)
      const { count: clientCount } = await supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("org_id", org.id);

      // Only delete if org is empty (no clients associated)
      if (clientCount === 0) {
        await supabase.from("user_roles").delete().eq("id", ar.id);
        await supabase.from("organizations").delete().eq("id", org.id);
      }
    }
  }
}
