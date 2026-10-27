// AppSumo Licensing v2 webhook receiver.
// Handles purchase / activate / upgrade / downgrade / migrate / deactivate.
// Always echoes { event, success: true } with HTTP 200 as AppSumo requires.
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { applyLicenseToOrg } from "../_shared/appsumo.ts";

const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
const enc = new TextEncoder();

async function hmacHex(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method === "GET") return new Response(JSON.stringify({ ok: true }), { headers });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers });

  const raw = await req.text();
  let body: any = {};
  try {
    const ct = req.headers.get("content-type") || "";
    body = ct.includes("application/x-www-form-urlencoded")
      ? Object.fromEntries(new URLSearchParams(raw))
      : JSON.parse(raw || "{}");
  } catch {
    return new Response(JSON.stringify({ success: false, error: "Invalid body" }), { status: 400, headers });
  }

  const event = String(body.event || "");
  const ok = () => new Response(JSON.stringify({ event, success: true }), { status: 200, headers });

  // Validation / test pings: acknowledge without touching data.
  if (body.test === true || body.test === "true") return ok();

  // Verify signature when present (AppSumo signs timestamp + raw body with the API key).
  const apiKey = Deno.env.get("APPSUMO_API_KEY");
  const sig = req.headers.get("x-appsumo-signature");
  const ts = req.headers.get("x-appsumo-timestamp");
  if (apiKey && sig && ts) {
    const expected = await hmacHex(apiKey, ts + raw);
    if (!safeEq(expected, sig.toLowerCase())) {
      console.error("AppSumo signature mismatch");
      return new Response(JSON.stringify({ event, success: false, error: "Invalid signature" }), { status: 401, headers });
    }
  } else if (apiKey) {
    console.error("AppSumo request missing signature headers");
    return new Response(JSON.stringify({ event, success: false, error: "Missing signature" }), { status: 401, headers });
  }

  const licenseKey = String(body.license_key || "");
  if (!UUID.test(licenseKey)) {
    return new Response(JSON.stringify({ event, success: false, error: "Invalid license_key" }), { status: 400, headers });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const tier = Number(body.tier) || 1;
  const prevKey = body.prev_license_key && UUID.test(String(body.prev_license_key)) ? String(body.prev_license_key) : null;
  const parentKey = body.parent_license_key && UUID.test(String(body.parent_license_key)) ? String(body.parent_license_key) : null;
  const createdAt = Number(body.created_at);

  try {
    const { data: existing } = await admin.from("appsumo_licenses").select("*").eq("license_key", licenseKey).maybeSingle();

    const base: any = {
      license_key: licenseKey,
      tier,
      last_event: event,
      extra: body.extra && typeof body.extra === "object" ? body.extra : {},
      partner_plan_name: body.partner_plan_name ?? existing?.partner_plan_name ?? null,
      unit_quantity: body.unit_quantity != null ? Number(body.unit_quantity) : existing?.unit_quantity ?? null,
      parent_license_key: parentKey ?? existing?.parent_license_key ?? null,
      appsumo_created_at: createdAt
        ? new Date(createdAt > 1e12 ? createdAt : createdAt * 1000).toISOString()
        : existing?.appsumo_created_at ?? null,
    };

    switch (event) {
      case "purchase": {
        await admin.from("appsumo_licenses").upsert({ ...base, status: existing?.status ?? "inactive", org_id: existing?.org_id ?? null }, { onConflict: "license_key" });
        break;
      }
      case "activate": {
        await admin.from("appsumo_licenses").upsert({ ...base, status: "active", org_id: existing?.org_id ?? null }, { onConflict: "license_key" });
        if (existing?.org_id && !base.parent_license_key) await applyLicenseToOrg(admin, existing.org_id, tier, true);
        break;
      }
      case "upgrade":
      case "downgrade": {
        let orgId = existing?.org_id ?? null;
        if (prevKey) {
          const { data: prev } = await admin.from("appsumo_licenses").select("*").eq("license_key", prevKey).maybeSingle();
          orgId = orgId ?? prev?.org_id ?? null;
          if (prev) await admin.from("appsumo_licenses").update({ status: "deactivated", last_event: event }).eq("license_key", prevKey);
        }
        await admin.from("appsumo_licenses").upsert({ ...base, prev_license_key: prevKey, status: "active", org_id: orgId }, { onConflict: "license_key" });
        if (orgId) await applyLicenseToOrg(admin, orgId, tier, true);
        break;
      }
      case "migrate": {
        await admin.from("appsumo_licenses").upsert({ ...base, status: existing?.status ?? "active", org_id: existing?.org_id ?? null }, { onConflict: "license_key" });
        break;
      }
      case "deactivate": {
        await admin.from("appsumo_licenses").upsert({ ...base, tier: existing?.tier ?? tier, status: "deactivated", org_id: existing?.org_id ?? null }, { onConflict: "license_key" });
        // Upgrade/downgrade also deactivates the old key — the new key keeps the org active.
        if (existing?.org_id && !base.parent_license_key) await applyLicenseToOrg(admin, existing.org_id, null, false);
        break;
      }
      default:
        console.log("Unhandled AppSumo event", event);
    }
    return ok();
  } catch (e) {
    console.error("appsumo-webhook error", e);
    return new Response(JSON.stringify({ event, success: false, error: "Internal error" }), { status: 500, headers });
  }
});
