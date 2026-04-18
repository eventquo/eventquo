import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// PUBLIC webhook called by Twilio — no JWT auth needed.

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Twilio Voice Webhook OK", { status: 200 });
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const contentType = req.headers.get("content-type") || "";
    let calledNumber = "";
    let callerNumber = "";
    let callSid = "";

    if (contentType.includes("form")) {
      const formData = await req.formData();
      calledNumber = formData.get("Called")?.toString() || formData.get("To")?.toString() || "";
      callerNumber = formData.get("Caller")?.toString() || formData.get("From")?.toString() || "";
      callSid = formData.get("CallSid")?.toString() || "";
    } else {
      const url = new URL(req.url);
      calledNumber = url.searchParams.get("Called") || url.searchParams.get("To") || "";
      callerNumber = url.searchParams.get("Caller") || url.searchParams.get("From") || "";
      callSid = url.searchParams.get("CallSid") || "";
    }

    console.log(`Incoming call from ${callerNumber} to ${calledNumber}, SID: ${callSid}`);

    const { data: twilioConn } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("org_id, phone_number, forward_phone, forward_phones, forward_enabled, voicemail_greeting")
      .eq("phone_number", calledNumber)
      .eq("is_active", true)
      .single();

    if (!twilioConn) {
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Sorry, this number is not configured. Goodbye.</Say>
  <Hangup/>
</Response>`;
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    // Match caller to a client
    let clientId: string | null = null;
    let clientName = "";
    const normalizedCaller = callerNumber.replace(/\D/g, "").slice(-10);
    if (normalizedCaller.length >= 10) {
      const { data: clients } = await supabaseAdmin
        .from("clients")
        .select("id, phone, first_name, last_name")
        .eq("org_id", twilioConn.org_id)
        .not("phone", "is", null);

      if (clients) {
        const match = clients.find((c) => {
          const cPhone = (c.phone || "").replace(/\D/g, "").slice(-10);
          return cPhone === normalizedCaller;
        });
        if (match) {
          clientId = match.id;
          clientName = `${match.first_name || ""} ${match.last_name || ""}`.trim();
        }
      }
    }

    // Resolve active voicemail schedule
    const { data: schedules } = await supabaseAdmin
      .from("voicemail_schedules")
      .select("id, name, audio_url, ring_phones, timezone, days_of_week, start_time, end_time, priority, is_active, is_default")
      .eq("org_id", twilioConn.org_id)
      .eq("is_active", true)
      .order("priority", { ascending: true });

    const activeSchedule = pickActiveSchedule(schedules || []);
    console.log("Active schedule:", activeSchedule?.name || "(none)");

    // Log the inbound call
    await supabaseAdmin.from("call_log").insert({
      org_id: twilioConn.org_id,
      to_number: calledNumber,
      from_number: callerNumber,
      status: "ringing",
      twilio_sid: callSid,
      client_id: clientId,
      direction: "inbound",
    });

    // Push + alert
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    try {
      await fetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
        body: JSON.stringify({ type: "incoming_call", org_id: twilioConn.org_id, caller_number: clientName || callerNumber }),
      });
    } catch (e) { console.error("Push fail:", e); }
    try {
      await fetch(`${supabaseUrl}/functions/v1/send-alert-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
        body: JSON.stringify({
          action_key: "incoming_call",
          org_id: twilioConn.org_id,
          title: `Incoming Call from ${clientName || callerNumber}`,
          body: `You received a phone call from ${clientName || callerNumber}.`,
          url: "/admin/conversations",
        }),
      });
    } catch (e) { console.error("Alert email fail:", e); }

    const ringPhones = activeSchedule ? activeSchedule.ring_phones !== false : true;
    const greetingAudioUrl = activeSchedule?.audio_url || null;
    const greetingText = !greetingAudioUrl ? (twilioConn.voicemail_greeting || "Please leave a message after the beep.") : null;

    const voicemailParams = new URLSearchParams({
      org_id: twilioConn.org_id,
      call_sid: callSid,
      from: callerNumber,
      to: calledNumber,
    });
    if (clientId) voicemailParams.set("client_id", clientId);
    if (greetingAudioUrl) voicemailParams.set("greeting_url", greetingAudioUrl);
    if (greetingText) voicemailParams.set("greeting_text", greetingText);
    const voicemailCallbackUrl = `${supabaseUrl}/functions/v1/twilio-voicemail-callback?${voicemailParams.toString()}`;
    const escapedVoicemailCallbackUrl = escapeXml(voicemailCallbackUrl);

    // If schedule says "don't ring phones" → straight to voicemail
    if (!ringPhones) {
      const greetingTwiml = greetingAudioUrl
        ? `<Play>${escapeXml(greetingAudioUrl)}</Play>`
        : `<Say>${escapeXml(greetingText || "Please leave a message after the beep.")}</Say>`;
      const recordCb = escapeXml(voicemailCallbackUrl);
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${greetingTwiml}
  <Record maxLength="120" playBeep="true" action="${recordCb}"/>
  <Say>No message was recorded. Goodbye.</Say>
  <Hangup/>
</Response>`;
      await supabaseAdmin.from("call_log").update({ status: "voicemail" }).eq("twilio_sid", callSid);
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    const browserClientId = `admin-${twilioConn.org_id}`;
    const forwardNumbers = collectForwardNumbers(twilioConn);

    // Build whisper URL — announces the real caller to the cell phone before bridging.
    const whisperParams = new URLSearchParams({
      caller_number: callerNumber,
    });
    if (clientName) whisperParams.set("caller_name", clientName);
    const whisperUrl = `${supabaseUrl}/functions/v1/twilio-whisper?${whisperParams.toString()}`;
    const escapedWhisperUrl = escapeXml(whisperUrl);

    const numberDials = (twilioConn.forward_enabled ? forwardNumbers : [])
      .map((n) => `    <Number url="${escapedWhisperUrl}">${escapeXml(n)}</Number>`)
      .join("\n");

    // Show the BUSINESS Twilio number on the cell phone's lock screen
    // so it's instantly recognizable as a work call.
    const businessCallerId = escapeXml(twilioConn.phone_number);

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial timeout="25" action="${escapedVoicemailCallbackUrl}" answerOnBridge="true" callerId="${businessCallerId}">
    <Client>${escapeXml(browserClientId)}</Client>${numberDials ? "\n" + numberDials : ""}
  </Dial>
</Response>`;

    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  } catch (error: any) {
    console.error("Voice webhook error:", error.message, error.stack);
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>An error occurred. Please try again later.</Say>
  <Hangup/>
</Response>`;
    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  }
});

function collectForwardNumbers(conn: any): string[] {
  const out: string[] = [];
  const arr = Array.isArray(conn.forward_phones) ? conn.forward_phones : [];
  for (const item of arr) {
    const num = typeof item === "string" ? item : item?.number;
    if (num && typeof num === "string" && num.trim()) out.push(num.trim());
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

// Determine which schedule is currently active.
// Strategy: among schedules whose day-of-week + time window contains "now in their TZ",
// return the one with the lowest priority number. If none match, return the default schedule.
function pickActiveSchedule(schedules: any[]): any | null {
  if (!schedules || schedules.length === 0) return null;
  const now = new Date();
  const matched: any[] = [];
  for (const s of schedules) {
    try {
      const tz = s.timezone || "America/Los_Angeles";
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(now);
      const wdMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const weekday = wdMap[parts.find((p) => p.type === "weekday")?.value || ""] ?? -1;
      const hour = Number(parts.find((p) => p.type === "hour")?.value || "0");
      const minute = Number(parts.find((p) => p.type === "minute")?.value || "0");
      const minsNow = hour * 60 + minute;

      const days: number[] = Array.isArray(s.days_of_week) ? s.days_of_week.map((d: any) => Number(d)) : [];
      if (!days.includes(weekday)) continue;

      const [sh, sm] = String(s.start_time || "00:00").split(":").map(Number);
      const [eh, em] = String(s.end_time || "23:59").split(":").map(Number);
      const startMins = sh * 60 + (sm || 0);
      const endMins = eh * 60 + (em || 0);

      let inWindow = false;
      if (startMins <= endMins) {
        inWindow = minsNow >= startMins && minsNow < endMins;
      } else {
        // Overnight window (e.g. 22:00 → 06:00)
        inWindow = minsNow >= startMins || minsNow < endMins;
      }
      if (inWindow) matched.push(s);
    } catch (e) {
      console.error("Schedule eval error:", e);
    }
  }
  if (matched.length > 0) {
    matched.sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
    return matched[0];
  }
  // Fallback: default schedule
  return schedules.find((s) => s.is_default) || null;
}
