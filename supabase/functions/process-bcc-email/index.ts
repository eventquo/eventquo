import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.3";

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
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();

    // Resend inbound email webhook payload
    const {
      from: senderEmail,
      to: toAddresses,
      cc: ccAddresses,
      subject,
      text: textBody,
      html: htmlBody,
    } = body;

    // Extract org slug from the BCC address (format: log-{slug}@bcc.eventquo.com)
    const allRecipients = [
      ...(Array.isArray(toAddresses) ? toAddresses : [toAddresses]),
      ...(Array.isArray(ccAddresses) ? ccAddresses : ccAddresses ? [ccAddresses] : []),
    ].filter(Boolean);

    // Find the log address to determine the org
    const logAddress = allRecipients.find((addr: string) => {
      const email = addr.includes("<") ? addr.match(/<([^>]+)>/)?.[1] || addr : addr;
      return email.startsWith("log-") && email.includes("@bcc.eventquo.com");
    });

    if (!logAddress) {
      return new Response(
        JSON.stringify({ error: "No valid log address found in recipients" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Extract slug from log address
    const logEmail = logAddress.includes("<")
      ? logAddress.match(/<([^>]+)>/)?.[1] || logAddress
      : logAddress;
    const slugMatch = logEmail.match(/^log-(.+)@bcc\.eventquo\.com$/);
    if (!slugMatch) {
      return new Response(
        JSON.stringify({ error: "Invalid log address format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orgSlug = slugMatch[1];

    // Look up the organization
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("id, owner_id")
      .eq("slug", orgSlug)
      .limit(1);

    if (orgError || !org?.length) {
      return new Response(
        JSON.stringify({ error: "Organization not found for slug: " + orgSlug }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orgId = org[0].id;
    const ownerId = org[0].owner_id;

    // Collect all email addresses from the thread (sender + all recipients minus the log address)
    const extractEmail = (addr: string): string => {
      if (addr.includes("<")) {
        return (addr.match(/<([^>]+)>/)?.[1] || addr).toLowerCase().trim();
      }
      return addr.toLowerCase().trim();
    };

    const senderAddr = extractEmail(typeof senderEmail === "string" ? senderEmail : senderEmail?.[0] || "");
    const allEmails = [
      senderAddr,
      ...allRecipients.map((a: string) => extractEmail(a)),
    ].filter((e) => e && !e.startsWith("log-"));

    // Find matching contacts in this org
    const { data: matchedClients, error: clientError } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email")
      .eq("org_id", orgId)
      .in("email", allEmails);

    if (clientError) {
      console.error("Error finding clients:", clientError);
      return new Response(
        JSON.stringify({ error: "Failed to search contacts" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!matchedClients?.length) {
      console.log("No matching contacts found for emails:", allEmails);
      return new Response(
        JSON.stringify({ message: "No matching contacts found", emails: allEmails }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build the note content
    const emailContent = [
      `**Email Thread Logged via BCC**`,
      `**From:** ${typeof senderEmail === "string" ? senderEmail : senderEmail?.[0] || "Unknown"}`,
      `**To:** ${(Array.isArray(toAddresses) ? toAddresses : [toAddresses]).filter(Boolean).join(", ")}`,
      subject ? `**Subject:** ${subject}` : null,
      `**Date:** ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`,
      `---`,
      textBody || htmlBody?.replace(/<[^>]*>/g, "") || "(No body)",
    ]
      .filter(Boolean)
      .join("\n");

    // Create a client_comment for each matched contact
    const insertPromises = matchedClients.map((client) =>
      supabase.from("client_comments").insert({
        client_id: client.id,
        user_id: ownerId,
        content: emailContent,
        comm_type: "email" as any,
        subject: subject || "BCC Email Log",
      })
    );

    const results = await Promise.all(insertPromises);
    const errors = results.filter((r) => r.error);
    if (errors.length) {
      console.error("Errors creating notes:", errors.map((e) => e.error));
    }

    return new Response(
      JSON.stringify({
        success: true,
        matched_contacts: matchedClients.map((c) => `${c.first_name} ${c.last_name}`),
        notes_created: matchedClients.length - errors.length,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error processing BCC email:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
