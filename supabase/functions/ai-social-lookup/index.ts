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

    const { client_id } = await req.json();
    if (!client_id) {
      return new Response(JSON.stringify({ error: "client_id is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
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

    // Deduct 3 Quos
    const { data: deductData, error: deductErr } = await supabase.functions.invoke("deduct-quos", {
      body: { action: "ai_social_lookup", cost: 3 },
      headers: { Authorization: `Bearer ${token}` },
    });
    if (deductErr || !deductData?.success) {
      const isInsufficient = deductData?.error === "insufficient_quos";
      return new Response(JSON.stringify({
        error: isInsufficient ? "insufficient_quos" : "Failed to deduct Quos",
        monthly_quos: deductData?.monthly_quos,
        top_up_quos: deductData?.top_up_quos,
        required: 3,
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

Current known info:
${client.instagram ? `Instagram: @${client.instagram}` : "Instagram: unknown"}
${client.facebook ? `Facebook: ${client.facebook}` : "Facebook: unknown"}
${client.x_handle ? `X/Twitter: @${client.x_handle}` : "X/Twitter: unknown"}
${client.linkedin ? `LinkedIn: ${client.linkedin}` : "LinkedIn: unknown"}
${client.tiktok ? `TikTok: @${client.tiktok}` : "TikTok: unknown"}
${client.website ? `Website: ${client.website}` : "Website: unknown"}

Please find any missing profiles and generate a professional About summary.`;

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
    
    let result = { instagram: null, facebook: null, x_handle: null, linkedin: null, tiktok: null, website: null, about: "" };
    
    if (toolCall?.function?.arguments) {
      try {
        result = { ...result, ...JSON.parse(toolCall.function.arguments) };
      } catch {
        console.error("Failed to parse AI response");
      }
    }

    // Build update object - only update fields that are currently empty and AI found something
    const updates: Record<string, any> = {};
    if (!client.instagram && result.instagram) updates.instagram = result.instagram.replace("@", "");
    if (!client.facebook && result.facebook) updates.facebook = result.facebook;
    if (!client.x_handle && result.x_handle) updates.x_handle = result.x_handle.replace("@", "");
    if (!client.linkedin && result.linkedin) updates.linkedin = result.linkedin;
    if (!client.tiktok && result.tiktok) updates.tiktok = result.tiktok.replace("@", "");
    if (!client.website && result.website) updates.website = result.website;
    
    // Always update notes with the About if we got one
    if (result.about) {
      const existingNotes = client.notes || "";
      const aiAbout = `[AI Generated About]\n${result.about}`;
      updates.notes = existingNotes ? `${aiAbout}\n\n---\n\n${existingNotes}` : aiAbout;
    }

    // Apply updates
    if (Object.keys(updates).length > 0) {
      const { error: updateErr } = await supabase
        .from("clients")
        .update(updates)
        .eq("id", client_id);
      if (updateErr) throw new Error("Failed to update client: " + updateErr.message);
    }

    return new Response(JSON.stringify({
      success: true,
      updates,
      found: {
        instagram: result.instagram,
        facebook: result.facebook,
        x_handle: result.x_handle,
        linkedin: result.linkedin,
        tiktok: result.tiktok,
        website: result.website,
        about: result.about,
      },
      fields_updated: Object.keys(updates).length,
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
