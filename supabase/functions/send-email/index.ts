import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function replaceTokens(text: string, client: Record<string, unknown> | null): string {
  if (!client || !text) return text;
  return text
    .replace(/\{\{first_name\}\}/gi, (client.first_name as string) || "")
    .replace(/\{\{last_name\}\}/gi, (client.last_name as string) || "")
    .replace(/\{\{email\}\}/gi, (client.email as string) || "")
    .replace(/\{\{phone\}\}/gi, (client.phone as string) || "")
    .replace(/\{\{company_name\}\}/gi, (client.company_name as string) || "")
    .replace(/\{\{today_date\}\}/gi, new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
}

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

    const userId = claimsData.claims.sub;

    const { to, cc, bcc, subject, body, preview_text, client_id, trip_id, thread_id, reply_to_message_id, attachments, batch_id } = await req.json();

    const hasRecipients = (to && (Array.isArray(to) ? to.length > 0 : true)) ||
                          (bcc && (Array.isArray(bcc) ? bcc.length > 0 : true));

    if (!hasRecipients || !subject || !body) {
      return new Response(JSON.stringify({ error: "Missing required fields: to or bcc, subject, body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get user's connected email account
    const { data: account, error: accError } = await supabase
      .from("connected_email_accounts")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .limit(1);

    if (accError || !account || account.length === 0) {
      return new Response(JSON.stringify({ error: "No connected email account found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const emailAccount = account[0];
    const grantId = emailAccount.refresh_token || emailAccount.account_id;
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");

    if (!NYLAS_API_KEY) {
      return new Response(JSON.stringify({ error: "Nylas API key not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Look up client data for token replacement
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let clientData: Record<string, unknown> | null = null;

    if (client_id) {
      const { data: cd } = await supabaseAdmin
        .from("clients")
        .select("first_name, last_name, email, phone, company_name")
        .eq("id", client_id)
        .single();
      clientData = cd;
    }

    // Replace tokens in subject and body
    const resolvedSubject = replaceTokens(subject, clientData);
    const resolvedBody = replaceTokens(body, clientData);

    // Inject preview text as hidden preheader if provided
    const resolvedPreview = replaceTokens(preview_text || "", clientData);
    let finalBody = resolvedBody;
    if (resolvedPreview) {
      const preheader = `<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${resolvedPreview}</div>`;
      finalBody = preheader + resolvedBody;
    }

    // Build Nylas v3 message payload
    const toArray = to ? (Array.isArray(to) ? to : [to]) : [];
    const messagePayload: Record<string, unknown> = {
      subject: resolvedSubject,
      body: finalBody,
      tracking_options: {
        opens: true,
        links: true,
        thread_replies: true,
      },
    };

    if (toArray.length > 0) {
      messagePayload.to = toArray.map((e: string) => ({ email: e.trim() }));
    }

    if (cc) {
      const ccArray = Array.isArray(cc) ? cc : [cc];
      messagePayload.cc = ccArray.map((e: string) => ({ email: e.trim() }));
    }
    if (bcc) {
      const bccArray = Array.isArray(bcc) ? bcc : [bcc];
      messagePayload.bcc = bccArray.map((e: string) => ({ email: e.trim() }));
    }
    if (reply_to_message_id) {
      messagePayload.reply_to_message_id = reply_to_message_id;
    }

    // Handle attachments: if provided, use multipart/form-data for Nylas
    const hasAttachments = attachments && Array.isArray(attachments) && attachments.length > 0;
    let sendRes: Response;

    if (hasAttachments) {
      // Nylas v3 requires multipart/form-data for attachments
      const formData = new FormData();
      formData.append("message", JSON.stringify(messagePayload));

      // Fetch each attachment and add to form
      for (const att of attachments) {
        try {
          const fileRes = await fetch(att.url);
          if (!fileRes.ok) {
            console.error(`Failed to fetch attachment: ${att.url}`);
            continue;
          }
          const blob = await fileRes.blob();
          const file = new File([blob], att.filename || "attachment", {
            type: att.content_type || blob.type || "application/octet-stream",
          });
          formData.append("file", file);
        } catch (fetchErr) {
          console.error(`Error fetching attachment ${att.filename}:`, fetchErr);
        }
      }

      sendRes = await fetch(`https://api.us.nylas.com/v3/grants/${grantId}/messages/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${NYLAS_API_KEY}`,
          Accept: "application/json",
        },
        body: formData,
      });
    } else {
      // No attachments: use JSON
      sendRes = await fetch(`https://api.us.nylas.com/v3/grants/${grantId}/messages/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${NYLAS_API_KEY}`,
          Accept: "application/json",
        },
        body: JSON.stringify(messagePayload),
      });
    }

    const sendData = await sendRes.json();

    if (!sendRes.ok) {
      console.error("Nylas send email failed:", sendData);
      return new Response(JSON.stringify({ error: "Failed to send email", details: sendData }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Store sent email in database
    const recipientStr = toArray.join(", ");

    const { data: emailRecord, error: insertError } = await supabaseAdmin
      .from("emails")
      .insert({
        user_id: userId,
        account_id: emailAccount.id,
        external_message_id: sendData.data?.id || sendData.id || null,
        thread_id: thread_id || sendData.data?.thread_id || null,
        subject: resolvedSubject,
        body: resolvedBody,
        sender: emailAccount.email_address || "",
        recipient: recipientStr,
        cc: cc ? (Array.isArray(cc) ? cc.join(", ") : cc) : null,
        bcc: bcc ? (Array.isArray(bcc) ? bcc.join(", ") : bcc) : null,
        direction: "outbound",
        client_id: client_id || null,
        trip_id: trip_id || null,
        batch_id: batch_id || null,
        sent_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      console.error("DB insert error:", insertError);
    }

    return new Response(
      JSON.stringify({ success: true, message_id: sendData.data?.id || sendData.id, email: emailRecord }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("send-email error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
