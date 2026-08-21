// Admin actions for the Xero connection: choose organisation, change sync settings, disconnect.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { adminClient, corsHeaders, json } from "../_shared/xero.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Unauthorized");

    const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await anon.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { data: role } = await anon
      .from("user_roles").select("org_id").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!role?.org_id) throw new Error("Admin access required");
    const orgId = role.org_id;

    const supabase = adminClient();
    const { action, tenant_id, sync_mode, push_expenses } = await req.json();

    if (action === "status") {
      const { data } = await supabase
        .from("org_xero_connections")
        .select("tenant_id, tenant_name, base_currency, available_tenants, sync_mode, push_expenses, status, last_error, last_sync_at, connected_email")
        .eq("org_id", orgId)
        .maybeSingle();
      return json({ connected: !!data, connection: data ?? null });
    }

    if (action === "set_tenant") {
      const { data: conn } = await supabase
        .from("org_xero_connections").select("available_tenants").eq("org_id", orgId).maybeSingle();
      const match = (conn?.available_tenants as any[] | null)?.find((t) => t.tenantId === tenant_id);
      if (!match) throw new Error("That Xero organisation is not available on this connection");

      await supabase.from("org_xero_connections")
        .update({ tenant_id: match.tenantId, tenant_name: match.tenantName })
        .eq("org_id", orgId);
      return json({ success: true });
    }

    if (action === "set_settings") {
      const update: Record<string, unknown> = {};
      if (sync_mode) {
        if (!["auto", "approval", "manual"].includes(sync_mode)) throw new Error("Invalid sync mode");
        update.sync_mode = sync_mode;
      }
      if (typeof push_expenses === "boolean") update.push_expenses = push_expenses;
      if (Object.keys(update).length === 0) throw new Error("Nothing to update");

      await supabase.from("org_xero_connections").update(update).eq("org_id", orgId);
      return json({ success: true });
    }

    if (action === "disconnect") {
      await supabase.from("org_xero_connections").delete().eq("org_id", orgId);
      await supabase.from("org_xero_accounts").delete().eq("org_id", orgId);
      await supabase.from("xero_pending_syncs").delete().eq("org_id", orgId).eq("status", "pending");
      return json({ success: true });
    }

    throw new Error("Invalid action");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return json({ error: message }, 400);
  }
});
