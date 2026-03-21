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
    // Authenticate
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !userData.user) throw new Error("Unauthorized");

    // Get org_id
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .single();
    if (!roleData?.org_id) throw new Error("No organization found");
    const orgId = roleData.org_id;

    const { action, account_sid, auth_token, phone_number, forward_phone, forward_enabled, voicemail_greeting } = await req.json();

    if (action === "check") {
      const { data } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("account_sid, account_name, phone_number, is_active, forward_phone, forward_enabled, voicemail_greeting")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();

      if (data) {
        return new Response(
          JSON.stringify({
            connected: true,
            account_name: data.account_name || `...${data.account_sid.slice(-6)}`,
            phone_number: data.phone_number,
            forward_enabled: data.forward_enabled ?? false,
            forward_phone: data.forward_phone || "",
            voicemail_greeting: data.voicemail_greeting || "Please leave a message after the beep.",
            webhook_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/twilio-voice-webhook`,
            sms_webhook_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/twilio-sms-webhook`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ connected: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "update_voice_settings") {
      const updatePayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (forward_enabled !== undefined) updatePayload.forward_enabled = forward_enabled;
      if (forward_phone !== undefined) updatePayload.forward_phone = forward_phone || null;
      if (voicemail_greeting !== undefined) updatePayload.voicemail_greeting = voicemail_greeting || "Please leave a message after the beep.";

      console.log("Updating voice settings:", updatePayload);
      const { data: updateData, error } = await supabaseAdmin
        .from("org_twilio_connections")
        .update(updatePayload)
        .eq("org_id", orgId)
        .select();

      if (error) throw error;
      console.log("Update result:", updateData);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "save") {
      if (!account_sid || !auth_token) throw new Error("Account SID and Auth Token are required");

      // Validate credentials by calling Twilio API
      const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account_sid}.json`, {
        headers: {
          Authorization: "Basic " + btoa(`${account_sid}:${auth_token}`),
        },
      });

      if (!twilioRes.ok) {
        throw new Error("Invalid Twilio credentials. Please check your Account SID and Auth Token.");
      }

      const twilioAccount = await twilioRes.json();

      // Upsert
      const { error } = await supabaseAdmin
        .from("org_twilio_connections")
        .upsert(
          {
            org_id: orgId,
            account_sid,
            auth_token,
            phone_number: phone_number || null,
            account_name: twilioAccount.friendly_name || null,
            is_active: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "org_id" }
        );

      if (error) throw error;

      return new Response(
        JSON.stringify({ success: true, account_name: twilioAccount.friendly_name }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "remove") {
      await supabaseAdmin
        .from("org_twilio_connections")
        .delete()
        .eq("org_id", orgId);

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    throw new Error("Invalid action");
  } catch (error: any) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
