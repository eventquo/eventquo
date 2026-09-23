import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !userData.user) throw new Error("Unauthorized");

    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .single();
    if (!roleData?.org_id) throw new Error("No organization found");
    const orgId = roleData.org_id;

    // Check communication_hub addon is active
    const { data: addon } = await supabaseAdmin
      .from("org_addons")
      .select("is_active")
      .eq("org_id", orgId)
      .eq("addon_key", "communication_hub")
      .single();

    if (!addon?.is_active) {
      throw new Error("Communication Hub add-on is not active. Please subscribe to use messaging.");
    }

    // Get Twilio credentials
    const { data: twilio } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("account_sid, auth_token, phone_number")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .single();

    if (!twilio) {
      throw new Error("Twilio not connected. Please connect your Twilio account in Settings → Connections & APIs.");
    }

    const { to, body, from, client_id, trip_id, media_urls } = await req.json();
    if (!to || (!body && (!media_urls || media_urls.length === 0))) {
      throw new Error("'to' and either 'body' or 'media_urls' are required");
    }

    const fromNumber = from || twilio.phone_number;
    if (!fromNumber) throw new Error("No 'from' number specified and no default Twilio number configured.");

    // Build Twilio params
    const params = new URLSearchParams({ To: to, From: fromNumber });
    if (body) params.set("Body", body);

    // Add media URLs for MMS
    const mediaList: string[] = media_urls || [];
    for (const url of mediaList) {
      params.append("MediaUrl", url);
    }

    // Send via Twilio API
    const twilioRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
      }
    );

    const twilioData = await twilioRes.json();
    console.log("Twilio response status:", twilioRes.status, "data:", JSON.stringify(twilioData));
    if (!twilioRes.ok) {
      throw new Error(`Twilio error: ${twilioData.message || JSON.stringify(twilioData)}`);
    }

    // Log the SMS/MMS
    await supabaseAdmin.from("sms_log").insert({
      org_id: orgId,
      to_number: to,
      from_number: fromNumber,
      body: body || "",
      status: twilioData.status || "queued",
      twilio_sid: twilioData.sid,
      client_id: client_id || null,
      trip_id: trip_id || null,
      media_urls: mediaList.length > 0 ? mediaList : null,
    });

    return new Response(
      JSON.stringify({ success: true, sid: twilioData.sid, status: twilioData.status }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
