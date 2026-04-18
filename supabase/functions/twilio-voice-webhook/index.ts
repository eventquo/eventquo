import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// This is a PUBLIC webhook called by Twilio — no JWT auth needed.
// Twilio sends form-encoded POST with call details.

serve(async (req) => {
  // CORS not needed for Twilio webhooks, but handle GET for testing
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
    console.log("Content-Type:", contentType);

    let calledNumber = "";
    let callerNumber = "";
    let callSid = "";

    if (contentType.includes("form")) {
      const formData = await req.formData();
      calledNumber = formData.get("Called")?.toString() || formData.get("To")?.toString() || "";
      callerNumber = formData.get("Caller")?.toString() || formData.get("From")?.toString() || "";
      callSid = formData.get("CallSid")?.toString() || "";
    } else {
      // Fallback: try URL params
      const url = new URL(req.url);
      calledNumber = url.searchParams.get("Called") || url.searchParams.get("To") || "";
      callerNumber = url.searchParams.get("Caller") || url.searchParams.get("From") || "";
      callSid = url.searchParams.get("CallSid") || "";
    }

    console.log(`Incoming call from ${callerNumber} to ${calledNumber}, SID: ${callSid}`);

    // Find the org by their Twilio phone number
    const { data: twilioConn, error: connError } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("org_id, phone_number, forward_phone, forward_phones, forward_enabled, voicemail_greeting")
      .eq("phone_number", calledNumber)
      .eq("is_active", true)
      .single();

    console.log("twilioConn lookup:", twilioConn ? "found" : "not found", connError ? `error: ${connError.message}` : "");

    if (!twilioConn) {
      // No org found for this number — play a generic message
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Sorry, this number is not configured. Goodbye.</Say>
  <Hangup/>
</Response>`;
      return new Response(twiml, {
        headers: { "Content-Type": "text/xml" },
      });
    }

    // Try to match caller to a client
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

    // Send push notification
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
          type: "incoming_call",
          org_id: twilioConn.org_id,
          caller_number: clientName || callerNumber,
        }),
      });
    } catch (e) {
      console.error("Failed to send push notification:", e);
    }

    // Send alert email
    try {
      await fetch(`${supabaseUrl}/functions/v1/send-alert-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({
          action_key: "incoming_call",
          org_id: twilioConn.org_id,
          title: `Incoming Call from ${clientName || callerNumber}`,
          body: `You received a phone call from ${clientName || callerNumber}.`,
          url: "/admin/conversations",
        }),
      });
    } catch (e) {
      console.error("Failed to send alert email:", e);
    }

    const voicemailGreeting = twilioConn.voicemail_greeting || "Please leave a message after the beep.";
    const voicemailCallbackUrl = `${supabaseUrl}/functions/v1/twilio-voicemail-callback?org_id=${twilioConn.org_id}&call_sid=${callSid}&from=${encodeURIComponent(callerNumber)}&to=${encodeURIComponent(calledNumber)}${clientId ? `&client_id=${clientId}` : ""}`;
    const escapedVoicemailCallbackUrl = escapeXml(voicemailCallbackUrl);

    const browserClientId = `admin-${twilioConn.org_id}`;

    // Collect all forwarding numbers (new array + legacy single field for backwards compat)
    const forwardNumbers = collectForwardNumbers(twilioConn);
    console.log("forward_enabled:", twilioConn.forward_enabled, "forward numbers:", forwardNumbers);

    // Build the Dial element: ring browser + all cell phones simultaneously.
    // First to answer wins; the others stop ringing automatically.
    const numberDials = (twilioConn.forward_enabled ? forwardNumbers : [])
      .map((n) => `    <Number>${escapeXml(n)}</Number>`)
      .join("\n");

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial timeout="25" action="${escapedVoicemailCallbackUrl}" answerOnBridge="true">
    <Client>${escapeXml(browserClientId)}</Client>${numberDials ? "\n" + numberDials : ""}
  </Dial>
</Response>`;

    console.log("Returning TwiML:", twiml.substring(0, 400));

    return new Response(twiml, {
      headers: { "Content-Type": "text/xml" },
    });
  } catch (error: any) {
    console.error("Error handling voice webhook:", error.message, error.stack);
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>An error occurred. Please try again later.</Say>
  <Hangup/>
</Response>`;
    return new Response(twiml, {
      headers: { "Content-Type": "text/xml" },
    });
  }
});

function collectForwardNumbers(conn: any): string[] {
  const out: string[] = [];
  const arr = Array.isArray(conn.forward_phones) ? conn.forward_phones : [];
  for (const item of arr) {
    const num = typeof item === "string" ? item : item?.number;
    if (num && typeof num === "string" && num.trim()) out.push(num.trim());
  }
  // Legacy fallback: include single forward_phone if list is empty
  if (out.length === 0 && conn.forward_phone && typeof conn.forward_phone === "string") {
    out.push(conn.forward_phone.trim());
  }
  // Dedupe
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
