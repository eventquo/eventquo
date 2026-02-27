import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const { tripId } = await req.json();
    if (!tripId) throw new Error("tripId is required");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Not authenticated");

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) throw new Error("Not authenticated");

    const userId = claimsData.claims.sub;

    const serviceClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { data: roleData } = await serviceClient
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();

    const isAdmin = roleData?.role === "admin";

    const { data: trip } = await serviceClient
      .from("trips")
      .select("*, clients(first_name, last_name)")
      .eq("id", tripId)
      .maybeSingle();

    if (!trip) throw new Error("Trip not found");

    if (!isAdmin) {
      const { data: clientRecord } = await serviceClient
        .from("clients")
        .select("id")
        .eq("user_id", userId)
        .maybeSingle();
      if (!clientRecord || clientRecord.id !== trip.client_id) {
        throw new Error("Access denied");
      }
    }

    // Fetch the admin/planner profile for invoice footer
    let plannerProfile: any = null;
    if (trip.org_id) {
      const { data: org } = await serviceClient
        .from("organizations")
        .select("owner_id")
        .eq("id", trip.org_id)
        .maybeSingle();
      if (org?.owner_id) {
        const { data: profile } = await serviceClient
          .from("profiles")
          .select("first_name, last_name, email, phone, address, website, company_slogan")
          .eq("id", org.owner_id)
          .maybeSingle();
        plannerProfile = profile;
      }
    }

    const { data: items } = await serviceClient
      .from("itinerary_items")
      .select("*")
      .eq("trip_id", tripId)
      .order("item_date")
      .order("sort_order");

    const grouped: Record<string, any[]> = {};
    for (const item of (items || [])) {
      const key = item.item_date || "Unscheduled";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(item);
    }

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new Error("AI API key not configured");

    const itineraryText = Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dateItems]) => {
        const dateStr = date === "Unscheduled" ? "Unscheduled" :
          new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
        const itemsStr = dateItems.map((item: any) => {
          let str = `- ${item.title}`;
          if (item.start_time) str += ` (${item.start_time.slice(0,5)}${item.end_time ? ' – ' + item.end_time.slice(0,5) : ''})`;
          if (item.category) str += ` [${item.category}]`;
          if (item.location_name) str += ` @ ${item.location_name}`;
          if (item.location_address) str += `, ${item.location_address}`;
          if (item.description) str += ` — ${item.description}`;
          if (item.confirmation_number) str += ` | Conf: ${item.confirmation_number}`;
          return str;
        }).join("\n");
        return `## ${dateStr}\n${itemsStr}`;
      }).join("\n\n");

    const clientName = trip.clients ? `${trip.clients.first_name} ${trip.clients.last_name}` : "Guest";

    // Build footer info from planner profile
    let footerInfo = "";
    if (plannerProfile) {
      const parts: string[] = [];
      const plannerName = [plannerProfile.first_name, plannerProfile.last_name].filter(Boolean).join(" ");
      if (plannerName) parts.push(`Planner: ${plannerName}`);
      if (plannerProfile.email) parts.push(`Email: ${plannerProfile.email}`);
      if (plannerProfile.phone) parts.push(`Phone: ${plannerProfile.phone}`);
      if (plannerProfile.address) parts.push(`Address: ${plannerProfile.address}`);
      if (plannerProfile.website) parts.push(`Website: ${plannerProfile.website}`);
      footerInfo = parts.join(" | ");
      if (plannerProfile.company_slogan) {
        footerInfo += `\nSlogan: "${plannerProfile.company_slogan}"`;
      }
    }

    const prompt = `Generate a clean, professional HTML document for a travel itinerary PDF. Use elegant styling with a navy (#2E3D4F) and gold (#C4A44A) color scheme. The brand is "The Itinerary Assistant".

Trip details:
- Client: ${clientName}
- Trip: ${trip.name}
- Destination: ${trip.destination || "Okanagan"}
- Dates: ${trip.start_date || "TBD"} to ${trip.end_date || "TBD"}

Itinerary:
${itineraryText}

Footer/Contact information for the planner (display at the bottom of the document):
${footerInfo || "No planner contact info available."}

Requirements:
- Clean, printable HTML with inline CSS
- Brand header with "The Itinerary Assistant" in navy
- Gold accents for section headers
- Each day as a distinct section
- Location names should be displayed prominently
- Include confirmation numbers where available
- Professional footer that includes the planner's contact information (name, email, phone, address, website) and their company slogan as a tagline
- If no planner info is available, use the default tagline: "Thoughtfully planned. Locally curated. Stress-free."
- Page dimensions suitable for US Letter PDF
- Return ONLY the HTML, no markdown wrapping`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 8000,
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error("AI API error:", errText);
      throw new Error(`AI API error: ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    let html = aiData.choices?.[0]?.message?.content || "";
    
    html = html.replace(/^```html?\n?/i, "").replace(/\n?```$/i, "").trim();

    const encoder = new TextEncoder();
    const htmlBytes = encoder.encode(html);
    const base64 = btoa(String.fromCharCode(...htmlBytes));

    return new Response(JSON.stringify({ pdf: base64, html }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("PDF generation error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
