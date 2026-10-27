// White Glove Onboarding: submit alerts, super-admin imports, completion emails.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enqueueManagedEmail } from "../_shared/enqueue-managed-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ALERT_TO = "hello@eventquo.com";
const APP_URL = (Deno.env.get("APP_URL") || "https://app.eventquo.com").replace(/\/+$/, "");
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : v == null ? null : String(v).trim().slice(0, max)) || null;
const VALID_STATUS = ["draft", "published", "editing", "complete", "inquiry", "booking", "booked", "cancelled", "lost"];

const wrap = (title: string, body: string, cta?: { href: string; label: string }) => `<div style="font-family:Arial,sans-serif;color:#131919;background:#faf7f4;padding:24px;">
<div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2dad4;border-radius:12px;padding:24px;">
<h2 style="margin:0 0 12px;font-size:18px;">${title}</h2>${body}
${cta ? `<p style="margin:20px 0 0;"><a href="${cta.href}" style="background:#131919;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">${cta.label}</a></p>` : ""}
</div></div>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user } } = await admin.auth.getUser(auth.replace("Bearer ", ""));
    if (!user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const requestId = typeof body?.request_id === "string" ? body.request_id : null;
    if (!requestId) return json({ error: "request_id required" }, 400);

    const { data: reqRow } = await admin.from("white_glove_requests").select("*").eq("id", requestId).maybeSingle();
    if (!reqRow) return json({ error: "Not found" }, 404);
    const { data: org } = await admin.from("organizations").select("id, name, contact_email").eq("id", reqRow.org_id).maybeSingle();

    const { data: isSA } = await admin.from("user_roles").select("id").eq("user_id", user.id).eq("role", "super_admin").limit(1).maybeSingle();

    if (action === "submitted") {
      const { data: ok } = await admin.rpc("user_is_admin_of_org", { _user_id: user.id, _org_id: reqRow.org_id });
      if (!ok && !isSA) return json({ error: "Forbidden" }, 403);
      const files = Array.isArray(reqRow.files) ? reqRow.files : [];
      await enqueueManagedEmail(admin, {
        fromName: "EventQuo", to: ALERT_TO, label: "white-glove-submitted",
        subject: `🧤 White Glove data received: ${org?.name || "Account"}`,
        html: wrap("New White Glove onboarding submission", `
<p><strong>${esc(org?.name)}</strong> sent their data from <strong>${esc(reqRow.source_system)}</strong>.</p>
<p>Includes: ${esc((reqRow.data_types || []).join(", ") || "—")}<br/>Files: ${files.length}${reqRow.wants_us_to_export ? "<br/><strong>They want us to do the export for them.</strong>" : ""}</p>
${reqRow.notes ? `<p style="white-space:pre-wrap;color:#555;">${esc(reqRow.notes)}</p>` : ""}`,
          { href: `${APP_URL}/super-admin/white-glove`, label: "Open White Glove Queue" }),
      });
      return json({ ok: true });
    }

    if (!isSA) return json({ error: "Forbidden" }, 403);
    const orgId = reqRow.org_id;

    if (action === "import") {
      const kind = body?.kind;
      const rows: any[] = Array.isArray(body?.rows) ? body.rows.slice(0, 5000) : [];
      if (!["contacts", "companies", "events"].includes(kind)) return json({ error: "Invalid kind" }, 400);
      let created = 0, skipped = 0, failed = 0;

      if (kind === "companies") {
        const { data: existing } = await admin.from("vendors").select("name").eq("org_id", orgId).limit(10000);
        const seen = new Set((existing || []).map((v: any) => String(v.name).toLowerCase()));
        const inserts = rows.map((r) => ({
          org_id: orgId, name: str(r.name, 200), email: str(r.email)?.toLowerCase() || null, phone: str(r.phone, 50),
          website: str(r.website), category: str(r.category, 100), address: str(r.address), notes: str(r.notes, 5000), lead_source: "White Glove Import",
        })).filter((r) => { if (!r.name || seen.has(r.name.toLowerCase())) { skipped++; return false; } seen.add(r.name.toLowerCase()); return true; });
        for (let i = 0; i < inserts.length; i += 200) {
          const { error } = await admin.from("vendors").insert(inserts.slice(i, i + 200));
          if (error) { console.error(error); failed += inserts.slice(i, i + 200).length; } else created += inserts.slice(i, i + 200).length;
        }
      } else {
        // contacts + events share client matching by email/name
        const { data: existing } = await admin.from("clients").select("id, email, first_name, last_name").eq("org_id", orgId).limit(20000);
        const byEmail = new Map<string, string>(); const byName = new Map<string, string>();
        (existing || []).forEach((c: any) => {
          if (c.email) byEmail.set(c.email.toLowerCase(), c.id);
          byName.set(`${c.first_name} ${c.last_name || ""}`.trim().toLowerCase(), c.id);
        });
        const ensureClient = async (r: any): Promise<{ id: string | null; isNew: boolean }> => {
          let first = str(r.first_name, 100), last = str(r.last_name, 100);
          if (!first && r.full_name) { const parts = String(r.full_name).trim().split(/\s+/); first = parts.shift() || null; last = parts.join(" ") || null; }
          const email = str(r.email)?.toLowerCase() || null;
          if (email && byEmail.has(email)) return { id: byEmail.get(email)!, isNew: false };
          const nameKey = `${first || ""} ${last || ""}`.trim().toLowerCase();
          if (!email && nameKey && byName.has(nameKey)) return { id: byName.get(nameKey)!, isNew: false };
          if (!first && !email) return { id: null, isNew: false };
          const { data, error } = await admin.from("clients").insert({
            org_id: orgId, first_name: first || email!.split("@")[0], last_name: last, email, phone: str(r.phone, 50),
            company_name: str(r.company_name, 200), address: str(r.address), notes: str(r.notes, 5000), source: "White Glove Import",
            client_type: str(r.client_type, 50) || "lead",
          }).select("id").single();
          if (error || !data) { console.error(error); return { id: null, isNew: false }; }
          if (email) byEmail.set(email, data.id); if (nameKey) byName.set(nameKey, data.id);
          return { id: data.id, isNew: true };
        };
        const toDate = (v: unknown) => { const s = str(v, 50); if (!s) return null; const d = new Date(s); return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };
        for (const r of rows) {
          try {
            const c = await ensureClient(r);
            if (!c.id) { skipped++; continue; }
            if (kind === "contacts") { c.isNew ? created++ : skipped++; continue; }
            const name = str(r.event_name, 200) || `${str(r.first_name, 100) || str(r.full_name, 100) || "Client"} Event`;
            const st = String(r.status || "").toLowerCase();
            const { error } = await admin.from("trips").insert({
              org_id: orgId, client_id: c.id, name, start_date: toDate(r.event_date), end_date: toDate(r.end_date) || toDate(r.event_date),
              destination: str(r.venue, 300), notes: str(r.event_notes ?? r.notes, 5000),
              budget: r.budget ? Number(String(r.budget).replace(/[^0-9.]/g, "")) || null : null,
              status: VALID_STATUS.includes(st) ? st : "inquiry",
            });
            if (error) { console.error(error); failed++; } else created++;
          } catch (e) { console.error(e); failed++; }
        }
      }
      const summary = { ...(reqRow.import_summary || {}), [kind]: { created, skipped, failed, at: new Date().toISOString() } };
      await admin.from("white_glove_requests").update({ import_summary: summary, status: reqRow.status === "new" ? "in_progress" : reqRow.status }).eq("id", requestId);
      return json({ created, skipped, failed });
    }

    if (action === "complete") {
      await admin.from("white_glove_requests").update({ status: "complete", completed_at: new Date().toISOString() }).eq("id", requestId);
      let to = org?.contact_email || null;
      if (reqRow.submitted_by) {
        const { data: p } = await admin.from("profiles").select("email").eq("id", reqRow.submitted_by).maybeSingle();
        to = p?.email || to;
      }
      if (to) {
        await enqueueManagedEmail(admin, {
          fromName: "EventQuo", to, label: "white-glove-complete",
          subject: "Your EventQuo migration is complete 🎉",
          html: wrap("Your data is ready in EventQuo", `<p>Great news — our team has finished moving your data into EventQuo. Log in to see your contacts, companies and events.</p>`,
            { href: `${APP_URL}/admin`, label: "Open EventQuo" }),
        });
      }
      return json({ ok: true, emailed: !!to });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Failed" }, 500);
  }
});
