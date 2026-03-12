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
    const payload = await req.json();
    console.log("Resend webhook received:", JSON.stringify(payload));

    const eventType = payload.type;

    // Only process bounce and complaint events
    if (!["email.bounced", "email.complained", "email.delivery_delayed"].includes(eventType)) {
      return new Response(JSON.stringify({ ok: true, skipped: eventType }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = payload.data;
    const recipientEmail = data?.to?.[0] || data?.email_id;
    const bounceType = eventType === "email.bounced" ? "hard"
      : eventType === "email.complained" ? "complaint"
      : "delayed";
    const bounceReason = data?.bounce?.message || data?.reason || eventType;
    const bouncedAt = data?.created_at || new Date().toISOString();

    if (!recipientEmail) {
      console.warn("No recipient email in webhook payload");
      return new Response(JSON.stringify({ ok: true, warning: "no_recipient" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // 1. Update the most recent email record to this recipient
    const { data: emailRows } = await supabase
      .from("emails")
      .select("id, client_id")
      .eq("recipient", recipientEmail)
      .is("bounced_at", null)
      .order("created_at", { ascending: false })
      .limit(1);

    if (emailRows && emailRows.length > 0) {
      const emailRow = emailRows[0];
      await supabase.from("emails").update({
        bounce_type: bounceType,
        bounce_reason: bounceReason,
        bounced_at: bouncedAt,
      }).eq("id", emailRow.id);

      console.log(`Marked email ${emailRow.id} as bounced (${bounceType})`);

      // 2. If linked to a client, flag the contact
      if (emailRow.client_id) {
        await supabase.from("clients").update({
          email_status: bounceType === "complaint" ? "complained" : "bounced",
          email_bounced_at: bouncedAt,
        }).eq("id", emailRow.client_id);

        console.log(`Flagged client ${emailRow.client_id} as ${bounceType}`);
      }
    }

    // 3. Also try to match by email address on client records directly
    // (in case the email wasn't linked to a client_id)
    if (bounceType !== "delayed") {
      const { data: clients } = await supabase
        .from("clients")
        .select("id")
        .eq("email", recipientEmail)
        .eq("email_status", "active");

      if (clients && clients.length > 0) {
        const clientIds = clients.map((c: { id: string }) => c.id);
        for (const cid of clientIds) {
          await supabase.from("clients").update({
            email_status: bounceType === "complaint" ? "complained" : "bounced",
            email_bounced_at: bouncedAt,
          }).eq("id", cid);
        }
        console.log(`Flagged ${clientIds.length} client(s) by email match`);
      }
    }

    return new Response(JSON.stringify({ ok: true, processed: eventType }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Resend webhook error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
