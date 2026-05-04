// Edge function: generate-itinerary (Genius AI)
// Generates an ordered list of itinerary blocks/events from anchor times,
// traditions, vendors and an optional booking-form context.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface AnchorTimes {
  ceremony?: string | null;
  reception?: string | null;
  end?: string | null;
  firstLook?: string | null;
}

interface Body {
  tripId: string;
  traditions?: string;
  firstLook?: boolean;
  anchors: AnchorTimes;
  vendorIds?: string[];
  formContext?: Record<string, unknown> | null;
  notes?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    // Auth check
    const { data: userRes } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!userRes?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userRes.user.id;

    const body = (await req.json()) as Body;
    if (!body?.tripId || !body?.anchors) {
      return new Response(JSON.stringify({ error: "Missing tripId/anchors" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Confirm caller belongs to trip's org
    const { data: trip } = await supabase
      .from("trips")
      .select("id, org_id, name, start_date, end_date")
      .eq("id", body.tripId)
      .maybeSingle();
    if (!trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userId)
      .eq("org_id", trip.org_id)
      .maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch vendor names for prompt context
    let vendorNames: string[] = [];
    if (body.vendorIds && body.vendorIds.length) {
      const { data: vs } = await supabase
        .from("vendors")
        .select("id, name, category")
        .in("id", body.vendorIds);
      vendorNames = (vs || []).map((v: any) => `${v.name}${v.category ? ` (${v.category})` : ""}`);
    }

    const sysPrompt = `You are an expert wedding/event planner. Build a realistic chronological event-day timeline as ordered "blocks", each with several "events". Times are 24h "HH:MM". Respect anchor times exactly. Keep titles concise. Group related items into the same block.`;

    const userPrompt = `Event: ${trip.name}
Date: ${trip.start_date ?? "TBD"}
Traditions/notes: ${body.traditions || "—"}
First look: ${body.firstLook ? "yes" : "no"}
Anchors: ceremony ${body.anchors.ceremony ?? "—"}, reception ${body.anchors.reception ?? "—"}, end ${body.anchors.end ?? "—"}${body.anchors.firstLook ? `, first look ${body.anchors.firstLook}` : ""}
Vendors: ${vendorNames.length ? vendorNames.join(", ") : "—"}
Extra notes: ${body.notes || "—"}
${body.formContext ? `Booking-form context: ${JSON.stringify(body.formContext).slice(0, 1500)}` : ""}`;

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "build_itinerary",
              description: "Return an ordered set of itinerary blocks with events.",
              parameters: {
                type: "object",
                properties: {
                  blocks: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        title: { type: "string" },
                        start_time: { type: "string" },
                        end_time: { type: "string" },
                        location_name: { type: "string" },
                        events: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              title: { type: "string" },
                              description: { type: "string" },
                              start_time: { type: "string" },
                              end_time: { type: "string" },
                              vendor_hint: { type: "string" },
                            },
                            required: ["title", "start_time"],
                          },
                        },
                      },
                      required: ["title", "start_time", "events"],
                    },
                  },
                },
                required: ["blocks"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "build_itinerary" } },
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI gateway error", aiResp.status, t);
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit. Try again shortly." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResp.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Add credits in Settings → Workspace → Usage." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      throw new Error("AI gateway error");
    }

    const aiJson = await aiResp.json();
    const call = aiJson.choices?.[0]?.message?.tool_calls?.[0];
    const args = call?.function?.arguments ? JSON.parse(call.function.arguments) : { blocks: [] };

    return new Response(JSON.stringify({ blocks: args.blocks ?? [] }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-itinerary error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
