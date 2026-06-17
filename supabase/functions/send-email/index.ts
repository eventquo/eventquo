import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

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
    .replace(/\{\{notes\}\}/gi, (client.notes as string) || "")
    .replace(/\{\{today_date\}\}/gi, new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
}

/**
 * Extract { url, tagId } pairs from <a href="..." data-tag-id="..."> tags in HTML body.
 * Strips the data-tag-id attribute from the returned cleaned HTML so it doesn't ship in the email.
 */
function extractLinkTags(html: string): { mappings: Array<{ url: string; tagId: string }>; cleanedHtml: string } {
  const mappings: Array<{ url: string; tagId: string }> = [];
  if (!html) return { mappings, cleanedHtml: html };
  const anchorRe = /<a\b[^>]*>/gi;
  const cleaned = html.replace(anchorRe, (match) => {
    const hrefM = match.match(/\bhref=["']([^"']+)["']/i);
    const tagM = match.match(/\bdata-tag-id=["']([^"']+)["']/i);
    if (hrefM && tagM) {
      mappings.push({ url: hrefM[1], tagId: tagM[1] });
    }
    return match.replace(/\s*data-tag-id=["'][^"']*["']/i, "");
  });
  return { mappings, cleanedHtml: cleaned };
}

function buildComplianceFooter(org: Record<string, unknown> | null, recipientEmail: string, unsubToken: string): string {
  if (!org) return "";

  const companyName = (org.name as string) || "";
  const mailingAddress = (org.mailing_address as string) || "";
  const contactEmail = (org.contact_email as string) || "";

  // Build unsubscribe URL — points to the frontend landing page
  const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";
  const unsubUrl = `${appUrl}/unsubscribe?token=${unsubToken}`;

  const parts: string[] = [];
  if (companyName) parts.push(companyName);
  if (mailingAddress) parts.push(mailingAddress);
  if (contactEmail) parts.push(contactEmail);

  const infoLine = parts.join(" · ");

  return `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e5e5;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td style="text-align:center;padding:16px 24px;">
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0 0 6px 0;line-height:1.5;">
        ${infoLine}
      </p>
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0;line-height:1.5;">
        You received this email because you are a contact of ${companyName || "this organization"}.
        <a href="${unsubUrl}" style="color:#999999;text-decoration:underline;" target="_blank">Unsubscribe</a>
      </p>
    </td></tr>
  </table>
</div>`;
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

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = user.id;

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

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Look up client data for token replacement
    let clientData: Record<string, unknown> | null = null;

    if (client_id) {
      const { data: cd } = await supabaseAdmin
        .from("clients")
        .select("first_name, last_name, email, phone, company_name, notes, email_status, is_unsubscribed")
        .eq("id", client_id)
        .single();
      clientData = cd;

      // Block sending to unsubscribed contacts
      if (cd?.email_status === "unsubscribed" || cd?.is_unsubscribed === true) {
        return new Response(JSON.stringify({ error: "Recipient has unsubscribed from emails" }), {
          status: 422,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Get org info for compliance footer
    const { data: roleData } = await supabaseAdmin
      .from("user_roles")
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    let orgData: Record<string, unknown> | null = null;
    if (roleData?.org_id) {
      const { data: od } = await supabaseAdmin
        .from("organizations")
        .select("name, contact_email, mailing_address")
        .eq("id", roleData.org_id)
        .single();
      orgData = od;
    }

    // Replace tokens in subject and body
    const resolvedSubject = replaceTokens(subject, clientData);
    const resolvedBody = replaceTokens(body, clientData);

    // Inject preview text as hidden preheader if provided
    const resolvedPreview = replaceTokens(preview_text || "", clientData);
    let finalBody = resolvedBody;
    if (resolvedPreview) {
      const preheader = `<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${resolvedPreview}</div>`;
      finalBody = preheader + finalBody;
    }

    // Extract link→tag mappings then strip data-tag-id from outgoing HTML
    const { mappings: linkTagMappings, cleanedHtml } = extractLinkTags(finalBody);
    finalBody = cleanedHtml;

    // Generate unsubscribe token and append compliance footer
    const toArray = to ? (Array.isArray(to) ? to : [to]) : [];
    const bccArray = bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : [];
    const primaryRecipient = toArray[0] || bccArray[0] || "";

    const unsubToken = crypto.randomUUID();
    const orgId = roleData?.org_id || null;
    if (primaryRecipient) {
      await supabaseAdmin.from("email_unsubscribe_tokens").upsert({
        email: primaryRecipient.trim(),
        token: unsubToken,
        used_at: null,
        org_id: orgId,
      }, { onConflict: "email,org_id" });
    }

    const complianceFooter = buildComplianceFooter(orgData, primaryRecipient, unsubToken);

    // Check if body is a full HTML document (from branded builder)
    if (finalBody.includes("</body>")) {
      // Branded templates have a nested table structure:
      //   <table>(outer bg) > <td> > <table>(inner content)...</table> + FOOTER HERE </td>...</table></body>
      // We inject the footer inside the centered <td> cell, after the inner content table,
      // so it remains centered and visible in all email clients.
      // Find the position of </body> then walk backwards to find the right injection point.
      const bodyCloseIdx = finalBody.lastIndexOf("</body>");
      // Find the last </table> before </body> — that's the outer wrapper table close.
      // We want to inject BEFORE the second-to-last </table> (i.e., after inner content table closes).
      const beforeBody = finalBody.substring(0, bodyCloseIdx);
      const lastTableClose = beforeBody.lastIndexOf("</table>");
      if (lastTableClose > 0) {
        const secondLastTableClose = beforeBody.lastIndexOf("</table>", lastTableClose - 1);
        if (secondLastTableClose > 0) {
          // Inject right after the inner content table closes (after secondLastTableClose + "</table>".length)
          const insertAt = secondLastTableClose + "</table>".length;
          finalBody = finalBody.substring(0, insertAt) + complianceFooter + finalBody.substring(insertAt);
        } else {
          finalBody = finalBody.replace("</body>", complianceFooter + "</body>");
        }
      } else {
        finalBody = finalBody.replace("</body>", complianceFooter + "</body>");
      }
    } else {
      // Plain HTML — just append
      finalBody = finalBody + complianceFooter;
    }

    // Add List-Unsubscribe header for email clients
    const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";
    const unsubUrl = `${appUrl}/unsubscribe?token=${unsubToken}`;

    // Build Nylas v3 message payload
    const messagePayload: Record<string, unknown> = {
      subject: resolvedSubject,
      body: finalBody,
      tracking_options: {
        opens: true,
        links: true,
        thread_replies: true,
      },
      custom_headers: [
        { name: "List-Unsubscribe", value: `<${unsubUrl}>` },
        { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
      ],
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
      const formData = new FormData();
      formData.append("message", JSON.stringify(messagePayload));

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

    // Persist click→tag mappings for this email (so the webhook can apply tags later)
    if (emailRecord?.id && linkTagMappings.length > 0) {
      const rows = linkTagMappings.map(m => ({
        email_id: emailRecord.id,
        url: m.url,
        tag_id: m.tagId,
      }));
      const { error: tagErr } = await supabaseAdmin.from("email_link_tags").insert(rows);
      if (tagErr) console.error("email_link_tags insert error:", tagErr);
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
