import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { type, subject, description, screenshot, userInfo } = await req.json();

    // Try to find the user and link to beta tester
    let submittedBy: string | null = null;
    let betaTesterId: string | null = null;

    if (userInfo?.email) {
      // Find auth user
      const { data: userData } = await supabase.auth.admin.listUsers();
      const authUser = userData?.users?.find((u: any) => u.email === userInfo.email);
      if (authUser) submittedBy = authUser.id;

      // Find beta tester by email
      const { data: tester } = await supabase
        .from("beta_testers")
        .select("id")
        .eq("email", userInfo.email)
        .maybeSingle();
      if (tester) {
        betaTesterId = tester.id;
        // Increment bug count on beta tester
        await supabase.rpc("increment_beta_bug_count", { tester_id: tester.id });
      }
    }

    // Store screenshot in storage if present
    let screenshotUrl: string | null = null;
    if (screenshot && screenshot.startsWith("data:image")) {
      const base64Data = screenshot.split(",")[1];
      const binaryData = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
      const fileName = `bug-reports/${Date.now()}-${Math.random().toString(36).slice(2)}.png`;
      
      const { error: uploadError } = await supabase.storage
        .from("itinerary-files")
        .upload(fileName, binaryData, { contentType: "image/png" });
      
      if (!uploadError) {
        const { data: urlData } = supabase.storage
          .from("itinerary-files")
          .getPublicUrl(fileName);
        screenshotUrl = urlData.publicUrl;
      }
    }

    // Save to bug_reports table
    await supabase.from("bug_reports").insert({
      type,
      subject: subject.trim(),
      description: description.trim(),
      screenshot_url: screenshotUrl,
      user_email: userInfo?.email || null,
      user_name: userInfo?.name || null,
      org_name: userInfo?.orgName || null,
      current_page: userInfo?.currentPage || null,
      user_agent: userInfo?.userAgent || null,
      screen_size: userInfo?.screenSize || null,
      submitted_by: submittedBy,
      beta_tester_id: betaTesterId,
    });

    const typeLabel = type === "feature" ? "🚀 Feature Request" : "🐛 Bug Report";

    const htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 700px; margin: 0 auto; padding: 24px;">
        <div style="background: ${type === "feature" ? "#f0f4ff" : "#fff4f4"}; border-left: 4px solid ${type === "feature" ? "#4f46e5" : "#ef4444"}; padding: 16px 20px; border-radius: 4px; margin-bottom: 24px;">
          <h1 style="margin: 0 0 4px; font-size: 20px; color: #1a1a2e;">${typeLabel}</h1>
          <p style="margin: 0; font-size: 14px; color: #666;">${subject}</p>
        </div>

        <h2 style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px;">Description</h2>
        <div style="background: #f9f9f9; border: 1px solid #e5e5e5; border-radius: 4px; padding: 16px; margin-bottom: 24px; white-space: pre-wrap; font-size: 14px; color: #333;">
          ${description}
        </div>

        <h2 style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px;">User Context</h2>
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 24px;">
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa; width: 30%;">User</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.name || "Unknown"} (${userInfo.email || "Unknown"})</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Organization</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.orgName || "Unknown"}</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Page</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.currentPage || "Unknown"}</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Browser</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.userAgent || "Unknown"}</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Screen</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.screenSize || "Unknown"}</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Beta Tester</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${betaTesterId ? "Yes ✅" : "No"}</td></tr>
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Timestamp</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.timestamp || new Date().toISOString()}</td></tr>
        </table>

        ${screenshotUrl ? `
          <h2 style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px;">Screenshot</h2>
          <a href="${screenshotUrl}" target="_blank"><img src="${screenshotUrl}" style="max-width: 100%; border: 1px solid #e5e5e5; border-radius: 4px;" /></a>
        ` : ""}
      </div>
    `;

    // Send email with screenshot as attachment if available
    const emailPayload: any = {
      from: "EventQuo <notifications@eventquo.com>",
      to: ["eventquocrm@gmail.com"],
      subject: `[${typeLabel}] ${subject}`,
      html: htmlContent,
    };

    // Attach screenshot as a real attachment
    if (screenshot && screenshot.startsWith("data:image")) {
      const base64Data = screenshot.split(",")[1];
      emailPayload.attachments = [
        {
          filename: "screenshot.png",
          content: base64Data,
        },
      ];
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify(emailPayload),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Resend API error: ${err}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Bug report error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
