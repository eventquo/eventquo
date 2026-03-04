import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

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

    const { type, subject, description, screenshot, userInfo } = await req.json();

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
          <tr><td style="padding: 6px 12px; font-weight: 600; border: 1px solid #e5e5e5; background: #fafafa;">Timestamp</td><td style="padding: 6px 12px; border: 1px solid #e5e5e5;">${userInfo.timestamp || new Date().toISOString()}</td></tr>
        </table>

        ${screenshot ? `
          <h2 style="font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px;">Screenshot</h2>
          <img src="${screenshot}" style="max-width: 100%; border: 1px solid #e5e5e5; border-radius: 4px;" />
        ` : ""}
      </div>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: "EventQuo <notifications@eventquo.com>",
        to: ["eventquocrm@gmail.com"],
        subject: `[${typeLabel}] ${subject}`,
        html: htmlContent,
      }),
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
