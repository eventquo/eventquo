import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { hasMessagingAccess } from "../_shared/messagingAccess.ts";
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
      .limit(1)
      .maybeSingle();
    if (!roleData?.org_id) throw new Error("No organization found");
    const orgId = roleData.org_id;

    if (!(await hasMessagingAccess(supabaseAdmin, orgId))) {
      throw new Error("Calling requires the Professional plan or higher.");
    }

    // Get Twilio credentials including Voice SDK fields
    const { data: twilio } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("account_sid, api_key_sid, api_key_secret, twiml_app_sid, phone_number")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .single();

    if (!twilio) throw new Error("Twilio not connected.");
    if (!twilio.api_key_sid || !twilio.api_key_secret || !twilio.twiml_app_sid) {
      throw new Error("Browser calling is not configured. Go to Settings → Connections & APIs → Twilio → Enable Browser Calling.");
    }

    console.log("Generating token for account:", twilio.account_sid, "apiKey:", twilio.api_key_sid, "twimlApp:", twilio.twiml_app_sid);

    const identity = `admin-${orgId}`;

    const accessToken = await createTwilioAccessToken(
      twilio.account_sid,
      twilio.api_key_sid,
      twilio.api_key_secret,
      identity,
      twilio.twiml_app_sid
    );

    console.log("Token generated successfully for identity:", identity, "token length:", accessToken.length);

    return new Response(
      JSON.stringify({ token: accessToken, identity, phone_number: twilio.phone_number }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    const msg = String(error?.message || "Failed");
    // "Not set up" states are expected for many accounts — reply 200 so the app quietly skips browser calling.
    const notConfigured = /not configured|not connected|requires the Professional plan/i.test(msg);
    if (notConfigured) {
      console.log("Browser calling unavailable:", msg);
      return new Response(
        JSON.stringify({ error: msg, configured: false }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.error("Token generation error:", msg);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function createTwilioAccessToken(
  accountSid: string,
  apiKeySid: string,
  apiKeySecret: string,
  identity: string,
  twimlAppSid: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 3600;

  const header = { cty: "twilio-fpa;v=1", typ: "JWT", alg: "HS256" };
  const payload = {
    jti: `${apiKeySid}-${now}`,
    iss: apiKeySid,
    sub: accountSid,
    nbf: now,
    exp,
    grants: {
      identity,
      voice: {
        outgoing: { application_sid: twimlAppSid },
        incoming: { allow: true },
      },
    },
  };

  const b64url = (data: unknown) => {
    const str = btoa(JSON.stringify(data));
    return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };

  const headerB64 = b64url(header);
  const payloadB64 = b64url(payload);
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiKeySecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return `${signingInput}.${sigB64}`;
}