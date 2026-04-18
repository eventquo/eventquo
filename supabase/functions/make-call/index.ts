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

    // Get Twilio credentials + forward phones
    const { data: twilio } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("account_sid, auth_token, phone_number, forward_phone, forward_phones, forward_enabled")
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

    // Collect ring-enabled admin cell phones (new array + legacy single field for backwards compat)
    const adminPhones: string[] = [];
    const arr = Array.isArray(twilio.forward_phones) ? twilio.forward_phones : [];
    for (const item of arr) {
      if (typeof item === "string") {
        if (item.trim()) adminPhones.push(item.trim());
      } else if (item && typeof item === "object") {
        const num = item.number;
        const ringOn = item.ring_enabled !== false;
        if (num && typeof num === "string" && num.trim() && ringOn) {
          adminPhones.push(num.trim());
        }
      }
    }
    if (adminPhones.length === 0 && twilio.forward_phone) {
      adminPhones.push(twilio.forward_phone);
    }

    if (adminPhones.length === 0) {
      throw new Error("No forwarding phone numbers set (or all are on Do Not Disturb). Go to Settings → Connections & APIs → Twilio.");
    }

    // Build the TwiML bridge URL — when ANY phone answers, Twilio dials the destination
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const bridgeUrl = `${supabaseUrl}/functions/v1/twilio-dial-bridge?dial_to=${encodeURIComponent(to)}&caller_id=${encodeURIComponent(twilioNumber)}`;

    // Fork-dial: place a call to each admin phone in parallel.
    // The first one to answer gets bridged to the destination via the TwiML.
    // The remaining outbound legs are cancelled when one answers (Twilio will
    // attempt to deliver to all but only one will pick up the bridge).
    const twilioAuth = "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`);
    const callResults = await Promise.all(
      adminPhones.map(async (phone) => {
        try {
          const res = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls.json`,
            {
              method: "POST",
              headers: {
                Authorization: twilioAuth,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: new URLSearchParams({
                To: phone,
                From: twilioNumber,
                Url: bridgeUrl,
                Timeout: "25",
              }),
            }
          );
          const data = await res.json();
          return { phone, ok: res.ok, data };
        } catch (e: any) {
          return { phone, ok: false, data: { message: e?.message || "request failed" } };
        }
      })
    );

    const successful = callResults.filter((r) => r.ok);
    if (successful.length === 0) {
      const firstError = callResults[0]?.data?.message || "unknown error";
      throw new Error(`Twilio error: ${firstError}`);
    }

    // Log every call leg attempted
    await supabaseAdmin.from("call_log").insert(
      successful.map((r) => ({
        org_id: orgId,
        to_number: to,
        from_number: twilioNumber,
        status: r.data.status || "initiated",
        twilio_sid: r.data.sid,
        client_id: client_id || null,
      }))
    );

    return new Response(
      JSON.stringify({
        success: true,
        legs: successful.length,
        sids: successful.map((r) => r.data.sid),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
