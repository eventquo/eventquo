import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";
const LOGO_URL = "https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/eventquo-logo-dark.png";

function generateSessionToken(): string {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function notifyAdmins(
  supabase: any,
  clientName: string,
  clientEmail: string,
  messagePreview: string,
  orgId: string | null
) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    console.log("[CHAT NOTIFY] No RESEND_API_KEY, skipping admin notification");
    return;
  }

  if (!orgId) {
    console.log("[CHAT NOTIFY] No org_id on client, skipping notification");
    return;
  }

  // Only notify admins belonging to this org
  const { data: adminRoles } = await supabase
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin")
    .eq("org_id", orgId);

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

  const emailHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Chat Message</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;border:1px solid #e2dad4;border-radius:6px;">
        <tr><td style="padding:32px 28px 0;text-align:center;">
          <img src="${LOGO_URL}" alt="EventQuo" width="160" height="auto" style="margin:0 0 24px;" />
        </td></tr>
        <tr><td style="padding:0 28px;">
          <h1 style="font-size:22px;font-weight:600;color:#131919;margin:0 0 20px;text-align:center;">New Chat Message</h1>
          <p style="font-size:14px;color:#4a4a4a;line-height:1.6;margin:0 0 16px;">
            New message from <strong>${clientName}</strong>${clientEmail ? ` &lt;${clientEmail}&gt;` : ""}:
          </p>
          <div style="background-color:#f5f3ef;border-left:3px solid #e2dad4;padding:14px 18px;margin:0 0 24px;border-radius:0 4px 4px 0;">
            <p style="margin:0;font-style:italic;color:#4a4a4a;font-size:14px;line-height:1.6;">"${preview}"</p>
          </div>
          <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:0 0 28px;">
            <a href="${SITE_URL}/admin/messages" style="display:inline-block;background-color:#131919;color:#e2dad4;padding:12px 24px;text-decoration:none;font-family:'Poppins',Arial,sans-serif;font-size:14px;font-weight:500;border-radius:6px;">View Messages</a>
          </td></tr></table>
          <p style="font-size:12px;color:#999999;margin:0 0 24px;text-align:center;">
            If you didn't expect this message, you can safely ignore this email.
          </p>
        </td></tr>
        <tr><td style="padding:16px 28px;text-align:center;border-top:1px solid #e2dad4;">
          <p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:11px;color:#999999;">© EventQuo · Plan. Share. Flow.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "EventQuo <notifications@eventquo.com>",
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

    // Action: start_session — create a lead client and return client_id + session_token
    if (action === "start_session") {
      const { first_name, last_name, email, phone, org_id, custom_data } = body;
      // Anonymous quick-start: used when a team member is available, so the
      // visitor can start chatting immediately without filling out a form.
      if (body.anonymous) {
        const anonToken = generateSessionToken();
        const { data: anonClient, error: anonError } = await supabase
          .from("clients")
          .insert({
            first_name: "Website",
            last_name: "Visitor",
            email: null,
            client_type: "lead",
            org_id: org_id || null,
            // Placeholder only: hidden from the CRM contact list until the
            // visitor actually shares their details.
            is_chat_guest: true,
          })
          .select("id")
          .single();
        if (anonError) throw anonError;


        const { error: anonTokenError } = await supabase.from("chat_messages").insert({
          client_id: anonClient.id,
          content: `__session_token__:${anonToken}`,
          sender_role: "system",
        });
        if (anonTokenError) throw anonTokenError;

        return new Response(
          JSON.stringify({ client_id: anonClient.id, session_token: anonToken, anonymous: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!first_name || !last_name || !email) {
        return new Response(
          JSON.stringify({ error: "Name and email are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }


      const sessionToken = generateSessionToken();

      // Use the provided org_id — do NOT fall back to first org
      let resolvedOrgId = org_id || null;
      if (!resolvedOrgId) {
        console.log("[GUEST-CHAT] No org_id provided for start_session, client will have no org scope");
      }

      // Only match existing clients within the requesting org — a cross-org match
      // would hand out a session token for someone else's client record.
      let existing: any = null;
      if (resolvedOrgId) {
        const { data: found } = await supabase
          .from("clients")
          .select("id, org_id")
          .eq("email", email)
          .eq("org_id", resolvedOrgId)
          .maybeSingle();
        existing = found;
      }

      if (existing) {
        // Update org_id if it's null and we have one now
        if (!existing.org_id && resolvedOrgId) {
          await supabase.from("clients").update({ org_id: resolvedOrgId }).eq("id", existing.id);
        }

        const { error: tokenError } = await supabase.from("chat_messages").insert({
          client_id: existing.id,
          content: `__session_token__:${sessionToken}`,
          sender_role: "system",
        });
        if (tokenError) {
          console.error("[GUEST-CHAT] Failed to store session token for existing client:", tokenError);
          throw tokenError;
        }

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
          JSON.stringify({ client_id: existing.id, session_token: sessionToken }),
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
          org_id: resolvedOrgId,
        })
        .select("id")
        .single();

      if (error) throw error;

      // Store session token
      const { error: tokenError } = await supabase.from("chat_messages").insert({
        client_id: client.id,
        content: `__session_token__:${sessionToken}`,
        sender_role: "system",
      });
      if (tokenError) {
        console.error("[GUEST-CHAT] Failed to store session token:", tokenError);
        throw tokenError;
      }

      const infoLines = custom_data ? Object.entries(custom_data).map(([k, v]) => `${k}: ${v}`).join("\n") : "";
      const introMsg = `📋 New Contact:\nName: ${first_name} ${last_name}\nEmail: ${email}${phone ? `\nPhone: ${phone}` : ""}${infoLines ? `\n${infoLines}` : ""}`;
      await supabase.from("chat_messages").insert({
        client_id: client.id,
        content: introMsg,
        sender_role: "client",
      });

      return new Response(
        JSON.stringify({ client_id: client.id, session_token: sessionToken }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Helper: validate guest session token
    async function validateGuestSession(client_id: string, session_token: string): Promise<boolean> {
      if (!client_id || !session_token) return false;
      const { data } = await supabase
        .from("chat_messages")
        .select("id")
        .eq("client_id", client_id)
        .eq("sender_role", "system")
        .eq("content", `__session_token__:${session_token}`)
        .limit(1);
      return !!(data && data.length > 0);
    }

    // Action: send_message — guest sends a message
    if (action === "send_message") {
      const { client_id, content, session_token } = body;
      if (!client_id || !content?.trim()) {
        return new Response(
          JSON.stringify({ error: "client_id and content are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Validate session token for guest users
      if (!session_token || !(await validateGuestSession(client_id, session_token))) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error } = await supabase.from("chat_messages").insert({
        client_id,
        content: content.trim(),
        sender_role: "client",
      });

      if (error) throw error;

      const { data: clientData } = await supabase
        .from("clients")
        .select("first_name, last_name, email, org_id")
        .eq("id", client_id)
        .maybeSingle();

      if (clientData) {
        notifyAdmins(
          supabase,
          `${clientData.first_name} ${clientData.last_name}`,
          clientData.email || "",
          content.trim(),
          clientData.org_id
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: get_messages — guest fetches messages
    if (action === "get_messages") {
      const { client_id, session_token } = body;
      if (!client_id) {
        return new Response(
          JSON.stringify({ error: "client_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Validate session token for guest users
      if (!session_token || !(await validateGuestSession(client_id, session_token))) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at")
        .eq("client_id", client_id)
        .neq("sender_role", "system")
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

      // Validate the JWT — not just the presence of the Authorization header.
      const authHeader = req.headers.get("Authorization");
      const token = authHeader?.replace("Bearer ", "").trim();
      if (!token) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const anonClient = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!
      );
      const { data: userData, error: userError } = await anonClient.auth.getUser(token);
      if (userError || !userData?.user) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: clientData } = await supabase
        .from("clients")
        .select("first_name, last_name, email, org_id, user_id")
        .eq("id", client_id)
        .maybeSingle();

      if (!clientData) {
        return new Response(
          JSON.stringify({ error: "Not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Caller must be the client themselves OR an admin in the client's org.
      const callerId = userData.user.id;
      let allowed = clientData.user_id === callerId;
      if (!allowed && clientData.org_id) {
        const { data: roleRow } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", callerId)
          .eq("org_id", clientData.org_id)
          .in("role", ["admin", "super_admin"])
          .maybeSingle();
        allowed = !!roleRow;
      }

      if (!allowed) {
        return new Response(
          JSON.stringify({ error: "Forbidden" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await notifyAdmins(
        supabase,
        `${clientData.first_name} ${clientData.last_name}`,
        clientData.email || "",
        content,
        clientData.org_id
      );

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: notify_guest — admin replied, email the guest
    if (action === "notify_guest") {
      const { client_id, content } = body;
      if (!client_id || !content) {
        return new Response(
          JSON.stringify({ error: "client_id and content required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Validate the JWT — admin must be authenticated to email a guest
      const authHeader = req.headers.get("Authorization");
      const token = authHeader?.replace("Bearer ", "").trim();
      if (!token) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const anonClient2 = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!
      );
      const { data: notifyUser, error: notifyUserErr } = await anonClient2.auth.getUser(token);
      if (notifyUserErr || !notifyUser?.user) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const resendKey = Deno.env.get("RESEND_API_KEY");
      if (!resendKey) {
        return new Response(JSON.stringify({ success: true, skipped: "no_resend_key" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { data: clientData } = await supabase
        .from("clients")
        .select("first_name, email, org_id")
        .eq("id", client_id)
        .maybeSingle();

      // Caller must be an admin/staff of the client's org (or super_admin)
      {
        const { data: notifyRoles } = await supabase
          .from("user_roles")
          .select("org_id, role")
          .eq("user_id", notifyUser.user.id);
        const canNotify = (notifyRoles || []).some(
          (r: any) => r.role === "super_admin" ||
            (clientData?.org_id && r.org_id === clientData.org_id && ["admin", "staff"].includes(r.role))
        );
        if (!canNotify) {
          return new Response(JSON.stringify({ error: "Forbidden" }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (!clientData?.email) {
        return new Response(JSON.stringify({ success: true, skipped: "no_email" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Get org name for branding
      let orgName = "EventQuo";
      if (clientData.org_id) {
        const { data: org } = await supabase
          .from("organizations")
          .select("name")
          .eq("id", clientData.org_id)
          .maybeSingle();
        if (org?.name) orgName = org.name;
      }

      const preview = content.length > 100 ? content.substring(0, 100) + "…" : content;
      const guestName = clientData.first_name || "there";

      const guestEmailHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Message</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:'Poppins',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;border:1px solid #e2dad4;border-radius:6px;">
        <tr><td style="padding:32px 28px 0;text-align:center;">
          <img src="${LOGO_URL}" alt="EventQuo" width="160" height="auto" style="margin:0 0 24px;" />
        </td></tr>
        <tr><td style="padding:0 28px;">
          <h1 style="font-size:22px;font-weight:600;color:#131919;margin:0 0 20px;text-align:center;">You have a new message</h1>
          <p style="font-size:14px;color:#4a4a4a;line-height:1.6;margin:0 0 16px;">
            Hi ${guestName}, ${orgName} has replied to your conversation:
          </p>
          <div style="background-color:#f5f3ef;border-left:3px solid #e2dad4;padding:14px 18px;margin:0 0 24px;border-radius:0 4px 4px 0;">
            <p style="margin:0;font-style:italic;color:#4a4a4a;font-size:14px;line-height:1.6;">"${preview}"</p>
          </div>
          <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:0 0 28px;">
            <a href="${SITE_URL}" style="display:inline-block;background-color:#131919;color:#e2dad4;padding:12px 24px;text-decoration:none;font-family:'Poppins',Arial,sans-serif;font-size:14px;font-weight:500;border-radius:6px;">View Conversation</a>
          </td></tr></table>
        </td></tr>
        <tr><td style="padding:16px 28px;text-align:center;border-top:1px solid #e2dad4;">
          <p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:11px;color:#999999;">© EventQuo · Plan. Share. Flow.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "EventQuo <notifications@eventquo.com>",
            to: [clientData.email],
            subject: `New message from ${orgName}`,
            html: guestEmailHtml,
          }),
        });
      } catch (err) {
        console.error("[CHAT NOTIFY GUEST] Failed:", err);
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: get_widget_config — live look & feel for the embedded widget
    if (action === "get_widget_config") {
      const { org_id } = body;
      if (!org_id || typeof org_id !== "string") {
        return new Response(
          JSON.stringify({ config: null }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: cfg } = await supabase
        .from("widget_configs")
        .select("primary_color, icon_type, position, welcome_message, custom_fields")
        .eq("org_id", org_id)
        .maybeSingle();

      return new Response(
        JSON.stringify({ config: cfg || null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: get_availability — who from the org currently has the app open
    if (action === "get_availability") {
      const { org_id } = body;
      if (!org_id || typeof org_id !== "string") {
        return new Response(
          JSON.stringify({ available: false, people: [] }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const cutoff = new Date(Date.now() - 90_000).toISOString();
      const { data: rows } = await supabase
        .from("chat_presence")
        .select("user_id, last_seen_at")
        .eq("org_id", org_id)
        .eq("manual_status", "available")
        .gt("last_seen_at", cutoff)
        .order("last_seen_at", { ascending: false })
        .limit(10);

      const people: { name: string; avatar_url: string | null }[] = [];
      if (rows?.length) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, first_name, full_name, avatar_url")
          .in("id", rows.map((r: any) => r.user_id));
        for (const r of rows) {
          const p = profiles?.find((x: any) => x.id === r.user_id);
          if (!p) continue;
          const name = (p.first_name || p.full_name || "").split(" ")[0];
          if (!name) continue;
          people.push({ name, avatar_url: p.avatar_url || null });
        }
      }

      // Opportunistic cleanup of long-stale rows
      await supabase
        .from("chat_presence")
        .delete()
        .lt("last_seen_at", new Date(Date.now() - 86_400_000).toISOString());

      return new Response(
        JSON.stringify({ available: people.length > 0, people }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }


    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[guest-chat] internal error:", err);
    return new Response(
      JSON.stringify({ error: "An internal error occurred. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
