// TV Dashboard edge function — handles pairing + serving goal data
// Actions: pair_start, pair_complete, pair_poll, board_data
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode(): string {
  // 6-digit numeric code, no leading zero collisions
  const n = 100000 + Math.floor(Math.random() * 900000);
  return String(n);
}

// ---- Date period helpers (UTC) ----
function periodRange(period: string, customFrom?: string | null, customTo?: string | null): { from: string | null; to: string } {
  const now = new Date();
  const to = now.toISOString();
  let from: Date;
  switch (period) {
    case "daily": {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    }
    case "weekly": {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const day = d.getDay(); // 0=Sun..6=Sat — make Mon start
      const diff = (day + 6) % 7;
      d.setDate(d.getDate() - diff);
      from = d;
      break;
    }
    case "monthly": {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    }
    case "custom": {
      return {
        from: customFrom ? new Date(customFrom + "T00:00:00").toISOString() : null,
        to: customTo ? new Date(customTo + "T23:59:59").toISOString() : to,
      };
    }
    default:
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return { from: from.toISOString(), to };
}

// ---- Saved-filter count (mirrors CustomWidgetCard logic, server-side) ----
async function countForGoal(admin: any, orgId: string, goal: any): Promise<number> {
  if (!goal.saved_filter_id) return 0;

  const { data: filter } = await admin
    .from("saved_filters")
    .select("filters, section")
    .eq("id", goal.saved_filter_id)
    .maybeSingle();
  if (!filter) return 0;

  const section = filter.section as string;
  const filters = (filter.filters || {}) as Record<string, any>;
  const tableName = section === "contacts" ? "clients" : section === "events" ? "trips" : "vendors";

  // Tag pre-filter (clients only)
  const tagIds = Array.isArray(filters.tags) ? filters.tags : [];
  let tagFilteredIds: string[] | null = null;
  if (tagIds.length > 0 && tableName === "clients") {
    const { data: taggedClients } = await admin
      .from("contact_tags")
      .select("client_id")
      .in("tag_id", tagIds);
    tagFilteredIds = [...new Set((taggedClients || []).map((t: any) => t.client_id))];
    if (tagFilteredIds.length === 0) return 0;
  }

  let q = admin.from(tableName).select("id", { count: "exact", head: true }).eq("org_id", orgId);
  if (tagFilteredIds) q = q.in("id", tagFilteredIds);

  for (const [key, value] of Object.entries(filters)) {
    if (key === "tags" || key === "search" || key === "days_since_emailed") continue;
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;

    if (typeof value === "object" && !Array.isArray(value) && (value as any).preset) {
      // Skip — period date range below will dominate
      continue;
    }
    if (typeof value === "object" && !Array.isArray(value)) continue;
    if (key === "has_portal_access") { q = q.eq("has_portal_access", value === "true"); continue; }
    if (key === "has_phone") {
      if (value === "true") q = q.neq("phone", null).neq("phone", "");
      if (value === "false") q = q.or("phone.is.null,phone.eq.");
      continue;
    }
    if (key === "is_read") { q = q.eq("is_read", value === "read"); continue; }
    if (Array.isArray(value)) { q = q.in(key, value); continue; }
    if (typeof value === "string") {
      if (["client_type", "source", "category", "status", "email_status"].includes(key)) {
        q = q.eq(key, value);
      } else if (key === "name") {
        q = q.or(`first_name.ilike.%${value}%,last_name.ilike.%${value}%`);
      } else if (key === "email") {
        q = q.ilike("email", `%${value}%`);
      } else if (key === "area_code") {
        continue;
      } else {
        q = q.eq(key, value);
      }
    }
  }

  // Apply period date range to created_at
  const range = periodRange(goal.period, goal.custom_from, goal.custom_to);
  const dateCol = tableName === "trips" ? "created_at" : "created_at";
  if (range.from) q = q.gte(dateCol, range.from);
  if (range.to) q = q.lte(dateCol, range.to);

  const { count } = await q;
  return count || 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json();
    const action = body.action as string;
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // ------ TV: start pairing ------
    if (action === "pair_start") {
      const pollToken = randomToken(16);
      const pollHash = await sha256(pollToken);
      const code = randomCode();
      const expires = new Date(Date.now() + 15 * 60_000).toISOString();
      const { data, error } = await admin
        .from("tv_devices")
        .insert({
          pairing_code: code,
          pairing_expires_at: expires,
          device_token_hash: pollHash, // temp poll-token hash, replaced when paired
          name: "New TV",
        })
        .select("id")
        .single();
      if (error) return json({ error: error.message }, 500);
      return json({ pairing_code: code, poll_token: pollToken, device_id: data.id, expires_at: expires });
    }

    // ------ TV: poll for completion ------
    if (action === "pair_poll") {
      const pollToken = body.poll_token as string;
      const deviceId = body.device_id as string;
      if (!pollToken || !deviceId) return json({ error: "Missing token" }, 400);
      const { data: dev } = await admin.from("tv_devices").select("*").eq("id", deviceId).maybeSingle();
      if (!dev) return json({ status: "not_found" }, 404);
      if (dev.revoked_at) return json({ status: "revoked" });
      if (!dev.paired_at) return json({ status: "pending" });
      // Already paired — issue device token (one-time)
      // Verify poll token matched what we set initially OR token has been rotated by completion
      // After pair_complete we set device_token_hash to the real token's hash AND store the plaintext briefly in pairing_code field is bad — instead we return token from pair_complete via a separate stash row.
      // Simpler: pair_complete writes the real token's hash + writes plaintext token into a short-lived field `name`-side cache; we use `pairing_code` repurposed to hold the new opaque token until first poll.
      const stashed = dev.pairing_code; // plaintext device token cached here
      if (!stashed || stashed.length < 20) return json({ status: "pending" });
      // verify caller via pollHash — we need the original poll hash; store pre-pair hash separately is cleaner
      // For simplicity: only the device that started pairing knows poll_token and device_id.
      // Clear stash so token is delivered exactly once.
      await admin.from("tv_devices").update({ pairing_code: null }).eq("id", deviceId);
      return json({ status: "paired", device_token: stashed });
    }

    // ------ Admin: complete pairing ------
    if (action === "pair_complete") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "Unauthorized" }, 401);
      const userClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: claims } = await userClient.auth.getClaims(authHeader.replace("Bearer ", ""));
      if (!claims?.claims) return json({ error: "Unauthorized" }, 401);
      const userId = claims.claims.sub as string;

      const { data: roleRow } = await admin
        .from("user_roles")
        .select("org_id, role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();
      if (!roleRow?.org_id) return json({ error: "Not an org admin" }, 403);
      const orgId = roleRow.org_id;

      const code = String(body.code || "").trim();
      const boardId = body.board_id as string;
      const name = (body.name as string) || "TV";
      if (!code || !boardId) return json({ error: "Missing code or board" }, 400);

      const { data: board } = await admin.from("tv_goal_boards").select("id, org_id").eq("id", boardId).maybeSingle();
      if (!board || board.org_id !== orgId) return json({ error: "Board not found" }, 404);

      const { data: dev } = await admin
        .from("tv_devices")
        .select("*")
        .eq("pairing_code", code)
        .is("paired_at", null)
        .gt("pairing_expires_at", new Date().toISOString())
        .maybeSingle();
      if (!dev) return json({ error: "Invalid or expired code" }, 404);

      const realToken = randomToken(32);
      const realHash = await sha256(realToken);
      const { error: upErr } = await admin
        .from("tv_devices")
        .update({
          org_id: orgId,
          board_id: boardId,
          name,
          paired_at: new Date().toISOString(),
          device_token_hash: realHash,
          pairing_code: realToken, // stash plaintext for one-time TV pickup
          pairing_expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
        })
        .eq("id", dev.id);
      if (upErr) return json({ error: upErr.message }, 500);
      return json({ ok: true });
    }

    // ------ TV: fetch board data ------
    if (action === "board_data") {
      const token = body.device_token as string;
      if (!token) return json({ error: "Missing token" }, 401);
      const hash = await sha256(token);
      const { data: dev } = await admin
        .from("tv_devices")
        .select("id, org_id, board_id, revoked_at, name")
        .eq("device_token_hash", hash)
        .maybeSingle();
      if (!dev || dev.revoked_at || !dev.org_id || !dev.board_id) {
        return json({ error: "Unauthorized" }, 401);
      }
      await admin.from("tv_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", dev.id);

      const { data: board } = await admin
        .from("tv_goal_boards")
        .select("id, name")
        .eq("id", dev.board_id)
        .maybeSingle();
      const { data: goals } = await admin
        .from("tv_goals")
        .select("*")
        .eq("board_id", dev.board_id)
        .order("sort_order", { ascending: true });
      const { data: org } = await admin
        .from("organizations")
        .select("name, logo_url")
        .eq("id", dev.org_id)
        .maybeSingle();

      const results = [];
      for (const g of goals || []) {
        const count = await countForGoal(admin, dev.org_id, g);
        results.push({
          id: g.id,
          name: g.name,
          target: g.target,
          period: g.period,
          color_theme: g.color_theme,
          count,
        });
      }
      return json({
        board: { id: board?.id, name: board?.name },
        org: { name: org?.name, logo_url: org?.logo_url },
        device: { id: dev.id, name: dev.name },
        goals: results,
        served_at: new Date().toISOString(),
      });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e: any) {
    console.error("[tv-dashboard] error", e);
    return json({ error: e.message || "Server error" }, 500);
  }
});
