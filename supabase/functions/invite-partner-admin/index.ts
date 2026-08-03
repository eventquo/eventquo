import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace("Bearer ", "");
    if (!jwt) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Verify caller
    const { data: userRes, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userRes.user) return json({ error: "Unauthorized" }, 401);
    const callerId = userRes.user.id;

    const body = await req.json().catch(() => ({}));
    const partnerId = String(body.partner_id || "").trim();
    const rawEmail = String(body.email || "").trim().toLowerCase();
    const fullName = body.full_name ? String(body.full_name).trim() : null;
    if (!partnerId || !rawEmail || !rawEmail.includes("@")) {
      return json({ error: "partner_id and valid email required" }, 400);
    }

    // Authorization: super admin OR existing partner admin of this partner
    const { data: isSuper } = await admin.rpc("is_super_admin");
    let allowed = !!isSuper;
    if (!allowed) {
      const { data: link } = await admin
        .from("partner_users")
        .select("id")
        .eq("partner_id", partnerId)
        .eq("user_id", callerId)
        .maybeSingle();
      allowed = !!link;
    }
    if (!allowed) return json({ error: "Forbidden" }, 403);

    // Find or create auth user
    let userId: string | null = null;
    const redirectTo = `${APP_URL}/partner`;

    // Try invite first — works when user doesn't exist
    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
      rawEmail,
      { redirectTo, data: fullName ? { full_name: fullName } : undefined },
    );

    if (invited?.user) {
      userId = invited.user.id;
    } else {
      // User likely already exists — look them up
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const found = list?.users?.find((u) => (u.email || "").toLowerCase() === rawEmail);
      if (found) {
        userId = found.id;
        // Send magic link so they can log in to the partner portal
        await admin.auth.admin.generateLink({
          type: "magiclink",
          email: rawEmail,
          options: { redirectTo },
        }).catch(() => {});
      } else if (inviteErr) {
        return json({ error: inviteErr.message }, 400);
      }
    }

    if (!userId) return json({ error: "Could not create or find user" }, 500);

    const { error: linkErr } = await admin.from("partner_users").upsert(
      { partner_id: partnerId, user_id: userId, email: rawEmail, full_name: fullName },
      { onConflict: "partner_id,user_id" },
    );
    if (linkErr) return json({ error: linkErr.message }, 400);

    return json({ success: true, user_id: userId, email: rawEmail });
  } catch (e) {
    return json({ error: (e as Error).message || "Unexpected error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
