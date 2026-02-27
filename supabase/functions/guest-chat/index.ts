import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = "https://itineraryassistant.lovable.app";

async function notifyAdmins(
  supabase: any,
  clientName: string,
  clientEmail: string,
  messagePreview: string
) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    console.log("[CHAT NOTIFY] No RESEND_API_KEY, skipping admin notification");
    return;
  }

  // Get admin user emails
  const { data: adminRoles } = await supabase
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");

  if (!adminRoles?.length) return;

  const adminEmails: string[] = [];
  for (const role of adminRoles) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("email")
      .eq("id", role.user_id)
      .maybeSingle();
    if (profile?.email) adminEmails.push(profile.email);
  }

  if (!adminEmails.length) return;

  const preview = messagePreview.length > 100
    ? messagePreview.substring(0, 100) + "…"
    : messagePreview;

  const emailHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Chat Message</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f5f3ef; font-family: Georgia, 'Times New Roman', serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f3ef; padding: 40px 20px;">
        <tr><td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">

            <!-- Header -->
            <tr>
              <td style="background-color: #1a2238; padding: 32px 40px; text-align: center; border-radius: 2px 2px 0 0;">
                <p style="margin: 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e;">The Itinerary Assistant</p>
                <div style="margin: 12px auto 0; width: 40px; height: 1px; background-color: #c9a96e; opacity: 0.5;"></div>
                <p style="margin: 12px 0 0; font-family: Georgia, serif; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #8a9ab5; font-weight: normal;">New Chat Message</p>
              </td>
            </tr>

            <!-- Body -->
            <tr>
              <td style="background-color: #ffffff; padding: 40px; border-left: 1px solid #e5e2db; border-right: 1px solid #e5e2db;">
                <p style="margin: 0 0 20px; font-size: 16px; color: #1a2238; line-height: 1.6;">
                  New message from <strong>${clientName}</strong>${clientEmail ? ` &lt;${clientEmail}&gt;` : ""}:
                </p>

                <div style="background-color: #f5f3ef; border-left: 3px solid #c9a96e; padding: 16px 20px; margin: 0 0 32px; border-radius: 0 2px 2px 0;">
                  <p style="margin: 0; font-style: italic; color: #4a5568; font-size: 14px; line-height: 1.7;">"${preview}"</p>
                </div>

                <!-- CTA Button -->
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center">
                      <a href="${SITE_URL}/admin/messages" style="display: inline-block; background-color: #c9a96e; color: #1a2238; padding: 14px 36px; text-decoration: none; font-family: sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 3px; text-transform: uppercase; border-radius: 2px;">
                        View Messages
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color: #1a2238; padding: 24px 40px; text-align: center; border-radius: 0 0 2px 2px;">
                <p style="margin: 0; font-family: sans-serif; font-size: 11px; color: #8a9ab5; letter-spacing: 1px;">
                  Thoughtfully planned. Locally curated. Stress-free.
                </p>
                <p style="margin: 8px 0 0; font-family: sans-serif; font-size: 10px; color: #4a5568;">
                  © ${new Date().getFullYear()} The Itinerary Assistant &nbsp;·&nbsp; Okanagan, BC
                </p>
              </td>
            </tr>

          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "The Itinerary Assistant <onboarding@resend.dev>",
        to: adminEmails,
        subject: `New chat message from ${clientName}`,
        html: emailHtml,
      }),
    });
  } catch (err) {
    console.error("[CHAT NOTIFY] Failed to send email:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  try {
    const { action, ...body } = await req.json();

    // Action: start_session — create a lead client and return client_id
    if (action === "start_session") {
      const { first_name, last_name, email, phone, org_id, custom_data } = body;
      if (!first_name || !last_name || !email) {
        return new Response(
          JSON.stringify({ error: "Name and email are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (existing) {
        // If custom data provided, send it as the first message
        if (custom_data && Object.keys(custom_data).length > 0) {
          const infoLines = Object.entries(custom_data).map(([k, v]) => `${k}: ${v}`).join("\n");
          const introMsg = `📋 Contact Info:\nName: ${first_name} ${last_name}\nEmail: ${email}${phone ? `\nPhone: ${phone}` : ""}\n${infoLines}`;
          await supabase.from("chat_messages").insert({
            client_id: existing.id,
            content: introMsg,
            sender_role: "client",
          });
        }
        return new Response(
          JSON.stringify({ client_id: existing.id }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: client, error } = await supabase
        .from("clients")
        .insert({
          first_name,
          last_name,
          email,
          phone: phone || null,
          client_type: "lead",
          org_id: org_id || null,
        })
        .select("id")
        .single();

      if (error) throw error;

      // Send intro message with all collected info
      const infoLines = custom_data ? Object.entries(custom_data).map(([k, v]) => `${k}: ${v}`).join("\n") : "";
      const introMsg = `📋 New Contact:\nName: ${first_name} ${last_name}\nEmail: ${email}${phone ? `\nPhone: ${phone}` : ""}${infoLines ? `\n${infoLines}` : ""}`;
      await supabase.from("chat_messages").insert({
        client_id: client.id,
        content: introMsg,
        sender_role: "client",
      });

      return new Response(
        JSON.stringify({ client_id: client.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: send_message — guest sends a message
    if (action === "send_message") {
      const { client_id, content } = body;
      if (!client_id || !content?.trim()) {
        return new Response(
          JSON.stringify({ error: "client_id and content are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error } = await supabase.from("chat_messages").insert({
        client_id,
        content: content.trim(),
        sender_role: "client",
      });

      if (error) throw error;

      // Notify admins in the background
      const { data: clientData } = await supabase
        .from("clients")
        .select("first_name, last_name, email")
        .eq("id", client_id)
        .maybeSingle();

      if (clientData) {
        // Fire and forget - don't block the response
        notifyAdmins(
          supabase,
          `${clientData.first_name} ${clientData.last_name}`,
          clientData.email || "",
          content.trim()
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: get_messages — guest fetches messages
    if (action === "get_messages") {
      const { client_id } = body;
      if (!client_id) {
        return new Response(
          JSON.stringify({ error: "client_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at")
        .eq("client_id", client_id)
        .order("created_at", { ascending: true });

      if (error) throw error;

      return new Response(
        JSON.stringify({ messages: data }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: notify_admin — authenticated client triggers admin notification
    if (action === "notify_admin") {
      const { client_id, content } = body;
      if (!client_id || !content) {
        return new Response(
          JSON.stringify({ error: "client_id and content required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: clientData } = await supabase
        .from("clients")
        .select("first_name, last_name, email")
        .eq("id", client_id)
        .maybeSingle();

      if (clientData) {
        await notifyAdmins(
          supabase,
          `${clientData.first_name} ${clientData.last_name}`,
          clientData.email || "",
          content
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
