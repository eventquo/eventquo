import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// Public webhook called by Twilio when an inbound SMS/MMS is received.
// Twilio sends form-encoded POST with message details.

serve(async (req) => {
  if (req.method === "GET") {
    return new Response("Twilio SMS Webhook OK", { status: 200 });
  }

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const formData = await req.formData();
    const toNumber = formData.get("To")?.toString() || "";
    const fromNumber = formData.get("From")?.toString() || "";
    const body = formData.get("Body")?.toString() || "";
    const messageSid = formData.get("MessageSid")?.toString() || "";
    const numMedia = parseInt(formData.get("NumMedia")?.toString() || "0", 10);

    // Extract media URLs from inbound MMS
    const mediaUrls: string[] = [];
    for (let i = 0; i < numMedia; i++) {
      const url = formData.get(`MediaUrl${i}`)?.toString();
      if (url) mediaUrls.push(url);
    }

    console.log(`Inbound SMS from ${fromNumber} to ${toNumber}, SID: ${messageSid}, media: ${numMedia}`);

    // Find the org by their Twilio phone number
    const { data: twilioConns } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("org_id, phone_number")
      .eq("phone_number", toNumber)
      .eq("is_active", true)
      .limit(1);
    const twilioConn = twilioConns?.[0] || null;

    if (!twilioConn) {
      console.warn(`No org found for Twilio number: ${toNumber}`);
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`,
        { headers: { "Content-Type": "text/xml" } }
      );
    }

    // Try to match sender to a client by phone number
    let clientId: string | null = null;
    let clientName = "";
    const normalizedFrom = fromNumber.replace(/\D/g, "").slice(-10);
    if (normalizedFrom.length >= 10) {
      const { data: clients } = await supabaseAdmin
        .from("clients")
        .select("id, phone, first_name, last_name")
        .eq("org_id", twilioConn.org_id)
        .not("phone", "is", null);

      if (clients) {
        const match = clients.find((c) => {
          const cPhone = (c.phone || "").replace(/\D/g, "").slice(-10);
          return cPhone === normalizedFrom;
        });
        if (match) {
          clientId = match.id;
          clientName = `${match.first_name || ""} ${match.last_name || ""}`.trim();
        }
      }
    }

    // Log the inbound SMS/MMS
    await supabaseAdmin.from("sms_log").insert({
      org_id: twilioConn.org_id,
      to_number: toNumber,
      from_number: fromNumber,
      body,
      status: "received",
      twilio_sid: messageSid,
      client_id: clientId,
      direction: "inbound",
      is_read: false,
      media_urls: mediaUrls.length > 0 ? mediaUrls : null,
    });

    // Send push notification for the inbound SMS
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
          type: "incoming_sms",
          org_id: twilioConn.org_id,
          from_number: clientName || fromNumber,
          body: (mediaUrls.length > 0 ? `📷 ${mediaUrls.length} image(s)` : "") + (body ? (mediaUrls.length > 0 ? " — " : "") + body.substring(0, 100) : ""),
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
          action_key: "new_sms",
          org_id: twilioConn.org_id,
          title: `New ${mediaUrls.length > 0 ? "picture message" : "message"} from ${clientName || fromNumber}`,
          body: (mediaUrls.length > 0 ? `📷 ${mediaUrls.length} image(s) ` : "") + (body.substring(0, 200) || "New message received."),
          url: "/admin/conversations",
        }),
      });
    } catch (e) {
      console.error("Failed to send alert email:", e);
    }

    // Return empty TwiML (no auto-reply)
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`,
      { headers: { "Content-Type": "text/xml" } }
    );
  } catch (error: any) {
    console.error("Error handling SMS webhook:", error);
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`,
      { headers: { "Content-Type": "text/xml" } }
    );
  }
});
