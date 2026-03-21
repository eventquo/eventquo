import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

// Simple TwiML endpoint that bridges an answered call to a destination number.
// Called by Twilio when the admin picks up their phone during a click-to-call.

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

    // When the admin answers, connect them to the destination number
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>Connecting your call now.</Say>
  <Dial callerId="${escapeXml(callerId)}">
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
