import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Not authenticated");

    const body = await req.json();
    const { client_id, updates: userUpdates } = body;
    if (!client_id) {
      return new Response(JSON.stringify({ error: "client_id is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // If userUpdates is provided, this is the save step (no Quo cost)
    if (userUpdates && typeof userUpdates === "object") {
      const allowed = ["instagram", "facebook", "x_handle", "linkedin", "tiktok", "website", "notes"];
      const sanitized: Record<string, any> = {};
      for (const key of allowed) {
        if (key in userUpdates) sanitized[key] = userUpdates[key];
      }
      if (Object.keys(sanitized).length > 0) {
        const { error: updateErr } = await supabase.from("clients").update(sanitized).eq("id", client_id);
        if (updateErr) throw new Error("Failed to update client: " + updateErr.message);
      }
      return new Response(JSON.stringify({ success: true, fields_updated: Object.keys(sanitized).length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get org_id
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "staff"])
      .limit(1)
      .maybeSingle();
    if (!roleData?.org_id) throw new Error("No organization found");

    // Deduct 1 Quo
    const { data: deductData, error: deductErr } = await supabase.functions.invoke("deduct-quos", {
      body: { action: "ai_social_lookup", cost: 1 },
      headers: { Authorization: `Bearer ${token}` },
    });
    if (deductErr || !deductData?.success) {
      const isInsufficient = deductData?.error === "insufficient_quos";
      return new Response(JSON.stringify({
        error: isInsufficient ? "insufficient_quos" : "Failed to deduct Quos",
        monthly_quos: deductData?.monthly_quos,
        top_up_quos: deductData?.top_up_quos,
        required: 1,
      }), {
        status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch client info
    const { data: client, error: clientErr } = await supabase
      .from("clients")
      .select("first_name, last_name, email, company_name, location, notes, instagram, facebook, x_handle, linkedin, tiktok, website")
      .eq("id", client_id)
      .single();
    if (clientErr || !client) throw new Error("Client not found");

    const fullName = `${client.first_name} ${client.last_name || ""}`.trim();
    const companyHint = client.company_name ? ` who works at or owns "${client.company_name}"` : "";
    const locationHint = client.location ? ` based in ${client.location}` : "";
    const emailHint = client.email ? ` with email ${client.email}` : "";

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = `You are a social media research assistant. Given a person's name and details, use your knowledge to find their likely social media profiles and website, and write a brief professional "About" summary.

IMPORTANT RULES:
- Only return social handles/URLs you are reasonably confident about based on the provided details.
- If you cannot confidently find a profile, leave the field as null.
- The "about" should be a 2-4 sentence professional summary based on what you can infer.
- Do NOT make up handles or URLs. If unsure, return null.
- For Instagram, return just the handle without @.
- For X/Twitter, return just the handle without @.
- For TikTok, return just the handle without @.
- For LinkedIn, return the profile URL slug (e.g., "john-doe-123").
- For Facebook, return the profile URL or page name.
- For website, return the full URL.`;

    const userPrompt = `Find social media profiles and generate an About for this person:

Name: ${fullName}${companyHint}${locationHint}${emailHint}

Please find all profiles you can and generate a professional About summary.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_social_profiles",
            description: "Return found social media profiles and about summary",
            parameters: {
              type: "object",
              properties: {
                instagram: { type: ["string", "null"], description: "Instagram handle without @, or null if not found" },
                facebook: { type: ["string", "null"], description: "Facebook profile URL or page name, or null if not found" },
                x_handle: { type: ["string", "null"], description: "X/Twitter handle without @, or null if not found" },
                linkedin: { type: ["string", "null"], description: "LinkedIn profile slug or URL, or null if not found" },
                tiktok: { type: ["string", "null"], description: "TikTok handle without @, or null if not found" },
                website: { type: ["string", "null"], description: "Website URL, or null if not found" },
                about: { type: "string", description: "A 2-4 sentence professional About summary" },
              },
              required: ["instagram", "facebook", "x_handle", "linkedin", "tiktok", "website", "about"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "return_social_profiles" } },
      }),
    });

    if (!aiResponse.ok) {
      const status = aiResponse.status;
      if (status === 429) {
        return new Response(JSON.stringify({ error: "AI rate limited. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${status}`);
    }

    const aiData = await aiResponse.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    
    let result: any = { instagram: null, facebook: null, x_handle: null, linkedin: null, tiktok: null, website: null, about: "" };
    
    if (toolCall?.function?.arguments) {
      try {
        result = { ...result, ...JSON.parse(toolCall.function.arguments) };
      } catch {
        console.error("Failed to parse AI response");
      }
    }

    // Clean up handles
    if (result.instagram) result.instagram = result.instagram.replace("@", "");
    if (result.x_handle) result.x_handle = result.x_handle.replace("@", "");
    if (result.tiktok) result.tiktok = result.tiktok.replace("@", "");

    // Return found results + existing values — let frontend handle conflict resolution
    return new Response(JSON.stringify({
      success: true,
      found: result,
      existing: {
        instagram: client.instagram || null,
        facebook: client.facebook || null,
        x_handle: client.x_handle || null,
        linkedin: client.linkedin || null,
        tiktok: client.tiktok || null,
        website: client.website || null,
        notes: client.notes || null,
      },
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("ai-social-lookup error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
