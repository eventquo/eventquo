import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { buildPushHTTPRequest } from "npm:@pushforge/builder@2.0.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const { type, org_id, contact_name, contact_email, email_subject, email_sender, amount, client_name, caller_number, from_number, body: smsBody } =
      await req.json();

    if (!org_id) {
      return new Response(JSON.stringify({ error: "org_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get VAPID keys
    const { data: vapidKeys } = await supabaseAdmin
      .from("push_vapid_keys")
      .select("public_key, private_key_jwk")
      .eq("id", 1)
      .single();

    if (!vapidKeys) {
      return new Response(JSON.stringify({ error: "VAPID keys not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all admin users for this org
    const { data: adminRoles } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("org_id", org_id)
      .eq("role", "admin");

    if (!adminRoles || adminRoles.length === 0) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userIds = adminRoles.map((r) => r.user_id);

    // Get push subscriptions for these users
    const { data: subscriptions } = await supabaseAdmin
      .from("push_subscriptions")
      .select("*")
      .in("user_id", userIds);

    if (!subscriptions || subscriptions.length === 0) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build notification payload
    let title = "EventQuo";
    let body = "You have a new notification";
    let tag = "general";
    let url = "/admin";

    if (type === "new_contact") {
      const name = (contact_name || "").trim();
      title = "New Contact Added";
      body = name ? `${name} was just added to your contacts` : "A new contact was added";
      if (contact_email) body += ` (${contact_email})`;
      tag = "new-contact";
      url = "/admin/clients";
    } else if (type === "new_email") {
      title = "New Email Received";
      body = email_sender
        ? `From: ${email_sender}`
        : "You have a new email";
      if (email_subject) body += ` — ${email_subject}`;
      tag = "new-email";
      url = "/admin/inbox";
    } else if (type === "booking_completed") {
      const name = (contact_name || "").trim();
      title = "Booking Completed! 🎉";
      body = name ? `${name} completed their booking` : "A booking has been completed";
      tag = "booking-completed";
      url = "/admin/trips";
    } else if (type === "payment_received") {
      const pName = (client_name || contact_name || "").trim();
      title = "Payment Received 💰";
      body = pName ? `${pName} made a payment` : "A payment has been received";
      if (amount) body += ` — $${amount}`;
      tag = "payment-received";
      url = "/admin/payments";
    } else if (type === "incoming_call") {
      title = "Incoming Call 📞";
      body = caller_number ? `Call from ${caller_number}` : "You have an incoming call";
      tag = "incoming-call";
      url = "/admin/conversations";
    } else if (type === "incoming_sms") {
      title = "New Text Message 💬";
      body = from_number ? `From ${from_number}` : "You have a new text";
      if (smsBody) body += `: ${smsBody}`;
      tag = "incoming-sms";
      url = "/admin/conversations";
    }

    const payload = { title, body, tag, data: { url } };

    // Send to all subscriptions
    let sent = 0;
    const failed: string[] = [];

    for (const sub of subscriptions) {
      try {
        const { endpoint, headers, body: reqBody } = await buildPushHTTPRequest({
          privateJWK: vapidKeys.private_key_jwk,
          subscription: {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          message: {
            payload,
            adminContact: "mailto:support@eventquo.com",
          },
        });

        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: reqBody,
        });

        if (res.ok || res.status === 201) {
          sent++;
        } else if (res.status === 410 || res.status === 404) {
          // Subscription expired — clean up
          failed.push(sub.id);
        } else {
          console.error(`Push failed for ${sub.endpoint}: ${res.status}`);
        }
      } catch (e) {
        console.error(`Push error for ${sub.endpoint}:`, e);
      }
    }

    // Clean up expired subscriptions
    if (failed.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("id", failed);
    }

    return new Response(JSON.stringify({ sent, cleaned: failed.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("send-push-notification error:", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
