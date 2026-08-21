// Pushes EventQuo contacts, invoices and payments into Xero.
// Callable by an org admin (manual sync) or internally by the queue processor / triggers.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import {
  adminClient,
  corsHeaders,
  getLiveConnection,
  getMappings,
  json,
  logSync,
  xeroFetch,
  XeroApiError,
} from "../_shared/xero.ts";

interface PushResult {
  entity_type: string;
  entity_id: string;
  status: "synced" | "skipped" | "error";
  xero_id?: string | null;
  message?: string;
}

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

/** Create or update the Xero contact for a client. */
async function pushContact(supabase: any, conn: any, orgId: string, clientId: string): Promise<string> {
  const { data: client } = await supabase
    .from("clients")
    .select("id, first_name, last_name, email, phone, company_name, address, xero_contact_id, org_id")
    .eq("id", clientId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!client) throw new Error("Client not found in this organization");

  const name = client.company_name?.trim() ||
    [client.first_name, client.last_name].filter(Boolean).join(" ").trim() ||
    client.email;

  const contact: any = {
    Name: name,
    FirstName: client.first_name || undefined,
    LastName: client.last_name || undefined,
    EmailAddress: client.email || undefined,
  };
  if (client.phone) contact.Phones = [{ PhoneType: "DEFAULT", PhoneNumber: client.phone }];
  if (client.address) contact.Addresses = [{ AddressType: "STREET", AddressLine1: client.address }];

  if (client.xero_contact_id) {
    contact.ContactID = client.xero_contact_id;
  } else if (client.email) {
    // Match an existing Xero contact by email before creating a duplicate
    const found = await xeroFetch(conn, `/Contacts?where=${encodeURIComponent(`EmailAddress="${client.email}"`)}`);
    const match = found?.Contacts?.[0];
    if (match) contact.ContactID = match.ContactID;
  }

  const result = await xeroFetch(conn, "/Contacts", {
    method: "POST",
    body: JSON.stringify({ Contacts: [contact] }),
  });
  const xeroId = result?.Contacts?.[0]?.ContactID;
  if (!xeroId) throw new Error("Xero did not return a contact id");

  await supabase.from("clients").update({ xero_contact_id: xeroId }).eq("id", client.id);
  await logSync(supabase, orgId, {
    entity_type: "contact", entity_id: client.id, direction: "push", status: "success", xero_id: xeroId,
  });
  return xeroId;
}

/** Create or update the Xero sales invoice for a payment record, and post its payment when paid. */
async function pushInvoice(supabase: any, conn: any, orgId: string, paymentId: string): Promise<string> {
  const { data: payment } = await supabase
    .from("payments")
    .select("*, clients!inner(id, org_id, email, first_name, last_name, company_name, xero_contact_id)")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment || payment.clients?.org_id !== orgId) throw new Error("Invoice not found in this organization");

  const mappings = await getMappings(supabase, orgId);
  const revenueAccount = mappings.get("revenue");
  if (!revenueAccount) throw new Error("No Xero revenue account mapped yet — set it under the Xero mapping tab.");
  const taxType = mappings.get("tax", "default");

  const contactId = payment.clients.xero_contact_id || await pushContact(supabase, conn, orgId, payment.clients.id);

  const invoice: any = {
    Type: "ACCREC",
    Contact: { ContactID: contactId },
    Date: (payment.created_at || new Date().toISOString()).slice(0, 10),
    DueDate: payment.due_date || undefined,
    Reference: `EventQuo #${String(payment.id).slice(0, 8).toUpperCase()}`,
    Status: "AUTHORISED",
    CurrencyCode: (payment.currency || "CAD").toUpperCase(),
    LineAmountTypes: "Inclusive",
    LineItems: [{
      Description: payment.package_type || "Event services",
      Quantity: 1,
      UnitAmount: Number(payment.amount),
      AccountCode: revenueAccount,
      ...(taxType ? { TaxType: taxType } : {}),
    }],
  };
  if (payment.xero_invoice_id) invoice.InvoiceID = payment.xero_invoice_id;

  const result = await xeroFetch(conn, "/Invoices", {
    method: "POST",
    body: JSON.stringify({ Invoices: [invoice] }),
  });
  const created = result?.Invoices?.[0];
  if (!created?.InvoiceID) throw new Error("Xero did not return an invoice id");

  await supabase.from("payments").update({
    xero_invoice_id: created.InvoiceID,
    xero_invoice_number: created.InvoiceNumber || null,
    xero_synced_at: new Date().toISOString(),
  }).eq("id", payment.id);

  await logSync(supabase, orgId, {
    entity_type: "invoice", entity_id: payment.id, direction: "push", status: "success", xero_id: created.InvoiceID,
  });

  // Paid invoices also get their payment posted to the mapped bank account
  if (payment.status === "paid" && !payment.xero_payment_id) {
    await pushPayment(supabase, conn, orgId, payment.id, created.InvoiceID);
  }
  return created.InvoiceID;
}

async function pushPayment(
  supabase: any, conn: any, orgId: string, paymentId: string, knownInvoiceId?: string,
): Promise<string> {
  const { data: payment } = await supabase
    .from("payments")
    .select("*, clients!inner(org_id)")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment || payment.clients?.org_id !== orgId) throw new Error("Payment not found in this organization");
  if (payment.xero_payment_id) return payment.xero_payment_id;

  const invoiceId = knownInvoiceId || payment.xero_invoice_id ||
    await pushInvoice(supabase, conn, orgId, paymentId);

  const mappings = await getMappings(supabase, orgId);
  // Route to the bank/clearing account mapped for the provider that took the money
  const provider = payment.stripe_session_id?.startsWith("cs_")
    ? "stripe"
    : (payment.stripe_session_id ? "other" : "manual");
  const bankAccount = mappings.get("payment_account", provider) || mappings.get("payment_account");
  if (!bankAccount) throw new Error("No Xero bank account mapped for payments — set it under the Xero mapping tab.");

  const result = await xeroFetch(conn, "/Payments", {
    method: "PUT",
    body: JSON.stringify({
      Payments: [{
        Invoice: { InvoiceID: invoiceId },
        Account: { Code: bankAccount },
        Date: new Date().toISOString().slice(0, 10),
        Amount: Number(payment.amount),
      }],
    }),
  });
  const xeroPaymentId = result?.Payments?.[0]?.PaymentID;
  await supabase.from("payments").update({ xero_payment_id: xeroPaymentId }).eq("id", payment.id);
  await logSync(supabase, orgId, {
    entity_type: "payment", entity_id: payment.id, direction: "push", status: "success", xero_id: xeroPaymentId,
  });
  return xeroPaymentId;
}

/** Optional: push a local expense to Xero as a bill (ACCPAY). */
async function pushExpense(supabase: any, conn: any, orgId: string, expenseId: string): Promise<string> {
  const { data: expense } = await supabase
    .from("expenses").select("*").eq("id", expenseId).eq("org_id", orgId).maybeSingle();
  if (!expense) throw new Error("Expense not found in this organization");
  if (expense.xero_id) return expense.xero_id;

  const mappings = await getMappings(supabase, orgId);
  const account = (expense.category_id && mappings.get("expense_category", expense.category_id)) ||
    mappings.get("expense_category");
  if (!account) throw new Error("No Xero expense account mapped for this category.");

  const result = await xeroFetch(conn, "/Invoices", {
    method: "POST",
    body: JSON.stringify({
      Invoices: [{
        Type: "ACCPAY",
        Contact: { Name: expense.vendor_name || "Supplier" },
        Date: expense.expense_date,
        Status: "AUTHORISED",
        LineAmountTypes: "Inclusive",
        LineItems: [{
          Description: expense.description || "Expense",
          Quantity: 1,
          UnitAmount: Number(expense.amount),
          AccountCode: account,
        }],
      }],
    }),
  });
  const xeroId = result?.Invoices?.[0]?.InvoiceID;
  await supabase.from("expenses").update({ xero_id: xeroId, xero_source: "eventquo" }).eq("id", expense.id);
  await logSync(supabase, orgId, {
    entity_type: "expense", entity_id: expense.id, direction: "push", status: "success", xero_id: xeroId,
  });
  return xeroId;
}

async function pushOne(
  supabase: any, conn: any, orgId: string, entityType: string, entityId: string,
): Promise<PushResult> {
  try {
    let xeroId: string | null = null;
    switch (entityType) {
      case "contact": xeroId = await pushContact(supabase, conn, orgId, entityId); break;
      case "invoice": xeroId = await pushInvoice(supabase, conn, orgId, entityId); break;
      case "payment": xeroId = await pushPayment(supabase, conn, orgId, entityId); break;
      case "expense": xeroId = await pushExpense(supabase, conn, orgId, entityId); break;
      default: throw new Error(`Unsupported entity type: ${entityType}`);
    }
    return { entity_type: entityType, entity_id: entityId, status: "synced", xero_id: xeroId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    await logSync(supabase, orgId, {
      entity_type: entityType, entity_id: entityId, direction: "push", status: "error", message,
    });
    return {
      entity_type: entityType,
      entity_id: entityId,
      status: "error",
      message,
      // 4xx from Xero will not fix itself on retry
      ...(err instanceof XeroApiError && err.status >= 400 && err.status < 500 ? { permanent: true } : {}),
    } as PushResult;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = adminClient();
  try {
    const body = await req.json().catch(() => ({}));
    const orgId = await resolveOrg(req, body);
    const conn = await getLiveConnection(supabase, orgId);

    // Single entity push (manual "Sync to Xero" button or trigger)
    if (body.entity_type && body.entity_id) {
      const result = await pushOne(supabase, conn, orgId, body.entity_type, body.entity_id);
      await supabase.from("org_xero_connections").update({ last_sync_at: new Date().toISOString() }).eq("org_id", orgId);
      return json({ results: [result] }, result.status === "error" ? 400 : 200);
    }

    // Queue processing: everything approved (or auto-approved) and not yet done
    const { data: queue } = await supabase
      .from("xero_pending_syncs")
      .select("*")
      .eq("org_id", orgId)
      .eq("status", "approved")
      .lt("attempts", 5)
      .order("created_at", { ascending: true })
      .limit(body.limit ?? 25);

    const results: PushResult[] = [];
    for (const item of queue || []) {
      const result = await pushOne(supabase, conn, orgId, item.entity_type, item.entity_id);
      results.push(result);
      await supabase.from("xero_pending_syncs").update({
        status: result.status === "synced" ? "synced" : ((result as any).permanent || item.attempts >= 4 ? "failed" : "approved"),
        attempts: item.attempts + 1,
        last_error: result.message || null,
        processed_at: result.status === "synced" ? new Date().toISOString() : null,
      }).eq("id", item.id);
    }

    await supabase.from("org_xero_connections").update({ last_sync_at: new Date().toISOString() }).eq("org_id", orgId);
    return json({ processed: results.length, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("xero-sync-push error:", message);
    return json({ error: message }, 400);
  }
});
