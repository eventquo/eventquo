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

    const { query } = await req.json();
    if (!query || typeof query !== "string" || query.trim().length < 3) {
      return new Response(JSON.stringify({ error: "Query must be at least 3 characters" }), {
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

    const orgId = roleData?.org_id;
    if (!orgId) throw new Error("No organization found");

    // Skip Quo deduction for unlimited orgs (Swequity10 internal)
    const UNLIMITED_ORG_IDS = ["59a972be-c98e-43c2-bcb7-9f18d10e6bcc"];
    const isUnlimited = UNLIMITED_ORG_IDS.includes(orgId);

    if (!isUnlimited) {
      // Deduct 2 Quos
      const { data: deductData, error: deductErr } = await supabase.functions.invoke("deduct-quos", {
        body: { action: "ai_contact_search", cost: 2 },
        headers: { Authorization: `Bearer ${token}` },
      });

      if (deductErr || !deductData?.success) {
        const isInsufficient = deductData?.error === "insufficient_quos";
        return new Response(JSON.stringify({
          error: isInsufficient ? "insufficient_quos" : "Failed to deduct Quos",
          monthly_quos: deductData?.monthly_quos,
          top_up_quos: deductData?.top_up_quos,
          required: 2,
        }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Fetch all contacts for this org (with tags + email engagement + pipeline stages)
    const [{ data: clients }, { data: contactTags }, { data: tags }, { data: clientTypes }, { data: emails }, { data: pipelineStages }] = await Promise.all([
      supabase.from("clients").select("id, first_name, last_name, email, phone, client_type, company_name, location, source, notes, created_at, has_portal_access, pipeline_stage_id, pipeline_stage_dates").eq("org_id", orgId),
      supabase.from("contact_tags").select("client_id, tag_id"),
      supabase.from("tags").select("id, name").eq("org_id", orgId),
      supabase.from("client_types").select("key, label").eq("org_id", orgId),
      supabase.from("emails").select("client_id, opens_count, clicks_count, last_opened_at, last_clicked_at, sent_at, direction, send_status, subject").eq("direction", "outbound").not("client_id", "is", null),
      supabase.from("pipeline_stages").select("id, name").eq("org_id", orgId),
    ]);

    // Pipeline stage lookup
    const stageNameMap = new Map((pipelineStages || []).map((s: any) => [s.id, s.name]));

    if (!clients || clients.length === 0) {
      return new Response(JSON.stringify({ results: [], message: "No contacts found in your organization." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build tag lookup
    const tagNameMap = new Map((tags || []).map((t: any) => [t.id, t.name]));
    const clientTagNames: Record<string, string[]> = {};
    for (const ct of (contactTags || [])) {
      if (!clientTagNames[ct.client_id]) clientTagNames[ct.client_id] = [];
      const name = tagNameMap.get(ct.tag_id);
      if (name) clientTagNames[ct.client_id].push(name);
    }

    // Build email engagement summary per client
    const clientEmailStats: Record<string, { totalSent: number; totalOpens: number; totalClicks: number; lastOpened: string | null; lastClicked: string | null }> = {};
    for (const e of (emails || [])) {
      if (!e.client_id) continue;
      if (!clientEmailStats[e.client_id]) {
        clientEmailStats[e.client_id] = { totalSent: 0, totalOpens: 0, totalClicks: 0, lastOpened: null, lastClicked: null };
      }
      const s = clientEmailStats[e.client_id];
      s.totalSent++;
      s.totalOpens += (e.opens_count || 0);
      s.totalClicks += (e.clicks_count || 0);
      if (e.last_opened_at && (!s.lastOpened || e.last_opened_at > s.lastOpened)) s.lastOpened = e.last_opened_at;
      if (e.last_clicked_at && (!s.lastClicked || e.last_clicked_at > s.lastClicked)) s.lastClicked = e.last_clicked_at;
    }

    // Build type label map
    const typeMap: Record<string, string> = { lead: "Lead", booked: "Booked", current: "Current Contact", past: "Past Contact" };
    for (const ct of (clientTypes || [])) typeMap[ct.key] = ct.label;

    const now = new Date().toISOString();

    // Create a compact summary for AI
    const contactSummaries = clients.map((c: any, i: number) => {
      const parts = [`#${i}|${c.first_name} ${c.last_name || ""}|${typeMap[c.client_type] || c.client_type}`];
      if (c.email) parts.push(c.email);
      if (c.company_name) parts.push(`co:${c.company_name}`);
      if (c.location) parts.push(`loc:${c.location}`);
      if (c.source) parts.push(`src:${c.source}`);
      if (c.notes) parts.push(`notes:${c.notes.substring(0, 80)}`);
      if (clientTagNames[c.id]?.length) parts.push(`tags:${clientTagNames[c.id].join(",")}`);
      if (c.has_portal_access) parts.push("portal:yes");
      // Pipeline stage (current + history with dates)
      if (c.pipeline_stage_id) {
        const currentStage = stageNameMap.get(c.pipeline_stage_id);
        if (currentStage) parts.push(`stage:${currentStage}`);
      }
      if (c.pipeline_stage_dates && typeof c.pipeline_stage_dates === "object") {
        const stageHistory: string[] = [];
        for (const [stageId, dateVal] of Object.entries(c.pipeline_stage_dates)) {
          const stageName = stageNameMap.get(stageId);
          if (stageName && dateVal) stageHistory.push(`${stageName}@${dateVal}`);
        }
        if (stageHistory.length) parts.push(`stage_history:${stageHistory.join(";")}`);
      }
      // Email engagement
      const es = clientEmailStats[c.id];
      if (es) {
        parts.push(`emails_sent:${es.totalSent}|opens:${es.totalOpens}|clicks:${es.totalClicks}`);
        if (es.lastOpened) parts.push(`last_opened:${es.lastOpened}`);
        if (es.lastClicked) parts.push(`last_clicked:${es.lastClicked}`);
      }
      parts.push(`created:${c.created_at}`);
      return parts.join("|");
    }).join("\n");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const systemPrompt = `You are a contact search assistant for an event planning CRM. The user will describe what kind of contacts they're looking for in plain English. You have a list of contacts with their details including:
- Pipeline stage (current stage name) and stage_history (each stage name with the date the contact entered that stage, format: StageName@ISO_TIMESTAMP;...)
- Email engagement (opens_count, clicks_count, last_opened, last_clicked)
- Tags, type, company, location, source, notes, created date

Current time: ${now}

When users mention a pipeline stage by name (e.g. "Website Submission", "Inquiry", "Proposal Sent") with a timeframe (e.g. "last 7 days", "this month", "since June"), match contacts whose stage_history contains that stage name with a date inside that range. Be flexible with stage name matching (case-insensitive, partial matches OK). For "currently at <stage>", use the current stage field.

Return ONLY the indices (the #N numbers) of matching contacts as a JSON array of numbers. If no contacts match, return an empty array. Be generous in matching - if the description loosely fits, include them.

IMPORTANT: Return ONLY a JSON array of numbers like [0, 3, 7]. No other text.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `CONTACTS:\n${contactSummaries}\n\nFIND: ${query}` },
        ],
        tools: [{
          type: "function",
          function: {
            name: "return_matching_indices",
            description: "Return the indices of contacts matching the search query",
            parameters: {
              type: "object",
              properties: {
                indices: {
                  type: "array",
                  items: { type: "number" },
                  description: "Array of contact indices that match the query"
                },
                summary: {
                  type: "string",
                  description: "Brief one-sentence summary of what was found"
                }
              },
              required: ["indices", "summary"],
              additionalProperties: false
            }
          }
        }],
        tool_choice: { type: "function", function: { name: "return_matching_indices" } },
      }),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "AI rate limited. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    let indices: number[] = [];
    let summary = "";

    if (toolCall?.function?.arguments) {
      try {
        const parsed = JSON.parse(toolCall.function.arguments);
        indices = parsed.indices || [];
        summary = parsed.summary || "";
      } catch {
        const content = aiData.choices?.[0]?.message?.content || "[]";
        const match = content.match(/\[[\d,\s]*\]/);
        if (match) indices = JSON.parse(match[0]);
      }
    }

    // Map indices back to client IDs
    const matchedIds = indices
      .filter(i => i >= 0 && i < clients.length)
      .map(i => clients[i].id);

    return new Response(JSON.stringify({
      results: matchedIds,
      summary,
      total_searched: clients.length,
      total_matched: matchedIds.length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("ai-contact-search error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
