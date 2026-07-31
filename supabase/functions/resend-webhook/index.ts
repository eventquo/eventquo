import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { Webhook } from "npm:svix@1.24.0";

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
    // Verify the Svix signature Resend sends on every webhook request.
    const webhookSecret = Deno.env.get("RESEND_WEBHOOK_SECRET");
    const rawBody = await req.text();

    if (webhookSecret) {
      try {
        const wh = new Webhook(webhookSecret);
        wh.verify(rawBody, {
          "svix-id": req.headers.get("svix-id") ?? "",
          "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
          "svix-signature": req.headers.get("svix-signature") ?? "",
        });
      } catch (_e) {
        console.error("Resend webhook signature verification failed");
        return new Response(JSON.stringify({ error: "Invalid signature" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      console.error("RESEND_WEBHOOK_SECRET not configured — rejecting unsigned webhook");
      return new Response(JSON.stringify({ error: "Webhook not configured" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = JSON.parse(rawBody);
    console.log("Resend webhook received:", payload?.type);

    const eventType = payload.type;

    const supportedEvents = [
      "email.bounced",
      "email.complained",
      "email.delivery_delayed",
      "email.opened",
      "email.clicked",
      "email.delivered",
    ];

    if (!supportedEvents.includes(eventType)) {
      return new Response(JSON.stringify({ ok: true, skipped: eventType }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = payload.data;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // ── Click tracking ──
    if (eventType === "email.clicked") {
      const clickedUrl = data?.click?.url || data?.url || null;
      const resendEmailId = data?.email_id || null;
      const recipientEmail = data?.to?.[0] || null;

      if (resendEmailId || recipientEmail) {
        // Try to find the email record by external_message_id or recipient
        let emailRow: any = null;

        if (resendEmailId) {
          const { data: rows } = await supabase
            .from("emails")
            .select("id, clicks_count")
            .eq("external_message_id", resendEmailId)
            .limit(1);
          if (rows && rows.length > 0) emailRow = rows[0];
        }

        if (!emailRow && recipientEmail) {
          const { data: rows } = await supabase
            .from("emails")
            .select("id, clicks_count")
            .eq("recipient", recipientEmail)
            .eq("direction", "outbound")
            .order("created_at", { ascending: false })
            .limit(1);
          if (rows && rows.length > 0) emailRow = rows[0];
        }

        if (emailRow) {
          await supabase
            .from("emails")
            .update({
              clicks_count: (emailRow.clicks_count || 0) + 1,
              last_clicked_at: new Date().toISOString(),
            })
            .eq("id", emailRow.id);

          if (clickedUrl) {
            await supabase
              .from("email_click_events")
              .insert({
                email_id: emailRow.id,
                clicked_url: clickedUrl,
                clicked_at: new Date().toISOString(),
              });

            // Apply per-link tag rules (data-tag-id mapping)
            try {
              const { data: linkTagRows } = await supabase
                .from("email_link_tags")
                .select("tag_id, url")
                .eq("email_id", emailRow.id);

              if (linkTagRows && linkTagRows.length > 0) {
                // Match exact URL first; fall back to startsWith match
                const matched = linkTagRows.find((r: any) => r.url === clickedUrl)
                  || linkTagRows.find((r: any) => clickedUrl.startsWith(r.url));

                if (matched) {
                  const { data: emailFull } = await supabase
                    .from("emails")
                    .select("client_id, recipient")
                    .eq("id", emailRow.id)
                    .maybeSingle();

                  let clientId: string | null = emailFull?.client_id || null;
                  if (!clientId && emailFull?.recipient) {
                    const { data: c } = await supabase
                      .from("clients")
                      .select("id")
                      .eq("email", emailFull.recipient)
                      .limit(1)
                      .maybeSingle();
                    clientId = c?.id || null;
                  }

                  if (clientId) {
                    await supabase
                      .from("contact_tags")
                      .upsert(
                        { client_id: clientId, tag_id: matched.tag_id },
                        { onConflict: "client_id,tag_id", ignoreDuplicates: true },
                      );
                    console.log(`Applied tag ${matched.tag_id} to client ${clientId} via link click`);
                  }
                }
              }
            } catch (tagErr) {
              console.error("Link-tag application failed:", tagErr);
            }
          }

          console.log(`Tracked click for email ${emailRow.id}, url: ${clickedUrl}`);
        }
      }

      return new Response(JSON.stringify({ ok: true, processed: eventType }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Open tracking ──
    if (eventType === "email.opened") {
      const resendEmailId = data?.email_id || null;
      const recipientEmail = data?.to?.[0] || null;

      let emailRow: any = null;
      if (resendEmailId) {
        const { data: rows } = await supabase
          .from("emails")
          .select("id, opens_count")
          .eq("external_message_id", resendEmailId)
          .limit(1);
        if (rows && rows.length > 0) emailRow = rows[0];
      }
      if (!emailRow && recipientEmail) {
        const { data: rows } = await supabase
          .from("emails")
          .select("id, opens_count")
          .eq("recipient", recipientEmail)
          .eq("direction", "outbound")
          .order("created_at", { ascending: false })
          .limit(1);
        if (rows && rows.length > 0) emailRow = rows[0];
      }

      if (emailRow) {
        await supabase
          .from("emails")
          .update({
            opens_count: (emailRow.opens_count || 0) + 1,
            last_opened_at: new Date().toISOString(),
          })
          .eq("id", emailRow.id);
        console.log(`Tracked open for email ${emailRow.id}`);
      }

      return new Response(JSON.stringify({ ok: true, processed: eventType }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Delivered tracking ──
    if (eventType === "email.delivered") {
      const resendEmailId = data?.email_id || null;
      const recipientEmail = data?.to?.[0] || null;

      let emailRow: any = null;
      if (resendEmailId) {
        const { data: rows } = await supabase
          .from("emails")
          .select("id")
          .eq("external_message_id", resendEmailId)
          .limit(1);
        if (rows && rows.length > 0) emailRow = rows[0];
      }
      if (!emailRow && recipientEmail) {
        const { data: rows } = await supabase
          .from("emails")
          .select("id")
          .eq("recipient", recipientEmail)
          .eq("direction", "outbound")
          .order("created_at", { ascending: false })
          .limit(1);
        if (rows && rows.length > 0) emailRow = rows[0];
      }

      if (emailRow) {
        await supabase
          .from("emails")
          .update({ send_status: "delivered" })
          .eq("id", emailRow.id);
        console.log(`Marked email ${emailRow.id} as delivered`);
      }

      return new Response(JSON.stringify({ ok: true, processed: eventType }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Bounce / Complaint / Delay handling (existing logic) ──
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
