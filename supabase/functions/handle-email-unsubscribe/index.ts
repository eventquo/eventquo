import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { token, action } = await req.json();

    if (!token) {
      return new Response(JSON.stringify({ error: "Missing token" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Look up the token to get the email and org_id
    const { data: tokenRecord, error: tokenError } = await supabaseAdmin
      .from("email_unsubscribe_tokens")
      .select("email, used_at, org_id")
      .eq("token", token)
      .maybeSingle();

    if (tokenError || !tokenRecord) {
      return new Response(JSON.stringify({ error: "Invalid or expired token" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const email = tokenRecord.email;
    const orgId = tokenRecord.org_id;

    if (action === "status") {
      // Check current unsubscribe status scoped to the org
      let query = supabaseAdmin
        .from("clients")
        .select("email_status, first_name")
        .eq("email", email);
      if (orgId) query = query.eq("org_id", orgId);
      const { data: clients } = await query.limit(1);

      const client = clients?.[0] || null;

      return new Response(JSON.stringify({
        email,
        is_unsubscribed: client?.email_status === "unsubscribed",
        first_name: client?.first_name || null,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "unsubscribe") {
      // Mark token as used
      await supabaseAdmin
        .from("email_unsubscribe_tokens")
        .update({ used_at: new Date().toISOString() })
        .eq("token", token);

      // Update client email_status to unsubscribed — scoped to org
      let query = supabaseAdmin
        .from("clients")
        .update({ email_status: "unsubscribed" })
        .eq("email", email);
      if (orgId) query = query.eq("org_id", orgId);
      await query;

      console.log(`Unsubscribed: ${email} (org: ${orgId || "all"})`);

      return new Response(JSON.stringify({ success: true, action: "unsubscribed", email }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "resubscribe") {
      // Re-activate the client's email status — scoped to org
      let query = supabaseAdmin
        .from("clients")
        .update({ email_status: "active" })
        .eq("email", email)
        .eq("email_status", "unsubscribed");
      if (orgId) query = query.eq("org_id", orgId);
      await query;

      console.log(`Resubscribed: ${email} (org: ${orgId || "all"})`);

      return new Response(JSON.stringify({ success: true, action: "resubscribed", email }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("handle-email-unsubscribe error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
