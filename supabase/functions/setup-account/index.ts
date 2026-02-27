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

    const { org_name } = await req.json();

    // Check if user already has any role
    const { data: existingRoles } = await supabase
      .from("user_roles")
      .select("id, role")
      .eq("user_id", user.id);

    if (existingRoles && existingRoles.length > 0) {
      // If user is a vendor (invited via vendor invite), don't create org
      const hasVendorRole = existingRoles.some((r: any) => r.role === "vendor");
      const hasAdminRole = existingRoles.some((r: any) => r.role === "admin" || r.role === "super_admin");
      
      if (hasAdminRole || hasVendorRole) {
        return new Response(
          JSON.stringify({ success: true, already_setup: true }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }
    }

    // Check if this user was invited as a vendor (by checking vendors table for matching email)
    const { data: vendorMatch } = await supabase
      .from("vendors")
      .select("id")
      .eq("email", user.email)
      .is("user_id", null);

    if (vendorMatch && vendorMatch.length > 0) {
      // Link all matching vendor records to this user
      for (const v of vendorMatch) {
        await supabase.from("vendors").update({ user_id: user.id }).eq("id", v.id);
      }
      // Assign vendor role
      await supabase.from("user_roles").insert({
        user_id: user.id,
        role: "vendor",
      });
      return new Response(
        JSON.stringify({ success: true, vendor_setup: true }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Create organization
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .insert({
        name: org_name || `${user.email}'s Organization`,
        owner_id: user.id,
      })
      .select("id")
      .single();

    if (orgError) {
      return new Response(JSON.stringify({ error: orgError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Assign admin role with org_id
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

    return new Response(
      JSON.stringify({ success: true, org_id: org.id }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
