import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

// Public webhook called by Twilio when a forwarded cell phone answers.
// Returns TwiML with a short whisper message telling the recipient
// this is a business call (and who's calling), then bridges them to the caller.
// The caller hears ringing the entire time.

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Twilio Whisper OK", { status: 200 });
  }

  try {
    const url = new URL(req.url);
    const callerName = url.searchParams.get("caller_name") || "";
    const callerNumber = url.searchParams.get("caller_number") || "";

    // Build the whisper announcement
    let announcement = "Business call";
    if (callerName) {
      announcement += ` from ${callerName}`;
    } else if (callerNumber) {
      // Format the phone number for natural speech
      const digits = callerNumber.replace(/\D/g, "");
      const last10 = digits.slice(-10);
      if (last10.length === 10) {
        const formatted = `${last10.slice(0, 3)} ${last10.slice(3, 6)} ${last10.slice(6)}`;
        announcement += ` from ${formatted}`;
      }
    }
    announcement += ". Press any key to accept.";

    // <Gather> waits for a key press before connecting; if no input the call still connects.
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" timeout="6">
    <Say voice="Polly.Joanna">${escapeXml(announcement)}</Say>
  </Gather>
</Response>`;

    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  } catch (error: any) {
    console.error("Whisper error:", error.message);
    // Fallback: connect immediately
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response></Response>`;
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
