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

    // Check communication_hub addon
    const { data: addon } = await supabaseAdmin
      .from("org_addons")
      .select("is_active")
      .eq("org_id", orgId)
      .eq("addon_key", "communication_hub")
      .single();

    if (!addon?.is_active) {
      throw new Error("Communication Hub add-on is not active.");
    }

    // Get Twilio credentials + forward phone
    const { data: twilio } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("account_sid, auth_token, phone_number, forward_phone, forward_enabled")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .single();

    if (!twilio) {
      throw new Error("Twilio not connected.");
    }

    const { to: rawTo, client_id, browser_call } = await req.json();
    if (!rawTo) throw new Error("'to' is required");

    // Normalize phone number: ensure E.164 format for North American numbers
    let to = rawTo.replace(/[\s\-\(\)\.]/g, "");
    if (!to.startsWith("+")) {
      const digits = to.replace(/\D/g, "");
      if (digits.length === 10) {
        to = "+1" + digits;
      } else if (digits.length === 11 && digits.startsWith("1")) {
        to = "+" + digits;
      } else {
        to = "+" + digits;
      }
    }

    // If browser_call flag is set, just log (call is made via Voice SDK in browser)
    if (browser_call) {
      await supabaseAdmin.from("call_log").insert({
        org_id: orgId,
        to_number: to,
        from_number: twilio.phone_number || "browser",
        status: "initiated",
        client_id: client_id || null,
        direction: "outbound",
      });

      return new Response(
        JSON.stringify({ success: true, browser: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const twilioNumber = twilio.phone_number;
    if (!twilioNumber) throw new Error("No Twilio phone number configured.");

    // The admin's cell phone — we call THIS number first
    const adminPhone = twilio.forward_phone;
    if (!adminPhone) {
      throw new Error("No forwarding phone number set. Go to Settings → Connections & APIs → Twilio → enable call forwarding and enter your cell phone number.");
    }

    // Build the TwiML bridge URL — when admin answers, Twilio dials the destination
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const bridgeUrl = `${supabaseUrl}/functions/v1/twilio-dial-bridge?dial_to=${encodeURIComponent(to)}&caller_id=${encodeURIComponent(twilioNumber)}`;

    // Step 1: Call the ADMIN's phone
    // Step 2: When admin picks up, TwiML bridge connects them to the destination
    const twilioRes = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls.json`,
      {
        method: "POST",
        headers: {
          Authorization: "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: adminPhone,       // Call the admin first
          From: twilioNumber,   // Show Twilio number as caller ID
          Url: bridgeUrl,       // When answered, bridge to destination
        }),
      }
    );

    const twilioData = await twilioRes.json();
    if (!twilioRes.ok) {
      throw new Error(`Twilio error: ${twilioData.message || JSON.stringify(twilioData)}`);
    }

    // Log the call
    await supabaseAdmin.from("call_log").insert({
      org_id: orgId,
      to_number: to,
      from_number: twilioNumber,
      status: twilioData.status || "initiated",
      twilio_sid: twilioData.sid,
      client_id: client_id || null,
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
