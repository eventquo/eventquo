import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) {
      return new Response(JSON.stringify({ error: "Nylas API key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const webhookUrl = `${supabaseUrl}/functions/v1/email-webhook`;

    const body = await req.json().catch(() => ({}));
    const action = body.action || "status";

    if (action === "status") {
      // List existing webhooks
      const res = await fetch("https://api.us.nylas.com/v3/webhooks", {
        headers: {
          Authorization: `Bearer ${NYLAS_API_KEY}`,
          Accept: "application/json",
        },
      });
      const data = await res.json();
      const webhooks = data.data || [];
      const existing = webhooks.find((w: any) =>
        w.webhook_url === webhookUrl || w.notification_url === webhookUrl
      );

      return new Response(JSON.stringify({
        webhook_configured: !!existing,
        webhook_url: webhookUrl,
        existing_webhook: existing || null,
        all_webhooks: webhooks.map((w: any) => ({
          id: w.id,
          url: w.webhook_url || w.notification_url,
          status: w.status,
          triggers: w.triggers || w.trigger_types,
        })),
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "register") {
      // Register webhook with Nylas
      const webhookPayload = {
        trigger_types: [
          "message.created",
          "message.opened",
          "message.link_clicked",
          "message.bounce_detected",
        ],
        webhook_url: webhookUrl,
        description: "EventQuo email tracking webhook",
        notification_email_addresses: [],
      };

      const res = await fetch("https://api.us.nylas.com/v3/webhooks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${NYLAS_API_KEY}`,
          Accept: "application/json",
        },
        body: JSON.stringify(webhookPayload),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error("Webhook registration failed:", data);
        return new Response(JSON.stringify({ error: "Failed to register webhook", details: data }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({
        success: true,
        webhook: data.data || data,
        message: "Webhook registered successfully. Open/click tracking is now active.",
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action. Use 'status' or 'register'." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("setup-email-webhook error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
