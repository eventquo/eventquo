import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const sb = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await sb.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid or empty request body" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { imageUrl } = body;
    if (!imageUrl) {
      return new Response(JSON.stringify({ error: "imageUrl is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "AI not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = `You are a floor plan analysis expert. Analyze the uploaded floor plan image and extract all elements.

Return a JSON object with this exact structure:
{
  "room": {
    "width_ft": <number — room width in feet>,
    "height_ft": <number — room height in feet>
  },
  "elements": [
    {
      "type": "round-table" | "rect-table" | "bar" | "stage" | "dancefloor" | "dj-booth" | "buffet" | "photo-booth" | "lounge" | "cake-table" | "ceremony-chairs" | "highboy" | "door" | "window" | "welcome-table" | "washroom" | "tree" | "bush" | "shape-rect" | "shape-circle" | "wall",
      "label": "<string — table number or element name>",
      "x_pct": <number 0-100 — x position as percentage of room width>,
      "y_pct": <number 0-100 — y position as percentage of room height>,
      "seats": <number — estimated seat count, 0 for non-seating elements>,
      "width_ft": <number — element width in feet, for rectangular elements>,
      "height_ft": <number — element height in feet, for rectangular elements>,
      "radius_ft": <number — radius in feet, for round elements>,
      "rotation": <number — rotation in degrees, 0 if straight>,
      "shape": "round" | "rect"
    }
  ]
}

Rules:
- Look for dimension labels, rulers, scale bars, or grid markings to determine room dimensions. If no dimensions visible, estimate based on typical table sizes (round tables ~5ft diameter, rectangular tables ~6ft x 2.5ft).
- Identify ALL elements: tables, chairs, bars, stages, dance floors, DJ booths, buffets, doors, windows, walls, greenery, etc.
- For round tables, provide radius_ft. For rectangular elements, provide width_ft and height_ft.
- Position is the CENTER of each element as a percentage of room dimensions.
- Include table labels/numbers if visible.
- Estimate seat count based on chairs visible around each table.
- Return ONLY the JSON object, no markdown formatting.`;

    const makeRequest = async (model: string) => {
      return await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Analyze this floor plan image. Extract room dimensions and all elements with their positions, types, sizes, and seat counts. Return the structured JSON.",
                },
                {
                  type: "image_url",
                  image_url: { url: imageUrl },
                },
              ],
            },
          ],
        }),
      });
    };

    // Try primary model, retry once, then fallback to flash
    let response = await makeRequest("google/gemini-2.5-pro");
    if (response.status === 503 || response.status === 500) {
      console.log("Primary model unavailable, retrying in 2s...");
      await response.text(); // consume body
      await new Promise(r => setTimeout(r, 2000));
      response = await makeRequest("google/gemini-2.5-pro");
    }
    if (response.status === 503 || response.status === 500) {
      console.log("Primary model still unavailable, falling back to flash...");
      await response.text(); // consume body
      response = await makeRequest("google/gemini-2.5-flash");
    }

    if (!response.ok) {
      const errText = await response.text();
      console.error("AI gateway error:", response.status, errText);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, please try again in a moment." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: "AI analysis failed. Please try again." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await response.json();
    let content = aiData.choices?.[0]?.message?.content || "";

    // Strip markdown code fences if present
    content = content.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      console.error("Failed to parse AI response:", content);
      return new Response(JSON.stringify({ error: "Failed to parse AI response", raw: content }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-floor-plan error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
