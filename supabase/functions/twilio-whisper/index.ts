import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

// Whisper disabled — return empty TwiML so Twilio bridges the call immediately.
serve(async (_req) => {
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response></Response>`;
  return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
});

