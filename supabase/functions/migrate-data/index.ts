import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ENTITY_SCHEMAS: Record<string, any> = {
  contact: {
    type: "object",
    properties: {
      first_name: { type: "string" },
      last_name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      notes: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
    },
  },
  event: {
    type: "object",
    properties: {
      name: { type: "string" },
      event_date: { type: "string", description: "ISO date YYYY-MM-DD" },
      venue: { type: "string" },
      destination: { type: "string" },
      status: { type: "string" },
      package_type: { type: "string" },
      budget: { type: "number" },
      notes: { type: "string" },
      client_email: { type: "string", description: "Email of primary contact, used to link event to imported contact" },
      client_name: { type: "string" },
    },
  },
  invoice: {
    type: "object",
    properties: {
      amount: { type: "number" },
      status: { type: "string" },
      due_date: { type: "string" },
      line_items: { type: "array", items: { type: "object" } },
    },
  },
  note: {
    type: "object",
    properties: {
      content: { type: "string" },
      contact_email: { type: "string" },
    },
  },
  task_template: {
    type: "object",
    properties: {
      name: { type: "string", description: "Template name (e.g. Wedding Planning Checklist)" },
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            assignee_label: { type: "string" },
            days_before_event: { type: "number" },
            priority: { type: "string", enum: ["low", "medium", "high"] },
            category: { type: "string" },
          },
          required: ["title"],
        },
      },
    },
    required: ["name"],
  },
  guest: {
    type: "object",
    properties: {
      event_name: { type: "string", description: "Name of the source event this guest belongs to" },
      event_date: { type: "string", description: "ISO date of the source event for matching" },
      name: { type: "string" },
      email: { type: "string" },
      category: { type: "string", description: "general, family, vip, vendor, etc." },
      status: { type: "string", enum: ["confirmed", "pending", "declined"] },
      notes: { type: "string" },
      plus_one_allowed: { type: "boolean" },
      plus_one_name: { type: "string" },
      table_name: { type: "string", description: "Table or seating assignment label, if known" },
    },
    required: ["name"],
  },
  floor_plan: {
    type: "object",
    properties: {
      event_name: { type: "string" },
      event_date: { type: "string" },
      name: { type: "string", description: "Floor plan name" },
      width: { type: "number" },
      height: { type: "number" },
      tables: {
        type: "array",
        items: {
          type: "object",
          properties: {
            label: { type: "string" },
            shape: { type: "string", enum: ["round", "rectangle", "square", "oval"] },
            seats: { type: "number" },
            x: { type: "number", description: "Approximate x position 0-1 normalized" },
            y: { type: "number", description: "Approximate y position 0-1 normalized" },
            assignments: { type: "array", items: { type: "string" }, description: "Guest names seated at this table" },
          },
          required: ["label"],
        },
      },
    },
    required: ["name", "tables"],
  },
};

// Heuristic fallback if AI fails
function heuristicMap(entityType: string, raw: Record<string, any>): Record<string, any> {
  const lower: Record<string, any> = {};
  for (const k of Object.keys(raw)) lower[k.toLowerCase().replace(/[\s_-]/g, "")] = raw[k];
  const pick = (...keys: string[]) => {
    for (const k of keys) if (lower[k] != null && lower[k] !== "") return lower[k];
    return undefined;
  };
  if (entityType === "contact") {
    let first = pick("firstname", "first", "givenname");
    let last = pick("lastname", "last", "surname", "familyname");
    const fullName = pick("name", "fullname", "customer", "contactname", "client");
    if ((!first || !last) && fullName && typeof fullName === "string") {
      const parts = fullName.trim().split(/\s+/);
      first = first || parts[0];
      last = last || parts.slice(1).join(" ");
    }
    return {
      first_name: first || "Unknown",
      last_name: last || "",
      email: pick("email", "emailaddress", "mail"),
      phone: pick("phone", "phonenumber", "mobile", "cell"),
      notes: pick("notes", "note", "comments", "description"),
      tags: pick("tags", "labels"),
    };
  }
  if (entityType === "event") {
    return {
      name: pick("name", "title", "eventname", "project"),
      event_date: pick("eventdate", "date", "starts", "startdate"),
      venue: pick("venue", "location", "place"),
      destination: pick("destination", "city"),
      status: pick("status", "stage"),
      package_type: pick("package", "packagetype", "service"),
      budget: Number(pick("budget", "estimate")) || undefined,
      notes: pick("notes", "description"),
      client_email: pick("clientemail", "customeremail", "contactemail"),
      client_name: pick("clientname", "customername", "contactname"),
    };
  }
  if (entityType === "invoice") {
    return {
      amount: Number(pick("amount", "total", "price")) || 0,
      status: pick("status", "state"),
      due_date: pick("duedate", "due"),
      line_items: pick("lineitems", "items") || [],
    };
  }
  if (entityType === "task_template") {
    return {
      name: pick("name", "title", "templatename") || "Imported Template",
      items: pick("items", "tasks", "checklist") || [],
    };
  }
  if (entityType === "guest") {
    return {
      event_name: pick("eventname", "event", "project"),
      event_date: pick("eventdate", "date"),
      name: pick("name", "guestname", "fullname") || "Unknown Guest",
      email: pick("email"),
      category: pick("category", "group", "side") || "general",
      status: pick("status", "rsvp") || "pending",
      notes: pick("notes", "dietary", "comments"),
      plus_one_allowed: !!pick("plusone", "plusoneallowed"),
      plus_one_name: pick("plusonename", "guestplusone"),
      table_name: pick("table", "tablename", "tableassignment"),
    };
  }
  if (entityType === "floor_plan") {
    return {
      event_name: pick("eventname", "event"),
      event_date: pick("eventdate", "date"),
      name: pick("name", "planname") || "Imported Floor Plan",
      tables: pick("tables", "tablelist") || [],
    };
  }
  return raw;
}

async function aiMap(entityType: string, raw: Record<string, any>): Promise<Record<string, any>> {
  const schema = ENTITY_SCHEMAS[entityType];
  if (!schema) return raw;
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return heuristicMap(entityType, raw);

  try {
    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `You map raw CRM ${entityType} records into a normalized EventQuo schema. Only return fields you can confidently infer. For dates, use YYYY-MM-DD format.`,
          },
          { role: "user", content: `Raw record:\n${JSON.stringify(raw)}` },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "map_record",
              description: `Map a raw ${entityType} record into EventQuo schema`,
              parameters: schema,
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "map_record" } },
      }),
    });

    if (!resp.ok) {
      console.warn("AI mapping failed, using heuristic", resp.status);
      return heuristicMap(entityType, raw);
    }
    const json = await resp.json();
    const args = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) return heuristicMap(entityType, raw);
    return JSON.parse(args);
  } catch (e) {
    console.warn("AI mapping error", e);
    return heuristicMap(entityType, raw);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { connection_token, entity_type, records } = await req.json();
    if (!connection_token || !entity_type || !Array.isArray(records)) {
      return new Response(JSON.stringify({ error: "Invalid payload" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!ENTITY_SCHEMAS[entity_type]) {
      return new Response(JSON.stringify({ error: `Unknown entity_type: ${entity_type}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: run, error: runErr } = await supabase
      .from("migration_runs")
      .select("id, org_id, status, total_scraped")
      .eq("connection_token", connection_token)
      .maybeSingle();

    if (runErr || !run) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (run.status !== "active") {
      return new Response(JSON.stringify({ error: `Run is ${run.status}` }), {
        status: 410,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const items: any[] = [];
    for (const raw of records) {
      try {
        const mapped = await aiMap(entity_type, raw);
        items.push({
          run_id: run.id,
          org_id: run.org_id,
          entity_type,
          raw_payload: raw,
          mapped_payload: mapped,
          status: "mapped",
        });
      } catch (e) {
        items.push({
          run_id: run.id,
          org_id: run.org_id,
          entity_type,
          raw_payload: raw,
          mapped_payload: {},
          status: "error",
          error_message: e instanceof Error ? e.message : "Unknown error",
        });
      }
    }

    const { error: insertErr } = await supabase.from("migration_items").insert(items);
    if (insertErr) throw insertErr;

    const newTotal = (run.total_scraped || 0) + items.length;
    await supabase
      .from("migration_runs")
      .update({ total_scraped: newTotal, last_heartbeat_at: new Date().toISOString() })
      .eq("id", run.id);

    return new Response(
      JSON.stringify({ inserted: items.length, run_total: newTotal }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("migrate-data error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
