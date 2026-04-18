import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

// TwiML endpoint that bridges an answered leg to a destination number.
// Called by Twilio when one of the admin's phones (or browser) picks up
// during a click-to-call. The first leg to answer wins; the others stop ringing.

serve(async (req) => {
  if (req.method === "GET" || req.method === "POST") {
    const url = new URL(req.url);
    const dialTo = url.searchParams.get("dial_to") || "";
    const callerId = url.searchParams.get("caller_id") || "";

    if (!dialTo) {
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><Response><Say>No destination number provided.</Say><Hangup/></Response>`,
        { headers: { "Content-Type": "text/xml" } }
      );
    }

    // When a leg answers, connect them to the destination number
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Connecting your call now.</Say>
  <Dial callerId="${escapeXml(callerId)}" answerOnBridge="true">
    <Number>${escapeXml(dialTo)}</Number>
  </Dial>
</Response>`;

    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  }

  return new Response("OK", { status: 200 });
});

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
