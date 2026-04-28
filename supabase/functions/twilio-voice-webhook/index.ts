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
      // Mark as no-answer initially; will be upgraded to "voicemail" only if a recording is actually left.
      await supabaseAdmin.from("call_log").update({ status: "no-answer" }).eq("twilio_sid", callSid);
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    // === Conference-based routing ===
    // Putting the caller in a conference room lets us:
    //  - Ring multiple phones in parallel (only ones with ring_enabled = true)
    //  - Listen for DTMF transfers (*ext = blind, ##ext = warm) from any participant
    //  - Add/remove participants mid-call (transfers)
    const conferenceName = `inbound-${callSid}`;

    // Build the participant-creation URL — Twilio hits this when caller joins, and we add the dial targets
    const dialOutParams = new URLSearchParams({
      org_id: twilioConn.org_id,
      conference: conferenceName,
      caller_number: callerNumber,
      caller_name: clientName || "",
    });
    const dialOutUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=add_targets&${dialOutParams.toString()}`;

    // Conference status callback — fires on participant events; voicemail fallback if nobody answers
    const statusCbParams = new URLSearchParams({
      org_id: twilioConn.org_id,
      conference: conferenceName,
      voicemail_callback: voicemailCallbackUrl,
    });
    const statusCbUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=status&${statusCbParams.toString()}`;

    // Wait URL — silence while caller waits for someone to join
    const waitUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=wait`;

    // After the caller's conference ends, fall back to voicemail if no one answered
    const conferenceTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial action="${escapedVoicemailCallbackUrl}" timeout="30">
    <Conference
      startConferenceOnEnter="false"
      endConferenceOnExit="true"
      waitUrl="${escapeXml(waitUrl)}"
      statusCallback="${escapeXml(statusCbUrl)}"
      statusCallbackEvent="start end join leave"
      statusCallbackMethod="POST">
      ${escapeXml(conferenceName)}
    </Conference>
  </Dial>
</Response>`;

    // Fire the dial-out (asynchronously) — this places parallel calls to each ring-enabled phone
    fetch(dialOutUrl, { method: "POST" }).catch((e) => console.error("Dial-out trigger failed:", e));

    return new Response(conferenceTwiml, { headers: { "Content-Type": "text/xml" } });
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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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
  return schedules.find((s) => s.is_default) || null;
}
