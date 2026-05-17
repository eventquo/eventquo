import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Require authenticated user (JWT in Authorization header)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await anonClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = new URL(req.url);
    const mediaUrl = url.searchParams.get("url");
    if (!mediaUrl) {
      return new Response(JSON.stringify({ error: "Missing 'url' parameter" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parsed = new URL(mediaUrl);
    if (!parsed.hostname.endsWith("twilio.com")) {
      return new Response(JSON.stringify({ error: "Only Twilio media URLs are supported" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pathParts = parsed.pathname.split("/");
    const accountIdx = pathParts.indexOf("Accounts");
    if (accountIdx === -1 || !pathParts[accountIdx + 1]) {
      return new Response(JSON.stringify({ error: "Cannot determine account from URL" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const accountSid = pathParts[accountIdx + 1];

    const supabaseAdmin = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // Scope lookup to the caller's orgs — they must belong to the org that owns this Twilio account.
    const { data: callerOrgs } = await supabaseAdmin
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", caller.id)
      .in("role", ["admin", "staff", "super_admin"]);
    const isSuper = (callerOrgs || []).some((r: any) => r.role === "super_admin");
    const orgIds = (callerOrgs || []).map((r: any) => r.org_id).filter(Boolean);

    let twilioQuery = supabaseAdmin
      .from("org_twilio_connections")
      .select("auth_token, org_id")
      .eq("account_sid", accountSid)
      .eq("is_active", true)
      .limit(1);
    if (!isSuper) {
      twilioQuery = twilioQuery.in("org_id", orgIds.length ? orgIds : ["00000000-0000-0000-0000-000000000000"]);
    }
    const { data: twilio } = await twilioQuery.maybeSingle();

    if (!twilio?.auth_token) {
      return new Response(JSON.stringify({ error: "Twilio account not found or access denied" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mediaRes = await fetch(mediaUrl, {
      headers: {
        Authorization: "Basic " + btoa(`${accountSid}:${twilio.auth_token}`),
      },
    });

    if (!mediaRes.ok) {
      return new Response(JSON.stringify({ error: `Twilio returned ${mediaRes.status}` }), {
        status: mediaRes.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const contentType = mediaRes.headers.get("Content-Type") || "application/octet-stream";
    const body = await mediaRes.arrayBuffer();

    return new Response(body, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error: any) {
    console.error("twilio-media-proxy error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
