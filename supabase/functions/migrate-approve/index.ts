import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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

    for (const item of items || []) {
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
                .update({
                  status: "skipped",
                  target_id: existing.id,
                  error_message: "Duplicate email",
                })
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
          const { data: created, error: eErr } = await admin
            .from("trips")
            .insert({
              org_id: orgId,
              name: m.name || "Imported Event",
              event_date: m.event_date || null,
              venue: m.venue || null,
              status: m.status || "lead",
              created_by: userId,
            } as any)
            .select("id")
            .single();
          if (eErr) throw eErr;
          await admin
            .from("migration_items")
            .update({ status: "imported", target_id: created.id })
            .eq("id", item.id);
          imported++;
        } else {
          // notes & invoices: just mark as imported (extend later)
          await admin
            .from("migration_items")
            .update({ status: "imported" })
            .eq("id", item.id);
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
