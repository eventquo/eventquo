// Edge function: merge multiple contacts into one primary contact.
// Re-points related FKs, appends notes, then deletes duplicate contacts.
// RBAC: caller must be an admin and all contacts must share their org.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { z } from "npm:zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const BodySchema = z.object({
  primary_id: z.string().uuid(),
  duplicate_ids: z.array(z.string().uuid()).min(1).max(20),
});

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

// Fields where the primary wins; if empty, take first non-empty from others (in selection order).
const WINNER_FIELDS = [
  "first_name", "last_name", "email", "phone", "phone_ext",
  "client_type", "company_name", "company_id", "website", "address",
  "location", "source", "instagram", "facebook", "x_handle",
  "linkedin", "tiktok", "pipeline_stage_id", "owner_user_id",
  "card_brand", "card_last4", "stripe_customer_id", "user_id",
];

const isEmpty = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

const fmtName = (c: any) =>
  `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.email || "contact";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) {
      return new Response(JSON.stringify({ error: "Missing auth" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify identity using anon client + caller token.
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: auth } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Invalid auth" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    const json = await req.json().catch(() => null);
    const parsed = BodySchema.safeParse(json);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: parsed.error.flatten().fieldErrors }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { primary_id, duplicate_ids } = parsed.data;
    if (duplicate_ids.includes(primary_id)) {
      return new Response(JSON.stringify({ error: "Primary cannot be in duplicates" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // RBAC: admin role + caller's org id
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!roleRow?.org_id) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const callerOrg = roleRow.org_id as string;

    const allIds = [primary_id, ...duplicate_ids];

    // Fetch all contacts, ensure they belong to caller's org.
    const { data: contacts, error: cErr } = await admin
      .from("clients")
      .select("*")
      .in("id", allIds);
    if (cErr) throw cErr;
    if (!contacts || contacts.length !== allIds.length) {
      return new Response(JSON.stringify({ error: "Some contacts not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (contacts.some((c: any) => c.org_id !== callerOrg)) {
      return new Response(JSON.stringify({ error: "Cross-org merge denied" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const primary = contacts.find((c: any) => c.id === primary_id)!;
    // Order duplicates per request order for deterministic field selection.
    const dupes = duplicate_ids.map((id) => contacts.find((c: any) => c.id === id)!);

    // 1) Build merged field updates.
    const updates: Record<string, any> = {};
    for (const f of WINNER_FIELDS) {
      if (!isEmpty(primary[f])) continue;
      const fallback = dupes.find((d: any) => !isEmpty(d[f]));
      if (fallback) updates[f] = fallback[f];
    }
    // is_read: OR
    updates.is_read = !!primary.is_read || dupes.some((d: any) => d.is_read);
    // is_unsubscribed: most restrictive
    updates.is_unsubscribed = !!primary.is_unsubscribed || dupes.some((d: any) => d.is_unsubscribed);
    // email_status: bounced/unsubscribed wins
    const statuses = [primary.email_status, ...dupes.map((d: any) => d.email_status)];
    if (statuses.includes("unsubscribed")) updates.email_status = "unsubscribed";
    else if (statuses.includes("bounced")) updates.email_status = "bounced";
    if (isEmpty(primary.email_bounced_at)) {
      const b = dupes.find((d: any) => !isEmpty(d.email_bounced_at));
      if (b) updates.email_bounced_at = b.email_bounced_at;
    }
    // pipeline_stage_dates: shallow merge, primary wins
    const mergedStageDates: Record<string, any> = {};
    for (const d of dupes) Object.assign(mergedStageDates, d.pipeline_stage_dates || {});
    Object.assign(mergedStageDates, primary.pipeline_stage_dates || {});
    updates.pipeline_stage_dates = mergedStageDates;
    // has_portal_access: OR
    updates.has_portal_access = !!primary.has_portal_access || dupes.some((d: any) => d.has_portal_access);
    // created_at: earliest
    const earliest = [primary, ...dupes]
      .map((c: any) => c.created_at)
      .sort()[0];
    updates.created_at = earliest;
    // notes: append
    const dateStr = new Date().toISOString().slice(0, 10);
    const notesParts: string[] = [];
    if (!isEmpty(primary.notes)) notesParts.push(String(primary.notes).trim());
    for (const d of dupes) {
      if (!isEmpty(d.notes)) {
        notesParts.push(`--- Merged from ${fmtName(d)} (${dateStr}) ---\n${String(d.notes).trim()}`);
      }
    }
    if (notesParts.length) updates.notes = notesParts.join("\n\n");
    updates.updated_at = new Date().toISOString();

    // 2) Re-point FKs from duplicates → primary.
    // Strategy per table: update where client_id IN dupes; for tables with unique constraints
    // involving client_id we delete conflicting rows first.

    // contact_tags: unique (client_id, tag_id)
    {
      const { data: primaryTags } = await admin
        .from("contact_tags").select("tag_id").eq("client_id", primary_id);
      const primaryTagIds = new Set((primaryTags || []).map((r: any) => r.tag_id));
      const { data: dupeTags } = await admin
        .from("contact_tags").select("id, tag_id, client_id").in("client_id", duplicate_ids);
      const toDelete: string[] = [];
      const toMove: string[] = [];
      for (const r of (dupeTags || []) as any[]) {
        if (primaryTagIds.has(r.tag_id)) toDelete.push(r.id);
        else { toMove.push(r.id); primaryTagIds.add(r.tag_id); }
      }
      if (toDelete.length) await admin.from("contact_tags").delete().in("id", toDelete);
      if (toMove.length) await admin.from("contact_tags").update({ client_id: primary_id }).in("id", toMove);
    }

    // vendor_contacts: unique (vendor_id, client_id)
    {
      const { data: primaryVc } = await admin
        .from("vendor_contacts").select("vendor_id").eq("client_id", primary_id);
      const primaryVendorIds = new Set((primaryVc || []).map((r: any) => r.vendor_id));
      const { data: dupeVc } = await admin
        .from("vendor_contacts").select("id, vendor_id").in("client_id", duplicate_ids);
      const toDelete: string[] = [];
      const toMove: string[] = [];
      for (const r of (dupeVc || []) as any[]) {
        if (primaryVendorIds.has(r.vendor_id)) toDelete.push(r.id);
        else { toMove.push(r.id); primaryVendorIds.add(r.vendor_id); }
      }
      if (toDelete.length) await admin.from("vendor_contacts").delete().in("id", toDelete);
      if (toMove.length) await admin.from("vendor_contacts").update({ client_id: primary_id }).in("id", toMove);
    }

    // Generic re-point updates.
    const simpleUpdates: { table: string; col: string }[] = [
      { table: "appointments", col: "client_id" },
      { table: "call_log", col: "client_id" },
      { table: "chat_messages", col: "client_id" },
      { table: "client_comments", col: "client_id" },
      { table: "client_file_folders", col: "client_id" },
      { table: "email_batch_recipients", col: "client_id" },
      { table: "emails", col: "client_id" },
      { table: "event_todos", col: "assigned_client_id" },
      { table: "form_submissions", col: "client_id" },
      { table: "payments", col: "client_id" },
      { table: "rental_orders", col: "client_id" },
      { table: "trips", col: "client_id" },
    ];
    for (const u of simpleUpdates) {
      const { error } = await admin
        .from(u.table)
        .update({ [u.col]: primary_id })
        .in(u.col, duplicate_ids);
      if (error) console.warn(`merge-contacts: update ${u.table}.${u.col} failed:`, error.message);
    }

    // trip_clients: unique (trip_id, client_id)
    {
      const { data: primaryTc } = await admin
        .from("trip_clients").select("trip_id").eq("client_id", primary_id);
      const primaryTrips = new Set((primaryTc || []).map((r: any) => r.trip_id));
      const { data: dupeTc } = await admin
        .from("trip_clients").select("id, trip_id").in("client_id", duplicate_ids);
      const toDelete: string[] = [];
      const toMove: string[] = [];
      for (const r of (dupeTc || []) as any[]) {
        if (primaryTrips.has(r.trip_id)) toDelete.push(r.id);
        else { toMove.push(r.id); primaryTrips.add(r.trip_id); }
      }
      if (toDelete.length) await admin.from("trip_clients").delete().in("id", toDelete);
      if (toMove.length) await admin.from("trip_clients").update({ client_id: primary_id }).in("id", toMove);
    }

    // flow_enrollments (entity_id where entity_type='contact')
    try {
      await admin
        .from("flow_enrollments")
        .update({ entity_id: primary_id })
        .eq("entity_type", "contact")
        .in("entity_id", duplicate_ids);
    } catch (e) {
      console.warn("merge-contacts: flow_enrollments update skipped", e);
    }

    // 3) Apply merged field updates to the primary.
    const { error: updErr } = await admin
      .from("clients")
      .update(updates)
      .eq("id", primary_id);
    if (updErr) throw updErr;

    // 4) Delete duplicate contacts (cascades clean residual rows).
    const { error: delErr } = await admin
      .from("clients")
      .delete()
      .in("id", duplicate_ids);
    if (delErr) throw delErr;

    return new Response(
      JSON.stringify({ success: true, primary_id, merged_count: duplicate_ids.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("merge-contacts error:", err);
    return new Response(JSON.stringify({ error: err?.message || "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
