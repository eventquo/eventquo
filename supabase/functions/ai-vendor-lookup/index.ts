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
    const { vendor_id, location_hint, updates: userUpdates } = body;
    if (!vendor_id) {
      return new Response(JSON.stringify({ error: "vendor_id is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // If userUpdates is provided, this is the save step (no Quo cost)
    if (userUpdates && typeof userUpdates === "object") {
      const allowed = ["instagram", "facebook", "x_handle", "linkedin", "tiktok", "website", "google_rating"];
      const sanitized: Record<string, any> = {};
      for (const key of allowed) {
        if (key in userUpdates) sanitized[key] = userUpdates[key];
      }
      if (Object.keys(sanitized).length > 0) {
        const { error: updateErr } = await supabase.from("vendors").update(sanitized).eq("id", vendor_id);
        if (updateErr) throw new Error("Failed to update vendor: " + updateErr.message);
      }
      return new Response(JSON.stringify({ success: true, fields_updated: Object.keys(sanitized).length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify admin/staff role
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
      body: { action: "ai_vendor_lookup", cost: 1 },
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

    // Fetch vendor info
    const { data: vendor, error: vendorErr } = await supabase
      .from("vendors")
      .select("name, email, phone, website, notes, address, category, instagram, facebook, x_handle, linkedin, tiktok, google_rating")
      .eq("id", vendor_id)
      .single();
    if (vendorErr || !vendor) throw new Error("Vendor not found");

    const addressHint = vendor.address ? ` located at ${vendor.address}` : (location_hint ? ` located in ${location_hint}` : "");
    const categoryHint = vendor.category ? ` (category: ${vendor.category})` : "";
    const emailHint = vendor.email ? ` with email ${vendor.email}` : "";

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = `You are a business/company research assistant. Given a vendor or company name and details, use your knowledge to find their likely social media profiles, website, and Google Reviews rating.

IMPORTANT RULES:
- Only return social handles/URLs you are reasonably confident about based on the provided details.
- If you cannot confidently find a profile, leave the field as null.
- Do NOT make up handles or URLs. If unsure, return null.
- For google_rating, return the Google Reviews star rating as a number (e.g. 4.5). Only return if you are confident about the business identity. Return null if unsure.
- For Instagram, return just the handle without @.
- For X/Twitter, return just the handle without @.
- For TikTok, return just the handle without @.
- For LinkedIn, return the company page URL slug.
- For Facebook, return the page URL or name.
- For website, return the full URL.`;

    const userPrompt = `Find social media profiles and website for this vendor/company:

Name: ${vendor.name}${categoryHint}${addressHint}${emailHint}

Please find all profiles, website, and Google Reviews rating.`;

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
            description: "Return found social media profiles, website, and Google rating for a vendor/company",
            parameters: {
              type: "object",
              properties: {
                instagram: { type: ["string", "null"], description: "Instagram handle without @, or null" },
                facebook: { type: ["string", "null"], description: "Facebook page URL or name, or null" },
                x_handle: { type: ["string", "null"], description: "X/Twitter handle without @, or null" },
                linkedin: { type: ["string", "null"], description: "LinkedIn company page slug, or null" },
                tiktok: { type: ["string", "null"], description: "TikTok handle without @, or null" },
                website: { type: ["string", "null"], description: "Website URL, or null" },
                google_rating: { type: ["number", "null"], description: "Google Reviews star rating (e.g. 4.5), or null if unknown" },
              },
              required: ["instagram", "facebook", "x_handle", "linkedin", "tiktok", "website", "google_rating"],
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

    let result: any = { instagram: null, facebook: null, x_handle: null, linkedin: null, tiktok: null, website: null, google_rating: null };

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
    if (result.google_rating != null) {
      const rating = parseFloat(result.google_rating);
      result.google_rating = (!isNaN(rating) && rating >= 0 && rating <= 5) ? rating : null;
    }

    // Return found results + existing values — let frontend handle conflict resolution
    return new Response(JSON.stringify({
      success: true,
      found: result,
      existing: {
        instagram: vendor.instagram || null,
        facebook: vendor.facebook || null,
        x_handle: vendor.x_handle || null,
        linkedin: vendor.linkedin || null,
        tiktok: vendor.tiktok || null,
        website: vendor.website || null,
        google_rating: vendor.google_rating ?? null,
      },
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("ai-vendor-lookup error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
