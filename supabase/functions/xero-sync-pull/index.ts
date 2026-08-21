// Pulls reference data (accounts, tax rates), supplier bills and invoice payment status from Xero.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { adminClient, corsHeaders, getLiveConnection, json, logSync, xeroFetch } from "../_shared/xero.ts";

async function resolveOrg(req: Request, body: any): Promise<string> {
  if (body?.internal && req.headers.get("Authorization")?.includes(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)) {
    if (!body.org_id) throw new Error("org_id required");
    return body.org_id;
  }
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
  return role.org_id;
}

/** Cache the chart of accounts + tax rates so the mapping UI can offer real choices. */
async function pullReference(supabase: any, conn: any, orgId: string) {
  const [accounts, taxRates, orgInfo] = await Promise.all([
    xeroFetch(conn, "/Accounts"),
    xeroFetch(conn, "/TaxRates"),
    xeroFetch(conn, "/Organisation").catch(() => null),
  ]);

  await supabase.from("org_xero_accounts").delete().eq("org_id", orgId);

  const rows = [
    ...(accounts?.Accounts || [])
      .filter((a: any) => a.Status === "ACTIVE")
      .map((a: any) => ({
        org_id: orgId,
        kind: "account",
        code: a.Code || null,
        name: a.Name,
        account_type: a.Type || null,
        tax_type: a.TaxType || null,
        xero_id: a.AccountID || null,
      })),
    ...(taxRates?.TaxRates || [])
      .filter((t: any) => t.Status === "ACTIVE")
      .map((t: any) => ({
        org_id: orgId,
        kind: "tax_rate",
        code: t.TaxType,
        name: t.Name,
        rate: t.EffectiveRate ?? t.DisplayTaxRate ?? null,
        tax_type: t.TaxType,
      })),
  ];
  if (rows.length) await supabase.from("org_xero_accounts").insert(rows);

  const currency = orgInfo?.Organisations?.[0]?.BaseCurrency || null;
  const name = orgInfo?.Organisations?.[0]?.Name || null;
  await supabase.from("org_xero_connections")
    .update({ base_currency: currency, ...(name ? { tenant_name: name } : {}) })
    .eq("org_id", orgId);

  return { accounts: rows.filter((r) => r.kind === "account").length, tax_rates: rows.filter((r) => r.kind === "tax_rate").length };
}

/** Import Xero supplier bills + spend money transactions as EventQuo expenses. */
async function pullBills(supabase: any, conn: any, orgId: string, since: string | null, createdBy: string | null) {
  if (!createdBy) throw new Error("Cannot import expenses without a connected user.");

  const headers = since ? { "If-Modified-Since": new Date(since).toUTCString() } : undefined;
  const bills = await xeroFetch(conn, `/Invoices?where=${encodeURIComponent('Type=="ACCPAY"')}&page=1`, { headers });

  const { data: mappingRows } = await supabase
    .from("org_xero_mappings").select("local_id, xero_value").eq("org_id", orgId).eq("mapping_type", "expense_category");
  const byXero = new Map((mappingRows || []).map((m: any) => [m.xero_value, m.local_id]));

  let imported = 0;
  for (const bill of bills?.Invoices || []) {
    if (bill.Status === "DELETED" || bill.Status === "VOIDED" || bill.Status === "DRAFT") continue;

    const { data: existing } = await supabase
      .from("expenses").select("id").eq("org_id", orgId).eq("xero_id", bill.InvoiceID).maybeSingle();

    const accountCode = bill.LineItems?.[0]?.AccountCode;
    const row = {
      org_id: orgId,
      created_by: createdBy,
      amount: Number(bill.Total || 0),
      tax_amount: Number(bill.TotalTax || 0),
      currency: bill.CurrencyCode || "CAD",
      description: bill.LineItems?.[0]?.Description || bill.Reference || `Xero bill ${bill.InvoiceNumber || ""}`.trim(),
      vendor_name: bill.Contact?.Name || null,
      expense_date: (bill.DateString || bill.Date || new Date().toISOString()).slice(0, 10),
      category_id: (accountCode && byXero.get(accountCode)) || null,
      xero_id: bill.InvoiceID,
      xero_source: "xero",
    };

    if (existing) {
      await supabase.from("expenses").update(row).eq("id", existing.id);
    } else {
      await supabase.from("expenses").insert(row);
      imported++;
    }
  }

  await logSync(supabase, orgId, {
    entity_type: "expense", direction: "pull", status: "success", message: `${imported} new bill(s) imported`,
  });
  return { imported };
}

/** Reflect Xero-side payments back onto EventQuo invoices. */
async function pullInvoiceStatus(supabase: any, conn: any, orgId: string) {
  const { data: pending } = await supabase
    .from("payments")
    .select("id, xero_invoice_id, status, clients!inner(org_id)")
    .eq("clients.org_id", orgId)
    .not("xero_invoice_id", "is", null)
    .neq("status", "paid")
    .limit(100);

  let updated = 0;
  for (const p of pending || []) {
    try {
      const res = await xeroFetch(conn, `/Invoices/${p.xero_invoice_id}`);
      const inv = res?.Invoices?.[0];
      if (inv?.Status === "PAID" || Number(inv?.AmountDue) === 0) {
        await supabase.from("payments").update({ status: "paid" }).eq("id", p.id);
        updated++;
      }
    } catch (_e) { /* skip individual failures */ }
  }
  return { marked_paid: updated };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = adminClient();
  try {
    const body = await req.json().catch(() => ({}));
    const orgId = await resolveOrg(req, body);
    const conn = await getLiveConnection(supabase, orgId);
    const scope = body.scope || "all";

    const result: Record<string, unknown> = {};
    if (scope === "reference" || scope === "all") {
      result.reference = await pullReference(supabase, conn, orgId);
    }
    if (scope === "bills" || scope === "all") {
      const { data: full } = await supabase
        .from("org_xero_connections").select("connected_by").eq("org_id", orgId).maybeSingle();
      result.bills = await pullBills(supabase, conn, orgId, conn.last_pull_cursor, full?.connected_by || null);
    }
    if (scope === "invoices" || scope === "all") {
      result.invoices = await pullInvoiceStatus(supabase, conn, orgId);
    }

    await supabase.from("org_xero_connections").update({
      last_sync_at: new Date().toISOString(),
      last_pull_cursor: new Date().toISOString(),
      last_error: null,
    }).eq("org_id", orgId);

    return json({ success: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("xero-sync-pull error:", message);
    return json({ error: message }, 400);
  }
});
