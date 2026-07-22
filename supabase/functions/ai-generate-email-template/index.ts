import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STYLE_GUIDES: Record<string, string> = {
  clean_minimal:
    "Clean & Minimal: generous whitespace, single accent color, one clear CTA, short punchy copy, no gradients, plenty of spacers.",
  bold_modern:
    "Bold & Modern: large heading (32-40px), high contrast, one strong CTA button using the brand color, uppercase micro-labels, tight line height on headings.",
  elegant_editorial:
    "Elegant & Editorial: serif-feeling refined tone, thin gold divider lines, image or hero heading, ample padding, softer secondary text.",
  playful_colorful:
    "Playful & Colorful: friendly conversational tone, rounded buttons, emoji sparingly, larger body text, cheerful subheadings.",
  corporate_professional:
    "Corporate & Professional: crisp business tone, structured sections with subheadings, single accent color, clear next-step CTA, restrained styling.",
};

const TYPE_GUIDES: Record<string, string> = {
  promotional:
    "Promotional email announcing an offer or product. Must include a hero heading, 1-2 short paragraphs, and ONE prominent CTA button.",
  informational:
    "Informational newsletter with 2-4 sections. Each section: subheading + short paragraph. Optional single CTA at the end.",
  announcement:
    "Announcement of news or an update. Short punchy heading, 1-2 paragraphs, single CTA button.",
  invitation:
    "Event invitation. Heading with event name, 1 paragraph with what/when/where, prominent RSVP CTA button.",
  followup:
    "Warm follow-up. Personal tone, 1-2 short paragraphs, optional soft CTA.",
  thank_you:
    "Thank-you note. Warm greeting, 1-2 paragraphs of appreciation, optional CTA.",
  seasonal:
    "Seasonal/holiday greeting. Warm heading, 1 paragraph, optional CTA.",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Not authenticated");

    const body = await req.json();
    const emailType = String(body.email_type || "informational");
    const style = String(body.style || "clean_minimal");
    const subjectHint = String(body.subject_hint || "").trim();
    const prompt = String(body.prompt || "").trim();
    const brand = body.brand || {};
    if (!prompt) throw new Error("Missing prompt");

    const brandColor = brand.brand_color || "#131919";
    const companyName = brand.company_name || "";
    const website = brand.website || "";
    const brandTone = [
      companyName ? `Company: ${companyName}` : null,
      brand.tagline ? `Tagline: ${brand.tagline}` : null,
      website ? `Website: ${website}` : null,
      `Primary brand color: ${brandColor}`,
    ].filter(Boolean).join("\n");

    const systemPrompt = `You design branded HTML email content plans for a business CRM.

Return ONLY valid JSON (no code fences, no prose) with this exact shape:

{
  "subject": string,
  "preheader": string,
  "sections": [
    // Each section is one of:
    { "type": "heading", "content": string, "textAlign": "left"|"center", "fontSize"?: number },
    { "type": "text", "content": string, "textAlign"?: "left"|"center" },
    { "type": "button", "label": string, "url": string, "align"?: "left"|"center" },
    { "type": "divider" },
    { "type": "spacer", "height"?: number },
    { "type": "image_placeholder", "alt": string }  // rarely — only if the request explicitly needs a hero image
  ]
}

RULES:
- Do NOT include a logo section — the app adds the company logo automatically at the top.
- Do NOT include a footer/unsubscribe section — the app adds it automatically.
- 4-9 sections. Start with a heading. End with either a button or a text section.
- Body text: short paragraphs (1-3 sentences). Use \\n\\n between paragraphs inside a single "text" content string when needed.
- Use the brand color for button styling (the app applies it).
- No placeholder tokens like {{name}} unless the user prompt explicitly asks — write natural copy.

EMAIL TYPE: ${TYPE_GUIDES[emailType] || TYPE_GUIDES.informational}
STYLE: ${STYLE_GUIDES[style] || STYLE_GUIDES.clean_minimal}

BRAND CONTEXT:
${brandTone}`;

    const userPrompt = `Write the email content plan.
${subjectHint ? `Preferred subject line direction: "${subjectHint}"` : "Choose a compelling subject line."}

What the email should say / goal:
${prompt}

Return ONLY the JSON object described above.`;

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
        temperature: 0.8,
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      throw new Error(`AI API error: ${aiResponse.status} - ${errText}`);
    }

    const aiData = await aiResponse.json();
    let raw = aiData.choices?.[0]?.message?.content?.trim() || "";
    if (raw.startsWith("```")) {
      raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    }
    // Extract first {...} block if there's extra text
    const firstBrace = raw.indexOf("{");
    const lastBrace = raw.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      raw = raw.slice(firstBrace, lastBrace + 1);
    }

    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      throw new Error("AI returned invalid JSON. Please try again.");
    }

    return new Response(
      JSON.stringify({
        subject: parsed.subject || "",
        preheader: parsed.preheader || "",
        sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
