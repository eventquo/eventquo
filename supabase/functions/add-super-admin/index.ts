import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Verify caller is super_admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing auth" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await anonClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Invalid user" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: saRole } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", caller.id)
      .eq("role", "super_admin")
      .maybeSingle();

    if (!saRole) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email } = await req.json();
    if (!email) {
      return new Response(JSON.stringify({ error: "email required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const trimmed = email.toLowerCase().trim();

    // Look up user in auth.users via admin API
    const { data: { users } } = await supabase.auth.admin.listUsers({ perPage: 1000 });
    const targetUser = users?.find((u: any) => u.email?.toLowerCase() === trimmed);

    if (!targetUser) {
      return new Response(JSON.stringify({ error: "No user found with that email. They must sign up first." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if already super_admin
    const { data: existing } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", targetUser.id)
      .eq("role", "super_admin")
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: "Already a Super Admin" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { error } = await supabase.from("user_roles").insert({
      user_id: targetUser.id,
      role: "super_admin",
    });

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ensure profile exists and has email + name synced
    const fullName = targetUser.user_metadata?.full_name || targetUser.email?.split("@")[0] || "";
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", targetUser.id)
      .maybeSingle();

    if (existingProfile) {
      await supabase
        .from("profiles")
        .update({ email: trimmed, full_name: fullName || undefined })
        .eq("id", targetUser.id);
    } else {
      await supabase
        .from("profiles")
        .insert({ id: targetUser.id, email: trimmed, full_name: fullName });
    }

    return new Response(JSON.stringify({ success: true, user_id: targetUser.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
