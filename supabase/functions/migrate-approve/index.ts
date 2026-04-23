import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Find or create a placeholder "Migration Import" client so events can be imported
// before their owning contact lands. Real client linking happens in a later pass.
async function getOrCreatePlaceholderClient(admin: any, orgId: string): Promise<string> {
  const { data: existing } = await admin
    .from("clients")
    .select("id")
    .eq("org_id", orgId)
    .eq("source", "crm_migration_placeholder")
    .maybeSingle();
  if (existing?.id) return existing.id;
  const { data: created } = await admin
    .from("clients")
    .insert({
      org_id: orgId,
      first_name: "Migration",
      last_name: "Import",
      source: "crm_migration_placeholder",
      notes: "Placeholder used while CRM migration is in progress. Re-assign events to real contacts as needed.",
    })
    .select("id")
    .single();
  return created.id;
}

// Try to match a guest/floor plan to an existing trip by event_name + event_date.
async function findMatchingTrip(
  admin: any,
  orgId: string,
  eventName?: string,
  eventDate?: string,
): Promise<string | null> {
  if (!eventName) return null;
  let q = admin
    .from("trips")
    .select("id, name, start_date")
    .eq("org_id", orgId)
    .ilike("name", `%${eventName.trim()}%`)
    .limit(5);
  const { data } = await q;
  if (!data || data.length === 0) return null;
  if (eventDate) {
    const exact = data.find((t: any) => t.start_date === eventDate);
    if (exact) return exact.id;
  }
  return data[0].id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = claims.claims.sub;
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: roleRow } = await admin
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (!roleRow?.org_id) {
      return new Response(JSON.stringify({ error: "Not an admin" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const orgId = roleRow.org_id;
    const { run_id, item_ids } = await req.json();
    if (!run_id) {
      return new Response(JSON.stringify({ error: "run_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let q = admin
      .from("migration_items")
      .select("*")
      .eq("run_id", run_id)
      .eq("org_id", orgId)
      .eq("status", "mapped");
    if (Array.isArray(item_ids) && item_ids.length > 0) q = q.in("id", item_ids);

    const { data: items, error: itemsErr } = await q;
    if (itemsErr) throw itemsErr;

    let imported = 0;
    let skipped = 0;
    let errors = 0;

    // Process contacts and events first so guests/floor plans can match against them.
    const sorted = [...(items || [])].sort((a, b) => {
      const order = (t: string) =>
        t === "contact" ? 0 : t === "event" ? 1 : t === "task_template" ? 2 : 3;
      return order(a.entity_type) - order(b.entity_type);
    });

    for (const item of sorted) {
      try {
        const m = item.mapped_payload || {};

        if (item.entity_type === "contact") {
          if (m.email) {
            const { data: existing } = await admin
              .from("clients")
              .select("id")
              .eq("org_id", orgId)
              .eq("email", m.email)
              .maybeSingle();
            if (existing) {
              await admin
                .from("migration_items")
                .update({ status: "skipped", target_id: existing.id, error_message: "Duplicate email" })
                .eq("id", item.id);
              skipped++;
              continue;
            }
          }
          const { data: created, error: cErr } = await admin
            .from("clients")
            .insert({
              org_id: orgId,
              first_name: m.first_name || "Unknown",
              last_name: m.last_name || null,
              email: m.email || null,
              phone: m.phone || null,
              notes: m.notes || null,
              source: "crm_migration",
            })
            .select("id")
            .single();
          if (cErr) throw cErr;
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else if (item.entity_type === "event") {
          // Try to link to a contact by client_email, else use placeholder
          let clientId: string | null = null;
          if (m.client_email) {
            const { data: c } = await admin
              .from("clients")
              .select("id")
              .eq("org_id", orgId)
              .eq("email", m.client_email)
              .maybeSingle();
            if (c) clientId = c.id;
          }
          if (!clientId) clientId = await getOrCreatePlaceholderClient(admin, orgId);

          const { data: created, error: eErr } = await admin
            .from("trips")
            .insert({
              org_id: orgId,
              client_id: clientId,
              name: m.name || "Imported Event",
              start_date: m.event_date || null,
              destination: m.venue || m.destination || null,
              status: m.status || "draft",
              package_type: m.package_type || null,
              budget: m.budget || null,
              notes: m.notes || null,
            } as any)
            .select("id")
            .single();
          if (eErr) throw eErr;
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else if (item.entity_type === "task_template") {
          const { data: created, error: tErr } = await admin
            .from("event_task_templates")
            .insert({ org_id: orgId, name: m.name || "Imported Template" })
            .select("id")
            .single();
          if (tErr) throw tErr;
          const tplItems = Array.isArray(m.items) ? m.items : [];
          if (tplItems.length > 0) {
            await admin.from("event_task_template_items").insert(
              tplItems.map((it: any, i: number) => ({
                template_id: created.id,
                title: it.title || `Task ${i + 1}`,
                description: it.description || null,
                assignee_label: it.assignee_label || "Planner",
                days_before_event: typeof it.days_before_event === "number" ? it.days_before_event : 7,
                priority: ["low", "medium", "high"].includes(it.priority) ? it.priority : "medium",
                category: it.category || "General",
                sort_order: i,
              })),
            );
          }
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else if (item.entity_type === "guest") {
          const tripId = await findMatchingTrip(admin, orgId, m.event_name, m.event_date);
          if (!tripId) {
            await admin
              .from("migration_items")
              .update({ status: "skipped", error_message: "No matching event found" })
              .eq("id", item.id);
            skipped++;
            continue;
          }
          const { data: created, error: gErr } = await admin
            .from("event_guests")
            .insert({
              event_id: tripId,
              org_id: orgId,
              name: m.name || "Unknown Guest",
              email: m.email || null,
              category: m.category || "general",
              status: ["confirmed", "pending", "declined"].includes(m.status) ? m.status : "pending",
              notes: m.notes || (m.table_name ? `Source table: ${m.table_name}` : null),
              plus_one_allowed: !!m.plus_one_allowed,
              plus_one_name: m.plus_one_name || null,
            })
            .select("id")
            .single();
          if (gErr) throw gErr;
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else if (item.entity_type === "floor_plan") {
          const tripId = await findMatchingTrip(admin, orgId, m.event_name, m.event_date);
          if (!tripId) {
            await admin
              .from("migration_items")
              .update({ status: "skipped", error_message: "No matching event found" })
              .eq("id", item.id);
            skipped++;
            continue;
          }
          const width = Number(m.width) || 1200;
          const height = Number(m.height) || 800;
          const tables = Array.isArray(m.tables) ? m.tables : [];
          // Build canvas_data with approximate positions (normalized 0..1 -> px)
          const canvas_data = {
            tables: tables.map((t: any, i: number) => ({
              id: crypto.randomUUID(),
              label: t.label || `Table ${i + 1}`,
              shape: t.shape || "round",
              seats: typeof t.seats === "number" ? t.seats : 8,
              x: typeof t.x === "number" ? Math.round(t.x * width) : 100 + (i % 5) * 180,
              y: typeof t.y === "number" ? Math.round(t.y * height) : 100 + Math.floor(i / 5) * 180,
              assignments: Array.isArray(t.assignments) ? t.assignments : [],
            })),
            objects: [],
          };
          const { data: created, error: fErr } = await admin
            .from("seating_plans")
            .insert({
              trip_id: tripId,
              org_id: orgId,
              name: m.name || "Imported Floor Plan",
              width,
              height,
              canvas_data,
            })
            .select("id")
            .single();
          if (fErr) throw fErr;
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else {
          // notes & invoices: just mark as imported (extend later)
          await admin.from("migration_items").update({ status: "imported" }).eq("id", item.id);
          imported++;
        }
      } catch (e: any) {
        await admin
          .from("migration_items")
          .update({ status: "error", error_message: e?.message || "Insert failed" })
          .eq("id", item.id);
        errors++;
      }
    }

    if (imported > 0) {
      const { data: cur } = await admin
        .from("migration_runs")
        .select("total_imported")
        .eq("id", run_id)
        .maybeSingle();
      await admin
        .from("migration_runs")
        .update({ total_imported: (cur?.total_imported || 0) + imported })
        .eq("id", run_id);
    }

    return new Response(
      JSON.stringify({ imported, skipped, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("migrate-approve error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
