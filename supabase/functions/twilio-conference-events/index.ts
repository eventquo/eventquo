import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// Conference orchestration:
//   ?event=add_targets  → place outbound calls to ring-enabled phones, join them to the conference
//   ?event=status       → handle Twilio conference status callbacks (start/end/join/leave)
//   ?event=wait         → silence audio (caller hears while waiting)
//   ?event=dtmf         → DTMF tone fired by a participant (press *ext or ##ext to transfer)
//   ?event=join_target  → TwiML returned to a freshly-dialed admin phone (whisper + join conference)

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);
  const event = url.searchParams.get("event") || "";

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    if (event === "wait") {
      // 30s of silence — Twilio loops automatically
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Pause length="30"/>
</Response>`;
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    if (event === "add_targets") {
      const orgId = url.searchParams.get("org_id") || "";
      const conference = url.searchParams.get("conference") || "";
      const callerNumber = url.searchParams.get("caller_number") || "";
      const callerName = url.searchParams.get("caller_name") || "";

      const { data: twilio } = await supabaseAdmin
        .from("org_twilio_connections")
        .select("account_sid, auth_token, phone_number, forward_phone, forward_phones, forward_enabled")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .single();

      if (!twilio) return new Response("no twilio", { status: 404 });

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const twilioAuth = "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`);

      // 1) Always invite the browser client (admin web dialer)
      const browserClientId = `admin-${orgId}`;
      const joinTargetParams = new URLSearchParams({
        conference,
        org_id: orgId,
        caller_number: callerNumber,
        caller_name: callerName,
      });
      const joinTargetUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=join_target&${joinTargetParams.toString()}`;

      // Place call to the browser client
      try {
        await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls.json`, {
          method: "POST",
          headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            To: `client:${browserClientId}`,
            From: twilio.phone_number,
            Url: joinTargetUrl,
            Timeout: "25",
          }),
        });
      } catch (e) { console.error("Browser dial failed:", e); }

      // 2) Place calls to ring-enabled forwarding phones (only if forwarding is on)
      if (twilio.forward_enabled) {
        const phones = collectRingEnabledPhones(twilio);
        for (const phone of phones) {
          try {
            await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls.json`, {
              method: "POST",
              headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                To: phone,
                From: twilio.phone_number, // Show business number on lock screen
                Url: joinTargetUrl,
                Timeout: "25",
              }),
            });
          } catch (e) {
            console.error(`Failed to dial ${phone}:`, e);
          }
        }
      }

      return new Response("ok", { status: 200 });
    }

    if (event === "join_target") {
      // TwiML returned to the answering admin phone/browser.
      // Plays a quick whisper announcing the caller, then joins the conference.
      // While in the conference, DTMF tones are captured and posted to ?event=dtmf
      const conference = url.searchParams.get("conference") || "";
      const orgId = url.searchParams.get("org_id") || "";
      const callerNumber = url.searchParams.get("caller_number") || "";
      const callerName = url.searchParams.get("caller_name") || "";
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

      const dtmfCbParams = new URLSearchParams({ org_id: orgId, conference });
      const dtmfCbUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=dtmf&${dtmfCbParams.toString()}`;

      const announceText = callerName
        ? `Incoming call from ${callerName}, ${formatNumberForSpeech(callerNumber)}`
        : `Incoming call from ${formatNumberForSpeech(callerNumber)}`;

      // Whisper, then join the conference. Capture DTMF for transfers.
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Joanna">${escapeXml(announceText)}. Press any key to accept.</Say>
  <Gather numDigits="1" timeout="3" actionOnEmptyResult="true">
    <Say voice="Polly.Joanna">Connecting now.</Say>
  </Gather>
  <Dial action="${escapeXml(supabaseUrl)}/functions/v1/twilio-conference-events?event=after_leave" timeout="60">
    <Conference
      startConferenceOnEnter="true"
      endConferenceOnExit="false"
      beep="false"
      waitUrl=""
      statusCallback="${escapeXml(supabaseUrl)}/functions/v1/twilio-conference-events?event=status&amp;conference=${escapeXml(conference)}&amp;org_id=${escapeXml(orgId)}"
      statusCallbackEvent="join leave"
      statusCallbackMethod="POST">
      ${escapeXml(conference)}
    </Conference>
  </Dial>
</Response>`;

      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    if (event === "after_leave") {
      // Hang up cleanly when the conference leg ends
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Hangup/>
</Response>`;
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    if (event === "status") {
      // Conference status callback — log it
      const formData = await req.formData();
      const statusEvent = formData.get("StatusCallbackEvent")?.toString() || "";
      const conferenceSid = formData.get("ConferenceSid")?.toString() || "";
      console.log(`[Conference] event=${statusEvent} sid=${conferenceSid}`);
      return new Response("ok", { status: 200 });
    }

    if (event === "dtmf") {
      // Twilio fires this when a participant pressed digits during the conference.
      // Body includes Digits + CallSid. We parse:
      //   *NNN  → blind transfer to extension NNN
      //   ##NNN → warm transfer to extension NNN
      const formData = await req.formData();
      const digits = formData.get("Digits")?.toString() || "";
      const callSid = formData.get("CallSid")?.toString() || "";
      const orgId = url.searchParams.get("org_id") || "";
      const conference = url.searchParams.get("conference") || "";

      console.log(`[DTMF] digits=${digits} callSid=${callSid} conf=${conference}`);

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      let mode: "blind" | "warm" | null = null;
      let ext = "";

      const blindMatch = digits.match(/^\*(\d+)$/);
      const warmMatch = digits.match(/^##(\d+)$/);
      if (blindMatch) { mode = "blind"; ext = blindMatch[1]; }
      else if (warmMatch) { mode = "warm"; ext = warmMatch[1]; }

      if (!mode || !ext) {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response/>`, {
          headers: { "Content-Type": "text/xml" },
        });
      }

      // Trigger transfer via the transfer-handler function
      const transferParams = new URLSearchParams({
        org_id: orgId,
        conference,
        extension: ext,
        mode,
        from_call_sid: callSid,
      });
      fetch(`${supabaseUrl}/functions/v1/twilio-transfer-handler?${transferParams.toString()}`, {
        method: "POST",
      }).catch((e) => console.error("Transfer trigger failed:", e));

      // Acknowledge silently
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response/>`, {
        headers: { "Content-Type": "text/xml" },
      });
    }

    return new Response("unknown event", { status: 400 });
  } catch (e: any) {
    console.error("Conference events error:", e.message, e.stack);
    return new Response("error", { status: 500 });
  }
});

function collectRingEnabledPhones(conn: any): string[] {
  const out: string[] = [];
  const arr = Array.isArray(conn.forward_phones) ? conn.forward_phones : [];
  for (const item of arr) {
    if (typeof item === "string") {
      // Legacy plain-string entry — assume ring-enabled
      if (item.trim()) out.push(item.trim());
    } else if (item && typeof item === "object") {
      const num = item.number;
      // Default to true if ring_enabled is missing (backwards compat)
      const ringOn = item.ring_enabled !== false;
      if (num && typeof num === "string" && num.trim() && ringOn) {
        out.push(num.trim());
      }
    }
  }
  if (out.length === 0 && conn.forward_phone && typeof conn.forward_phone === "string") {
    out.push(conn.forward_phone.trim());
  }
  return Array.from(new Set(out));
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatNumberForSpeech(num: string): string {
  // Strip non-digits, then space the digits so TTS reads them clearly
  const digits = (num || "").replace(/\D/g, "");
  if (!digits) return "unknown";
  return digits.split("").join(" ");
}
