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
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 40px 20px; background: #faf9f6; color: #1a2238;">
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 24px; font-weight: 500; color: #1a2238; margin: 0;">New Chat Message</h1>
      </div>
      <div style="background: white; border: 1px solid #e5e2db; padding: 30px; border-radius: 2px;">
        <p style="margin-top: 0;">You have a new message from <strong>${clientName}</strong>${clientEmail ? ` (${clientEmail})` : ""}:</p>
        <div style="background: #f5f3ef; padding: 16px; border-radius: 2px; margin: 20px 0; font-style: italic; color: #4a5568;">
          "${preview}"
        </div>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${SITE_URL}/admin/messages" style="display: inline-block; background: #c9a96e; color: #1a2238; padding: 14px 32px; text-decoration: none; font-size: 13px; letter-spacing: 2px; text-transform: uppercase; font-family: sans-serif; font-weight: 600; border-radius: 2px;">
            View Messages
          </a>
        </div>
        <p style="margin-bottom: 0; color: #6b7280; font-size: 14px;">— The Itinerary Assistant</p>
      </div>
      <p style="text-align: center; font-size: 12px; color: #9ca3af; margin-top: 20px;">
        © ${new Date().getFullYear()} The Itinerary Assistant
      </p>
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
        from: "The Itinerary Assistant <noreply@itineraryassistant.lovable.app>",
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
      const { first_name, last_name, email, phone } = body;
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
        })
        .select("id")
        .single();

      if (error) throw error;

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
