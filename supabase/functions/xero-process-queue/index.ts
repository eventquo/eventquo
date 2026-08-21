// Scheduled job: pushes approved Xero queue items for every connected organization.
import { adminClient, corsHeaders, json } from "../_shared/xero.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = adminClient();
  try {
    const { data: orgs } = await supabase
      .from("xero_pending_syncs")
      .select("org_id")
      .eq("status", "approved")
      .lt("attempts", 5);

    const uniqueOrgs = [...new Set((orgs || []).map((o: any) => o.org_id))];
    const results: any[] = [];

    for (const orgId of uniqueOrgs) {
      const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/xero-sync-push`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({ org_id: orgId, internal: true, limit: 50 }),
      });
      results.push({ org_id: orgId, ok: res.ok });
    }

    return json({ organizations: uniqueOrgs.length, results });
  } catch (err) {
    console.error("xero-process-queue error:", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
