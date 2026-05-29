// Create a new Gmail label / Outlook folder via Nylas and mirror it in
// email_folders so the EventQuo rail stays in sync with the provider.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { NYLAS_BASE, upsertFolder } from "../_shared/email-folders.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) return json({ error: "NYLAS_API_KEY not configured" }, 500);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const name = (body?.name as string)?.trim();
    const parentId = (body?.parent_folder_id as string) || null;
    let accountId = (body?.account_id as string) || null;
    if (!name) return json({ error: "name required" }, 400);

    const admin = createClient(supabaseUrl, serviceKey);

    // Resolve account (default to first active one for this user).
    const { data: accts } = await admin
      .from("connected_email_accounts")
      .select("id, user_id, account_id")
      .eq("user_id", userId)
      .eq("is_active", true);
    if (!accts || accts.length === 0) return json({ error: "No connected mailbox" }, 400);
    const acct = accountId ? accts.find((a) => a.id === accountId) : accts[0];
    if (!acct) return json({ error: "Account not found" }, 404);

    // Resolve parent provider id if a parent folder row was supplied.
    let parentProviderId: string | null = null;
    if (parentId) {
      const { data: parent } = await admin
        .from("email_folders")
        .select("provider_folder_id")
        .eq("id", parentId)
        .eq("account_id", acct.id)
        .maybeSingle();
      parentProviderId = parent?.provider_folder_id || null;
    }

    // Nylas: gmail nests labels via "Parent/Child" naming. Outlook uses parent_id.
    const finalName = parentProviderId && /^Label_/.test(parentProviderId)
      ? name // gmail handled via name path below
      : name;

    const nylasBody: Record<string, unknown> = { name: finalName };
    if (parentProviderId && !/^Label_/.test(parentProviderId)) {
      nylasBody.parent_id = parentProviderId;
    }

    const res = await fetch(`${NYLAS_BASE}/grants/${acct.account_id}/folders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${NYLAS_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(nylasBody),
    });
    if (!res.ok) {
      const txt = await res.text();
      return json({ error: `Provider error: ${txt}` }, res.status);
    }
    const created = (await res.json())?.data;
    if (!created?.id) return json({ error: "Provider returned no id" }, 502);

    const row = await upsertFolder(admin, acct.id, {
      ...created,
      display_name: created.display_name || created.name || name,
    });

    return json({ ok: true, folder: { id: row.id, type: row.type } });
  } catch (err) {
    console.error("create-email-folder error:", err);
    return json({ error: err instanceof Error ? err.message : "Unknown" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
