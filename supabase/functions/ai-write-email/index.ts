import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Not authenticated");

    const { prompt, client, recent_notes } = await req.json();
    if (!prompt) throw new Error("Missing prompt");

    const contactContext = [
      `Contact: ${client.first_name || ""} ${client.last_name || ""}`.trim(),
      client.email ? `Email: ${client.email}` : null,
      client.company_name ? `Company: ${client.company_name}` : null,
      client.location ? `Location: ${client.location}` : null,
      client.client_type ? `Type: ${client.client_type}` : null,
      client.source ? `Source: ${client.source}` : null,
      client.notes ? `Contact Notes: ${client.notes}` : null,
    ].filter(Boolean).join("\n");

    const notesContext = recent_notes?.length
      ? "Recent interaction notes:\n" + recent_notes.map((n: any) =>
          `- [${n.type || "note"}] ${n.content}`
        ).join("\n")
      : "";

    const systemPrompt = `You are a professional email writer for a business CRM. Write emails that are warm, professional, and personalized based on the contact's details and history. 

Return a JSON object with exactly two fields:
- "subject": A concise email subject line
- "body": The email body in HTML format (use <p>, <br>, <strong>, <em> tags as needed). Do NOT include a subject line in the body.

Keep emails concise and professional. Use the contact's first name when greeting them.`;

    const userPrompt = `Write an email based on this request: "${prompt}"

${contactContext}

${notesContext}

Return only valid JSON with "subject" and "body" fields.`;

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("Missing LOVABLE_API_KEY");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      throw new Error(`AI API error: ${aiResponse.status} - ${errText}`);
    }

    const aiData = await aiResponse.json();
    const rawContent = aiData.choices?.[0]?.message?.content || "";

    // Parse JSON from response, stripping code fences if present
    let cleaned = rawContent.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    }

    let parsed: { subject: string; body: string };
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // Fallback: use raw content as body
      parsed = { subject: "Follow Up", body: `<p>${cleaned}</p>` };
    }

    return new Response(JSON.stringify({
      subject: parsed.subject || "Follow Up",
      body: parsed.body || "",
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
