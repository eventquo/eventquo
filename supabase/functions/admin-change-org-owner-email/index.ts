import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { user_id, new_email, requester_email } = await req.json();
    if (!user_id || !new_email || !requester_email) {
      return new Response(JSON.stringify({ error: "user_id, new_email, requester_email required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Authorize: requester must be a super_admin
    const { data: reqProfile } = await admin
      .from("profiles").select("id").eq("email", requester_email.toLowerCase().trim()).maybeSingle();
    if (!reqProfile) {
      return new Response(JSON.stringify({ error: "Requester not found" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: roleRow } = await admin
      .from("user_roles").select("role").eq("user_id", reqProfile.id).eq("role", "super_admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden — super_admin only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const target = new_email.toLowerCase().trim();

    // Check email not already in use by a different user
    const { data: clashProfile } = await admin
      .from("profiles").select("id").eq("email", target).maybeSingle();
    if (clashProfile && clashProfile.id !== user_id) {
      return new Response(JSON.stringify({ error: `Email already used by another account (${clashProfile.id})` }), {
        status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update auth.users — email_confirm:true skips verification
    const { data: updated, error: authErr } = await admin.auth.admin.updateUserById(user_id, {
      email: target,
      email_confirm: true,
    });
    if (authErr) throw authErr;

    // Mirror to profiles
    const { error: profErr } = await admin.from("profiles").update({ email: target }).eq("id", user_id);
    if (profErr) console.error("profiles update warning:", profErr);

    return new Response(JSON.stringify({
      success: true,
      user_id: updated.user.id,
      new_email: updated.user.email,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e: any) {
    console.error("admin-change-org-owner-email error:", e);
    return new Response(JSON.stringify({ error: e?.message || String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
