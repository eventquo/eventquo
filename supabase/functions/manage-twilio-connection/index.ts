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
    if (userError || !userData.user) throw new Error("Your sign-in has expired. Please sign out of EventQuo and sign back in, then try again.");
    const userId = userData.user.id;

    const body = await req.json();
    const { action, account_sid: rawSid, auth_token: rawToken, phone_number, forward_phone, forward_phones, forward_enabled, voicemail_greeting } = body;
    const account_sid = typeof rawSid === "string" ? rawSid.trim() : rawSid;
    const auth_token = typeof rawToken === "string" ? rawToken.trim() : rawToken;

    // Get org_id — allow admin or staff (staff can toggle their own DND / view org members)
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userId)
      .in("role", ["admin", "staff"])
      .limit(1)
      .maybeSingle();
    if (!roleRow?.org_id) throw new Error("No organization found");
    const orgId = roleRow.org_id;
    const isAdmin = roleRow.role === "admin";

    // Restrict mutating actions to admins only
    const adminOnlyActions = new Set([
      "save", "remove", "setup_browser_calling", "disable_browser_calling",
      "configure_webhooks", "update_voice_settings", "update_phone",
      "save_schedule", "delete_schedule", "upload_schedule_audio",
    ]);
    if (adminOnlyActions.has(action) && !isAdmin) {
      throw new Error("Admin role required");
    }

    if (action === "setup_browser_calling") {
      // Auto-create API Key + TwiML App via Twilio API
      const { data: conn } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("account_sid, auth_token, phone_number, api_key_sid")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();
      if (!conn) throw new Error("No Twilio connection found");

      const twilioAuth = "Basic " + btoa(`${conn.account_sid}:${conn.auth_token}`);
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const voiceConnectUrl = `${supabaseUrl}/functions/v1/twilio-voice-connect`;

      // 1. Create a TwiML Application
      const appRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${conn.account_sid}/Applications.json`,
        {
          method: "POST",
          headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            FriendlyName: "EventQuo Browser Dialer",
            VoiceUrl: voiceConnectUrl,
            VoiceMethod: "POST",
          }),
        }
      );
      if (!appRes.ok) {
        const errText = await appRes.text();
        throw new Error(`Failed to create TwiML App: ${errText}`);
      }
      const appData = await appRes.json();
      const twimlAppSid = appData.sid;

      // 2. Create an API Key
      const keyRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${conn.account_sid}/Keys.json`,
        {
          method: "POST",
          headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ FriendlyName: "EventQuo Voice SDK Key" }),
        }
      );
      if (!keyRes.ok) {
        const errText = await keyRes.text();
        throw new Error(`Failed to create API Key: ${errText}`);
      }
      const keyData = await keyRes.json();

      // 3. Store in DB
      const { error: updateErr } = await supabaseAdmin
        .from("org_twilio_connections")
        .update({
          api_key_sid: keyData.sid,
          api_key_secret: keyData.secret,
          twiml_app_sid: twimlAppSid,
          updated_at: new Date().toISOString(),
        })
        .eq("org_id", orgId);
      if (updateErr) throw updateErr;

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "disable_browser_calling") {
      const { error: updateErr } = await supabaseAdmin
        .from("org_twilio_connections")
        .update({
          api_key_sid: null,
          api_key_secret: null,
          twiml_app_sid: null,
          updated_at: new Date().toISOString(),
        })
        .eq("org_id", orgId);
      if (updateErr) throw updateErr;

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "check") {
      const { data } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("account_sid, auth_token, account_name, phone_number, is_active, forward_phone, forward_phones, forward_enabled, voicemail_greeting, api_key_sid, twiml_app_sid")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();

      if (data) {
        // Fetch Twilio account balance
        let balance: string | null = null;
        let currency: string | null = null;
        try {
          const twilioAuth = "Basic " + btoa(`${data.account_sid}:${data.auth_token}`);
          const balRes = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${data.account_sid}/Balance.json`,
            { headers: { Authorization: twilioAuth } }
          );
          if (balRes.ok) {
            const balData = await balRes.json();
            balance = balData.balance;
            currency = balData.currency;
          }
        } catch (e) {
          console.error("Failed to fetch Twilio balance:", e);
        }

        // Normalize forward_phones — fall back to legacy single field if empty
        let forwardPhonesOut: Array<{ number: string; label?: string; extension?: string; user_id?: string | null; ring_enabled?: boolean }> = [];
        if (Array.isArray(data.forward_phones) && data.forward_phones.length > 0) {
          forwardPhonesOut = data.forward_phones
            .map((it: any) => {
              if (typeof it === "string") return { number: it, ring_enabled: true };
              return {
                number: it?.number,
                label: it?.label,
                extension: it?.extension,
                user_id: it?.user_id ?? null,
                ring_enabled: it?.ring_enabled !== false,
              };
            })
            .filter((it: any) => it.number);
        } else if (data.forward_phone) {
          forwardPhonesOut = [{ number: data.forward_phone, label: "Primary", ring_enabled: true }];
        }

        return new Response(
          JSON.stringify({
            connected: true,
            account_name: data.account_name || `...${data.account_sid.slice(-6)}`,
            phone_number: data.phone_number,
            forward_enabled: data.forward_enabled ?? false,
            forward_phone: data.forward_phone || "",
            forward_phones: forwardPhonesOut,
            voicemail_greeting: data.voicemail_greeting || "Please leave a message after the beep.",
            webhook_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/twilio-voice-webhook`,
            sms_webhook_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/twilio-sms-webhook`,
            browser_calling_enabled: !!(data.api_key_sid && data.twiml_app_sid),
            balance,
            currency,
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
      if (forward_phones !== undefined) {
        const normalized = Array.isArray(forward_phones)
          ? forward_phones
              .map((it: any) => {
                const number = typeof it === "string" ? it : it?.number;
                if (!number || typeof number !== "string" || !number.trim()) return null;
                const label = typeof it === "object" ? it?.label : undefined;
                const extension = typeof it === "object" ? it?.extension : undefined;
                const userId = typeof it === "object" ? it?.user_id : undefined;
                const ringEnabled = typeof it === "object" ? it?.ring_enabled : true;
                return {
                  number: number.trim(),
                  ...(label ? { label: String(label).trim() } : {}),
                  ...(extension ? { extension: String(extension).trim() } : {}),
                  ...(userId ? { user_id: String(userId) } : {}),
                  ring_enabled: ringEnabled !== false,
                };
              })
              .filter(Boolean)
          : [];
        updatePayload.forward_phones = normalized;
        updatePayload.forward_phone = (normalized as any[])[0]?.number || null;
      }
      if (voicemail_greeting !== undefined) updatePayload.voicemail_greeting = voicemail_greeting || "Please leave a message after the beep.";

      const { error } = await supabaseAdmin
        .from("org_twilio_connections")
        .update(updatePayload)
        .eq("org_id", orgId);

      if (error) throw error;

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "update_phone") {
      const cleaned = typeof phone_number === "string" ? phone_number.replace(/[\s()-]/g, "") : "";
      if (!cleaned || !/^\+[1-9]\d{6,14}$/.test(cleaned)) {
        throw new Error("Enter a valid phone number in E.164 format (e.g. +15551234567)");
      }
      const { error } = await supabaseAdmin
        .from("org_twilio_connections")
        .update({ phone_number: cleaned, updated_at: new Date().toISOString() })
        .eq("org_id", orgId);
      if (error) throw error;
      return new Response(
        JSON.stringify({ success: true, phone_number: cleaned }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "configure_webhooks") {
      const { data: conn } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("account_sid, auth_token, phone_number")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();

      if (!conn) throw new Error("No Twilio connection found");
      if (!conn.phone_number) throw new Error("No phone number configured");

      const twilioAuth = "Basic " + btoa(`${conn.account_sid}:${conn.auth_token}`);
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const voiceWebhookUrl = `${supabaseUrl}/functions/v1/twilio-voice-webhook`;
      const smsWebhookUrl = `${supabaseUrl}/functions/v1/twilio-sms-webhook`;

      const searchRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${conn.account_sid}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(conn.phone_number)}`,
        { headers: { Authorization: twilioAuth } }
      );
      if (!searchRes.ok) throw new Error("Failed to look up phone number on Twilio");
      const searchData = await searchRes.json();
      const phoneSid = searchData.incoming_phone_numbers?.[0]?.sid;
      if (!phoneSid) throw new Error("Phone number not found on Twilio account");

      const updateRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${conn.account_sid}/IncomingPhoneNumbers/${phoneSid}.json`,
        {
          method: "POST",
          headers: {
            Authorization: twilioAuth,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            VoiceUrl: voiceWebhookUrl,
            VoiceMethod: "POST",
            SmsUrl: smsWebhookUrl,
            SmsMethod: "POST",
          }),
        }
      );

      if (!updateRes.ok) {
        const errText = await updateRes.text();
        throw new Error(`Failed to configure webhooks: ${errText}`);
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "save") {
      if (!account_sid || !auth_token) throw new Error("Account SID and Auth Token are required");

      const twilioAuth = "Basic " + btoa(`${account_sid}:${auth_token}`);
      const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account_sid}.json`, {
        headers: { Authorization: twilioAuth },
      });
      if (!/^AC[0-9a-fA-F]{32}$/.test(account_sid)) {
        throw new Error(account_sid.startsWith("SK")
          ? "That looks like an API Key SID (starts with SK). Please use your Account SID — it starts with AC and is on your Twilio Console home page."
          : "Account SID should start with AC and be 34 characters long. Copy it from your Twilio Console home page.");
      }
      if (!twilioRes.ok) {
        const detail = await twilioRes.text().catch(() => "");
        console.error("Twilio credential check failed", twilioRes.status, detail);
        throw new Error(twilioRes.status === 401
          ? "Twilio rejected the Account SID / Auth Token. Copy the Auth Token again from your Twilio Console (click 'Show'), and make sure the account isn't suspended."
          : `Twilio returned an error (${twilioRes.status}). Please try again.`);
      }
      const twilioAccount = await twilioRes.json();

      let finalPhone = phone_number || null;
      if (!finalPhone) {
        const numRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${account_sid}/IncomingPhoneNumbers.json?PageSize=1`,
          { headers: { Authorization: twilioAuth } }
        );
        if (numRes.ok) {
          const numData = await numRes.json();
          if (numData.incoming_phone_numbers?.length > 0) {
            finalPhone = numData.incoming_phone_numbers[0].phone_number;
          }
        }
      }

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const voiceWebhookUrl = `${supabaseUrl}/functions/v1/twilio-voice-webhook`;
      const smsWebhookUrl = `${supabaseUrl}/functions/v1/twilio-sms-webhook`;

      if (finalPhone) {
        const searchRes = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${account_sid}/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(finalPhone)}`,
          { headers: { Authorization: twilioAuth } }
        );
        if (searchRes.ok) {
          const searchData = await searchRes.json();
          const phoneSid = searchData.incoming_phone_numbers?.[0]?.sid;
          if (phoneSid) {
            await fetch(
              `https://api.twilio.com/2010-04-01/Accounts/${account_sid}/IncomingPhoneNumbers/${phoneSid}.json`,
              {
                method: "POST",
                headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ VoiceUrl: voiceWebhookUrl, VoiceMethod: "POST", SmsUrl: smsWebhookUrl, SmsMethod: "POST" }),
              }
            );
          }
        }
      }

      const { error } = await supabaseAdmin
        .from("org_twilio_connections")
        .upsert(
          {
            org_id: orgId,
            account_sid,
            auth_token,
            phone_number: finalPhone,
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

    // ===== Voicemail Schedules =====
    if (action === "list_schedules") {
      const { data, error } = await supabaseAdmin
        .from("voicemail_schedules")
        .select("*")
        .eq("org_id", orgId)
        .order("priority", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ schedules: data || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save_schedule") {
      const s = body.schedule || {};
      const payload: Record<string, any> = {
        org_id: orgId,
        name: String(s.name || "Untitled").trim().slice(0, 100),
        audio_url: s.audio_url || null,
        audio_path: s.audio_path || null,
        ring_phones: s.ring_phones !== false,
        timezone: s.timezone || "America/Los_Angeles",
        days_of_week: Array.isArray(s.days_of_week) ? s.days_of_week.map((d: any) => Number(d)).filter((d: number) => d >= 0 && d <= 6) : [1, 2, 3, 4, 5],
        start_time: s.start_time || "09:00",
        end_time: s.end_time || "17:00",
        priority: Number.isFinite(Number(s.priority)) ? Number(s.priority) : 100,
        is_active: s.is_active !== false,
        is_default: s.is_default === true,
        updated_at: new Date().toISOString(),
      };

      // If marking as default, clear other defaults
      if (payload.is_default) {
        await supabaseAdmin
          .from("voicemail_schedules")
          .update({ is_default: false })
          .eq("org_id", orgId);
      }

      let result;
      if (s.id) {
        result = await supabaseAdmin
          .from("voicemail_schedules")
          .update(payload)
          .eq("id", s.id)
          .eq("org_id", orgId)
          .select()
          .single();
      } else {
        result = await supabaseAdmin
          .from("voicemail_schedules")
          .insert(payload)
          .select()
          .single();
      }
      if (result.error) throw result.error;
      return new Response(JSON.stringify({ schedule: result.data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_schedule") {
      const id = body.id;
      if (!id) throw new Error("Missing schedule id");

      // Best-effort: remove audio file if present and owned by this org
      const { data: existing } = await supabaseAdmin
        .from("voicemail_schedules")
        .select("audio_path, org_id")
        .eq("id", id)
        .eq("org_id", orgId)
        .single();
      if (existing?.audio_path) {
        await supabaseAdmin.storage.from("voicemails").remove([existing.audio_path]);
      }

      const { error } = await supabaseAdmin
        .from("voicemail_schedules")
        .delete()
        .eq("id", id)
        .eq("org_id", orgId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "upload_schedule_audio") {
      // Body: { filename, content_type, base64 }
      const { filename, content_type, base64 } = body;
      if (!filename || !base64) throw new Error("Missing file");
      const safeName = String(filename).replace(/[^\w.\-]/g, "_");
      const path = `greetings/${orgId}/${Date.now()}_${safeName}`;
      const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

      const { error: upErr } = await supabaseAdmin.storage
        .from("voicemails")
        .upload(path, bin, {
          contentType: content_type || "audio/mpeg",
          upsert: false,
        });
      if (upErr) throw upErr;

      // Long-lived signed URL (1 year) so Twilio can <Play> it
      const { data: signed, error: signErr } = await supabaseAdmin.storage
        .from("voicemails")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (signErr) throw signErr;

      return new Response(
        JSON.stringify({ audio_path: path, audio_url: signed.signedUrl }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ===== List org members for "Assign user" dropdown =====
    if (action === "list_org_members") {
      const { data: roles } = await supabaseAdmin
        .from("user_roles")
        .select("user_id, role")
        .eq("org_id", orgId)
        .in("role", ["admin", "staff"]);
      const userIds = (roles || []).map((r: any) => r.user_id);
      if (userIds.length === 0) {
        return new Response(JSON.stringify({ members: [] }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, first_name, last_name, email")
        .in("id", userIds);
      const members = (profiles || []).map((p: any) => ({
        id: p.id,
        name: p.full_name || `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.email || "Unnamed",
        email: p.email,
      }));
      return new Response(JSON.stringify({ members }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ===== Get the current user's assigned phone + DND status =====
    if (action === "get_my_phone") {
      const { data: conn } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("forward_phones, forward_enabled")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .maybeSingle();
      const arr = Array.isArray(conn?.forward_phones) ? conn!.forward_phones as any[] : [];
      const mine = arr.find((it: any) => typeof it === "object" && it?.user_id === userId) || null;
      return new Response(JSON.stringify({
        has_phone: !!mine,
        phone: mine,
        forward_enabled: conn?.forward_enabled ?? false,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ===== A user toggles their own DND (ring on/off) for their assigned phone =====
    if (action === "toggle_my_ring") {
      const ring = body.ring_enabled !== false;
      const { data: conn } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("forward_phones")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();
      if (!conn) throw new Error("No Twilio connection");
      const arr = Array.isArray(conn.forward_phones) ? conn.forward_phones : [];
      const updated = arr.map((it: any) => {
        if (typeof it === "object" && it && it.user_id === userId) {
          return { ...it, ring_enabled: ring };
        }
        return it;
      });
      const { error } = await supabaseAdmin
        .from("org_twilio_connections")
        .update({ forward_phones: updated, updated_at: new Date().toISOString() })
        .eq("org_id", orgId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, ring_enabled: ring }), {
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
