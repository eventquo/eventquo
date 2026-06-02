import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// Public webhook called by Twilio after voicemail recording or dial action.

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Voicemail Callback OK", { status: 200 });
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const url = new URL(req.url);
    const orgId = url.searchParams.get("org_id");
    const callSid = url.searchParams.get("call_sid");
    const fromNumber = url.searchParams.get("from") || "";
    const toNumber = url.searchParams.get("to") || "";
    const clientId = url.searchParams.get("client_id") || null;
    const greetingUrl = url.searchParams.get("greeting_url") || "";
    const greetingTextParam = url.searchParams.get("greeting_text") || "";

    if (!orgId) {
      return new Response("Missing org_id", { status: 400 });
    }

    const formData = await req.formData();

    // Check if this is a dial status callback (forwarding result)
    const dialCallStatus = formData.get("DialCallStatus")?.toString() ||
      url.searchParams.get("answered") || "";
    const recordingUrl = formData.get("RecordingUrl")?.toString() || "";
    const recordingSid = formData.get("RecordingSid")?.toString() || "";
    const recordingDuration = parseInt(formData.get("RecordingDuration")?.toString() || "0", 10);

    console.log("Voicemail callback:", {
      orgId,
      callSid,
      dialCallStatus,
      recordingUrl,
      recordingSid,
      recordingDuration,
    });

    // If this is a dial action callback and call was NOT answered, return voicemail TwiML
    if (dialCallStatus && dialCallStatus !== "completed") {
      if (callSid) {
        await supabaseAdmin
          .from("call_log")
          .update({ status: dialCallStatus })
          .eq("twilio_sid", callSid);
      }
    } else if (dialCallStatus === "completed" && callSid) {
      // Forwarded call was answered and has now ended — mark it as answered in the log.
      await supabaseAdmin
        .from("call_log")
        .update({ status: "answered" })
        .eq("twilio_sid", callSid);
      return new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response/>", { headers: { "Content-Type": "text/xml" } });
    }

    if (dialCallStatus && dialCallStatus !== "completed") {

      // Greeting: prefer the audio URL passed in by the voice webhook (resolved from active schedule).
      // Fall back to the text greeting param, then to the org's default greeting.
      let greetingTwiml: string;
      if (greetingUrl) {
        greetingTwiml = `<Play>${escapeXml(greetingUrl)}</Play>`;
      } else if (greetingTextParam) {
        greetingTwiml = `<Say>${escapeXml(greetingTextParam)}</Say>`;
      } else {
        const { data: twilioConn } = await supabaseAdmin
          .from("org_twilio_connections")
          .select("voicemail_greeting")
          .eq("org_id", orgId)
          .single();
        const greeting = twilioConn?.voicemail_greeting || "Please leave a message after the beep.";
        greetingTwiml = `<Say>${escapeXml(greeting)}</Say>`;
      }

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const params = new URLSearchParams({ org_id: orgId, call_sid: callSid || "", from: fromNumber, to: toNumber });
      if (clientId) params.set("client_id", clientId);
      const recordingCallbackUrl = `${supabaseUrl}/functions/v1/twilio-voicemail-callback?${params.toString()}`;
      const escapedRecordingCallbackUrl = escapeXml(recordingCallbackUrl);

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${greetingTwiml}
  <Record maxLength="120" playBeep="true" action="${escapedRecordingCallbackUrl}"/>
  <Say>No message was recorded. Goodbye.</Say>
  <Hangup/>
</Response>`;

      return new Response(twiml, {
        headers: { "Content-Type": "text/xml" },
      });
    }

    // If we have a recording, save it (idempotent — Twilio may fire both action + status callbacks)
    if (recordingUrl && recordingSid) {
      // Check if this recording was already saved
      const { data: existing } = await supabaseAdmin
        .from("voicemails")
        .select("id")
        .eq("twilio_recording_sid", recordingSid)
        .maybeSingle();

      if (existing) {
        console.log(`Voicemail recording ${recordingSid} already saved, skipping`);
        const twiml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response><Hangup/></Response>`;
        return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
      }

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("voicemails")
        .insert({
          org_id: orgId,
          from_number: fromNumber,
          to_number: toNumber,
          recording_url: recordingUrl + ".mp3",
          recording_duration: recordingDuration,
          twilio_call_sid: callSid,
          twilio_recording_sid: recordingSid,
          client_id: clientId,
        })
        .select("id")
        .single();

      if (insertErr) {
        // Race condition — another callback inserted first; treat as success
        console.log(`Voicemail insert race for ${recordingSid}:`, insertErr.message);
        const twiml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response><Hangup/></Response>`;
        return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
      }

      const vmData = inserted;

      // Log voicemail to contact notes if we have a client_id
      if (clientId && vmData?.id) {
        // Get an admin user_id for this org to attribute the note
        const { data: adminRole } = await supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .eq("org_id", orgId)
          .eq("role", "admin")
          .limit(1)
          .single();

        if (adminRole?.user_id) {
          await supabaseAdmin.from("client_comments").insert({
            client_id: clientId,
            user_id: adminRole.user_id,
            content: `Voicemail from ${fromNumber} (${recordingDuration}s)`,
            comm_type: "voicemail",
            subject: `voicemail:${vmData.id}`,
          });
        }
      }

      // Update call log status
      if (callSid) {
        await supabaseAdmin
          .from("call_log")
          .update({ status: "voicemail" })
          .eq("twilio_sid", callSid);
      }

      // Send push notification for voicemail
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      try {
        await fetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({
            type: "voicemail",
            org_id: orgId,
            caller_number: fromNumber,
            duration: recordingDuration,
          }),
        });
      } catch (e) {
        console.error("Failed to send voicemail push:", e);
      }

      console.log(`Voicemail saved for org ${orgId}, recording: ${recordingSid}`);
    }

    // Return empty TwiML to end call
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Thank you. Goodbye.</Say>
  <Hangup/>
</Response>`;

    return new Response(twiml, {
      headers: { "Content-Type": "text/xml" },
    });
  } catch (error: any) {
    console.error("Voicemail callback error:", error);
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Hangup/>
</Response>`;
    return new Response(twiml, {
      headers: { "Content-Type": "text/xml" },
    });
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
