import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// Called by Twilio when a browser-initiated (Voice SDK) outbound call connects.
// Returns TwiML to dial the destination number.

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Twilio Voice Connect OK", { status: 200 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let toNumber = "";
    let callerId = "";

    if (contentType.includes("form")) {
      const formData = await req.formData();
      toNumber = formData.get("To")?.toString() || "";
      callerId = formData.get("From")?.toString() || formData.get("Caller")?.toString() || "";
    } else {
      const url = new URL(req.url);
      toNumber = url.searchParams.get("To") || "";
      callerId = url.searchParams.get("From") || url.searchParams.get("Caller") || "";
    }

    // Normalize phone number: ensure E.164 for North American numbers
    toNumber = normalizePhone(toNumber);

    console.log(`Voice Connect: dialing ${toNumber}, callerId: ${callerId}`);

    if (!toNumber) {
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>No destination number provided.</Say>
  <Hangup/>
</Response>`;
      return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
    }

    // If callerId is a client identity (not a phone number), look up the org's Twilio number
    let dialCallerId = callerId;
    if (callerId.startsWith("client:")) {
      // Extract org_id from "client:admin-{orgId}"
      const orgId = callerId.replace("client:admin-", "");
      if (orgId) {
        try {
          const supabaseAdmin = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
            { auth: { persistSession: false } }
          );
          const { data: twilio } = await supabaseAdmin
            .from("org_twilio_connections")
            .select("phone_number")
            .eq("org_id", orgId)
            .eq("is_active", true)
            .single();
          if (twilio?.phone_number) {
            dialCallerId = twilio.phone_number;
            console.log(`Resolved callerId to Twilio number: ${dialCallerId}`);
          }
        } catch (e: any) {
          console.error("Failed to resolve Twilio number:", e.message);
        }
      }
    }

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Dial callerId="${escapeXml(dialCallerId)}">
    <Number>${escapeXml(toNumber)}</Number>
  </Dial>
</Response>`;

    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  } catch (error: any) {
    console.error("Voice connect error:", error.message);
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say>An error occurred. Please try again later.</Say>
  <Hangup/>
</Response>`;
    return new Response(twiml, { headers: { "Content-Type": "text/xml" } });
  }
});

function normalizePhone(phone: string): string {
  let cleaned = phone.replace(/[\s\-\(\)\.]/g, "");
  if (!cleaned.startsWith("+")) {
    const digits = cleaned.replace(/\D/g, "");
    if (digits.length === 10) {
      cleaned = "+1" + digits;
    } else if (digits.length === 11 && digits.startsWith("1")) {
      cleaned = "+" + digits;
    } else {
      cleaned = "+" + digits;
    }
  }
  return cleaned;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
