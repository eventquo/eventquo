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

    const userId = claimsData.claims.sub;

    const { to, cc, bcc, subject, body, client_id, trip_id, thread_id, reply_to_message_id } = await req.json();

    if (!to || !subject || !body) {
      return new Response(JSON.stringify({ error: "Missing required fields: to, subject, body" }), {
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
    const UNIFIED_API_BASE = Deno.env.get("EMAIL_API_BASE_URL") || "https://api.unified-email-provider.com";

    // Build the message payload for the unified API
    const messagePayload: Record<string, unknown> = {
      subject,
      body,
      to: Array.isArray(to) ? to.map((e: string) => ({ email: e })) : [{ email: to }],
      tracking: {
        opens: true,
        links: true,
        thread_replies: true,
      },
    };

    if (cc) {
      messagePayload.cc = Array.isArray(cc) ? cc.map((e: string) => ({ email: e })) : [{ email: cc }];
    }
    if (bcc) {
      messagePayload.bcc = Array.isArray(bcc) ? bcc.map((e: string) => ({ email: e })) : [{ email: bcc }];
    }
    if (reply_to_message_id) {
      messagePayload.reply_to_message_id = reply_to_message_id;
    }

    // Send via unified API
    const sendRes = await fetch(`${UNIFIED_API_BASE}/v1/messages/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${emailAccount.access_token}`,
      },
      body: JSON.stringify(messagePayload),
    });

    const sendData = await sendRes.json();

    if (!sendRes.ok) {
      console.error("Send email failed:", sendData);
      return new Response(JSON.stringify({ error: "Failed to send email", details: sendData }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Store sent email in database
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const recipientStr = Array.isArray(to) ? to.join(", ") : to;

    const { data: emailRecord, error: insertError } = await supabaseAdmin
      .from("emails")
      .insert({
        user_id: userId,
        account_id: emailAccount.id,
        external_message_id: sendData.id || sendData.message_id || null,
        thread_id: thread_id || sendData.thread_id || null,
        subject,
        body,
        sender: emailAccount.email_address || "",
        recipient: recipientStr,
        cc: cc ? (Array.isArray(cc) ? cc.join(", ") : cc) : null,
        bcc: bcc ? (Array.isArray(bcc) ? bcc.join(", ") : bcc) : null,
        direction: "outbound",
        client_id: client_id || null,
        trip_id: trip_id || null,
        sent_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      console.error("DB insert error:", insertError);
    }

    return new Response(
      JSON.stringify({ success: true, message_id: sendData.id, email: emailRecord }),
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
