import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STRIPE_INCOME_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

type TaxCountry = "US" | "CA" | "AU";

const COUNTRY_KNOWLEDGE: Record<TaxCountry, string> = {
  US: `
JURISDICTION: United States (IRS)

Currency: USD ($). Use $#,##0.00 formatting. Fiscal year typically = calendar year.

Authoritative report templates the user may request:

1. SCHEDULE C (Form 1040) — Profit or Loss from Business
   Map to these IRS line items:
   - Line 1: Gross receipts or sales (sum of paid payments)
   - Line 2: Returns and allowances
   - Line 4: Cost of goods sold (where applicable)
   - Line 7: Gross income
   - Part II Expenses:
     • Line 8: Advertising
     • Line 9: Car and truck expenses
     • Line 10: Commissions and fees
     • Line 11: Contract labor
     • Line 13: Depreciation
     • Line 15: Insurance (other than health)
     • Line 17: Legal and professional services
     • Line 18: Office expense
     • Line 20a/20b: Rent or lease (vehicles / other)
     • Line 22: Supplies
     • Line 23: Taxes and licenses
     • Line 24a: Travel
     • Line 24b: Deductible meals (apply 50% rule)
     • Line 25: Utilities
     • Line 26: Wages
     • Line 27a: Other expenses (itemize)
   - Line 28: Total expenses
   - Line 31: Net profit or (loss)

2. FORM 1099-NEC SUMMARY
   List vendors paid ≥ $600 in the year (non-corporations). Columns: Vendor, Total Paid, # Payments, First/Last Payment Date.

3. QUARTERLY ESTIMATED TAX (Form 1040-ES)
   Standard quarters: Q1 Jan 1–Mar 31, Q2 Apr 1–May 31, Q3 Jun 1–Aug 31, Q4 Sep 1–Dec 31.
   Show: gross income, deductible expenses, net SE income, est. SE tax (15.3%), est. income tax.

4. SALES TAX COLLECTED BY STATE
   Group by state (use client/event state when present). Columns: State, Taxable Sales, Tax Collected, Rate.

Terminology: "Sales Tax" (never GST/HST). "1099 contractors". "Schedule C". "EIN".`,

  CA: `
JURISDICTION: Canada (CRA)

Currency: CAD ($). Use $#,##0.00 formatting. Fiscal year typically = calendar year for sole proprietors.

Authoritative report templates the user may request:

1. T2125 — Statement of Business or Professional Activities
   Map to these CRA line numbers:
   - Line 3A: Gross sales, commissions or fees
   - Line 3B: Minus GST/HST collected
   - Line 3C: Subtotal
   - Line 3D: Returns, allowances, discounts
   - Line 3E: Adjusted gross income (Line A)
   - Part 4 Cost of goods sold (where applicable)
   - Part 5 Expenses:
     • Line 8521: Advertising
     • Line 8523: Meals and entertainment (50% deductible)
     • Line 8590: Bad debts
     • Line 8690: Insurance
     • Line 8710: Interest and bank charges
     • Line 8760: Business taxes, licences, dues
     • Line 8810: Office expenses
     • Line 8811: Office stationery and supplies
     • Line 8860: Professional fees (legal, accounting)
     • Line 8871: Management and administration fees
     • Line 8910: Rent
     • Line 8960: Repairs and maintenance
     • Line 9060: Salaries, wages, benefits
     • Line 9180: Property taxes
     • Line 9200: Travel
     • Line 9220: Utilities
     • Line 9224: Fuel costs
     • Line 9270: Other expenses (itemize)
   - Line 9368: Total business expenses
   - Line 9369: Net income (loss) before adjustments

2. GST/HST RETURN (Form GST34)
   - Line 101: Sales and other revenue (excl. GST/HST)
   - Line 103: GST/HST collected or collectible
   - Line 104: Adjustments
   - Line 105: Total GST/HST and adjustments (103 + 104)
   - Line 106: Input tax credits (ITCs) — GST/HST paid on eligible business expenses
   - Line 107: Adjustments
   - Line 108: Total ITCs and adjustments
   - Line 109: Net tax (Line 105 − Line 108)
   Detect HST rate from province where possible: ON 13%, NB/NS/NL/PE 15%, others GST 5%.

3. PROVINCIAL SALES TAX BREAKDOWN
   For BC (PST 7%), SK (PST 6%), MB (RST 7%), QC (QST 9.975%) — show separately from GST/HST.

4. T4A SUMMARY (Contractors)
   Vendors paid ≥ $500 in the year. Columns: Vendor, Total Paid, # Payments.

5. QUARTERLY GST/HST INSTALMENTS
   Q1 Jan–Mar (due Apr 30), Q2 Apr–Jun (due Jul 31), Q3 Jul–Sep (due Oct 31), Q4 Oct–Dec (due Jan 31).

Terminology: "GST", "HST", "PST", "QST", "ITCs", "T2125", "CRA". Never "Sales Tax" or "1099".`,

  AU: `
JURISDICTION: Australia (ATO)

Currency: AUD ($). Use $#,##0.00 formatting. Australian fiscal year = 1 July – 30 June (e.g. FY24/25 = Jul 1 2024 – Jun 30 2025).

Authoritative report templates the user may request:

1. BAS — Business Activity Statement
   GST section:
   - G1: Total sales (incl. GST)
   - G2: Export sales
   - G3: Other GST-free sales
   - G10: Capital purchases
   - G11: Non-capital purchases
   - 1A: GST on sales (G1 × 1/11)
   - 1B: GST on purchases (G10+G11 × 1/11, eligible only)
   - 7: Net GST (1A − 1B)
   PAYG instalments:
   - T1: PAYG instalment income
   - T7/T8/T9: Instalment amounts
   PAYG withholding (if employees):
   - W1: Total salary, wages and other payments
   - W2: Amount withheld from W1
   - W4: Amount withheld where no ABN quoted
   - W5: Total amounts withheld

2. IAS — Instalment Activity Statement (for entities not registered for GST)
   PAYG W and instalments only.

3. PROFIT & LOSS (ATO categories)
   Income, COGS, Operating expenses (advertising, motor vehicle, depreciation, insurance, interest, lease, light/power, motor vehicle, rent, repairs, salary/wages, super, travel), Net profit.

4. TPAR — Taxable Payments Annual Report
   Required for building & construction, cleaning, courier, IT, road freight, security/investigation/surveillance services. Lists contractor payments (incl. GST) by ABN.
   Columns: Payee Name, ABN, Total Paid (incl. GST), GST component.

5. QUARTERLY PAYG INSTALMENTS
   Q1 Jul–Sep (due 28 Oct), Q2 Oct–Dec (due 28 Feb), Q3 Jan–Mar (due 28 Apr), Q4 Apr–Jun (due 28 Jul).

Terminology: "GST" (10%), "BAS", "PAYG", "ABN", "TFN", "ATO", "TPAR", "Super". Never "Sales Tax" or "HST".`,
};

function detectCountryFromTaxLabel(label: string | null | undefined): TaxCountry | null {
  if (!label) return null;
  const l = label.toUpperCase();
  if (l.includes("BAS") || l.includes("PAYG") || l.includes("TPAR")) return "AU";
  if (l.includes("HST") || l.includes("GST") || l.includes("PST") || l.includes("QST")) return "CA";
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) throw new Error("Not authenticated");

    const body = await req.json();
    const { prompt, country_override } = body || {};
    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 3) {
      throw new Error("Please describe the report you want.");
    }

    // Resolve org
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "staff"])
      .limit(1)
      .maybeSingle();
    const orgId = roleData?.org_id;
    if (!orgId) throw new Error("No organization found");

    // Gather full accounting context (no date filter — let AI choose from prompt)
    const [
      { data: org },
      { data: payments },
      { data: invoices },
      { data: expenses },
      { data: writeoffs },
      { data: orgFees },
    ] = await Promise.all([
      (supabase.from("organizations") as any).select("tax_country, currency, name").eq("id", orgId).maybeSingle(),
      supabase
        .from("payments")
        .select("id, amount, status, created_at, client_id, trip_id, payment_method, clients!inner(first_name, last_name, org_id), trips(name)")
        .eq("clients.org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(2000),
      supabase
        .from("invoices")
        .select("id, total, status, due_date, issued_date, client_id, trip_id, clients!inner(first_name, last_name, org_id)")
        .eq("clients.org_id", orgId)
        .order("issued_date", { ascending: false })
        .limit(2000) as any,
      supabase
        .from("expenses")
        .select("id, amount, tax_amount, is_tax_deductible, expense_date, vendor_name, description, category_id, expense_categories(name)")
        .eq("org_id", orgId)
        .order("expense_date", { ascending: false })
        .limit(2000),
      (supabase.from("writeoff_settings" as any) as any).select("*").eq("org_id", orgId).maybeSingle(),
      supabase.from("org_fees").select("tax_rate, tax_label").eq("org_id", orgId).maybeSingle(),
    ]);

    // Determine effective tax country: explicit override > org setting > inferred from tax label > US default
    const validOverride = country_override && ["US", "CA", "AU"].includes(country_override) ? country_override as TaxCountry : null;
    const orgCountry = (org as any)?.tax_country as TaxCountry | undefined;
    const inferred = detectCountryFromTaxLabel((orgFees as any)?.tax_label);
    const country: TaxCountry = validOverride || (orgCountry && ["US", "CA", "AU"].includes(orgCountry) ? orgCountry : null) || inferred || "US";
    const currency = (org as any)?.currency || (country === "US" ? "USD" : country === "CA" ? "CAD" : "AUD");

    // Stripe income for the special org
    let stripePayments: any[] = [];
    if (orgId === STRIPE_INCOME_ORG_ID) {
      try {
        const { data: stripeRes } = await supabase.functions.invoke("list-stripe-subscribers", { body: { limit: 100 } });
        const CUTOFF_TS = Math.floor(new Date("2025-01-01T00:00:00Z").getTime() / 1000);
        if (stripeRes?.invoices) {
          stripePayments = (stripeRes.invoices as any[])
            .filter((i) => i.status === "paid" && (i.amount_paid || 0) > 0 && (i.created || 0) >= CUTOFF_TS)
            .map((i) => ({
              id: `stripe_${i.id}`,
              amount: (i.amount_paid || 0) / 100,
              status: "paid",
              created_at: new Date((i.created || 0) * 1000).toISOString(),
              client_name: i.customer_name || i.customer_email || "Stripe Customer",
              source: "stripe_subscription",
            }));
        }
      } catch (_) { /* ignore */ }
    }

    // Compact data for the model
    const compactPayments = (payments || []).map((p: any) => ({
      id: p.id,
      date: p.created_at?.split("T")[0],
      amount: Number(p.amount) || 0,
      status: p.status,
      method: p.payment_method,
      client: p.clients ? `${p.clients.first_name || ""} ${p.clients.last_name || ""}`.trim() : "Unknown",
      event: p.trips?.name || null,
    })).concat(stripePayments.map((s) => ({
      id: s.id, date: s.created_at.split("T")[0], amount: s.amount, status: s.status,
      method: "stripe", client: s.client_name, event: null,
    })));

    const compactInvoices = (invoices || []).map((i: any) => ({
      id: i.id,
      issued: i.issued_date,
      due: i.due_date,
      total: Number(i.total) || 0,
      status: i.status,
      client: i.clients ? `${i.clients.first_name || ""} ${i.clients.last_name || ""}`.trim() : "Unknown",
    }));

    const compactExpenses = (expenses || []).map((e: any) => ({
      id: e.id,
      date: e.expense_date,
      amount: Number(e.amount) || 0,
      tax: Number(e.tax_amount) || 0,
      deductible: !!e.is_tax_deductible,
      vendor: e.vendor_name,
      description: e.description,
      category: e.expense_categories?.name || "Uncategorized",
    }));

    const today = new Date().toISOString().split("T")[0];
    const countryName = country === "US" ? "United States" : country === "CA" ? "Canada" : "Australia";

    const systemPrompt = `You are an expert accounting assistant generating a custom report for a business in ${countryName}.
Today's date is ${today}. The organization's currency is ${currency}.
You have full access to the organization's accounting data: payments, invoices, expenses, write-offs, and tax settings.

═══════════════════════════════════════════════════════
TAX & REPORTING KNOWLEDGE FOR ${countryName.toUpperCase()}
═══════════════════════════════════════════════════════
${COUNTRY_KNOWLEDGE[country]}
═══════════════════════════════════════════════════════

INSTRUCTIONS:
- Parse the user's natural-language date range (e.g. "last quarter", "FY24/25", "March 2025"). For Australia, default fiscal year is Jul–Jun unless the user says "calendar year".
- When the user requests an official form (Schedule C, T2125, GST/HST return, BAS, TPAR, 1099-NEC, T4A, etc.), structure the rows to mirror the official line numbers/categories from the knowledge above.
- Map the org's existing expense categories to the closest official line item. If a category doesn't fit cleanly, place it under the "Other" line and note it in the \`notes\` field.
- Use the country's tax terminology (HST/GST/Sales Tax/BAS) consistently.
- Format all currency values with the appropriate symbol and units. Use the country's standard currency formatting.
- ALWAYS include a clear disclaimer in the \`notes\` field that the report is a draft for accountant/bookkeeper review and not an official filing.
- For payroll-dependent lines (W-2, T4, PAYG W1) when no payroll data is available, omit them from the report and add a note explaining what's missing.
- Return ONLY a tool call with structured report data. No prose outside the tool call.`;

    const userMessage = `User's report request: "${prompt}"

DATA AVAILABLE:
Payments (${compactPayments.length}): ${JSON.stringify(compactPayments).slice(0, 60000)}
Invoices (${compactInvoices.length}): ${JSON.stringify(compactInvoices).slice(0, 30000)}
Expenses (${compactExpenses.length}): ${JSON.stringify(compactExpenses).slice(0, 60000)}
Write-off settings: ${JSON.stringify(writeoffs || {})}
Sales tax: ${JSON.stringify(orgFees || {})}

Generate the requested report following ${countryName} (${country}) tax conventions.`;

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
        tools: [{
          type: "function",
          function: {
            name: "generate_report",
            description: "Return the structured custom accounting report.",
            parameters: {
              type: "object",
              properties: {
                title: { type: "string", description: "Concise report title (include the form name when applicable, e.g. 'T2125 — 2024' or 'BAS — Q1 FY24/25')" },
                date_range_label: { type: "string", description: "Human-readable date range used (e.g. 'Q1 2025', 'Jan 1 – Mar 31, 2025', 'FY24/25')" },
                summary: { type: "string", description: "1-3 sentence executive summary using the country's tax terminology" },
                kpis: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      label: { type: "string" },
                      value: { type: "string", description: "Formatted value (include currency symbol or % as needed)" },
                    },
                    required: ["label", "value"],
                    additionalProperties: false,
                  },
                },
                columns: {
                  type: "array",
                  items: { type: "string" },
                  description: "Column headers for the data table. For official forms, use line numbers + descriptions (e.g. 'Line 8521 — Advertising').",
                },
                rows: {
                  type: "array",
                  items: { type: "array", items: { type: "string" } },
                  description: "Data rows. Each row's length must match columns.",
                },
                notes: { type: "string", description: "Methodology, category mapping notes, and the mandatory accountant-review disclaimer." },
              },
              required: ["title", "date_range_label", "summary", "kpis", "columns", "rows", "notes"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "generate_report" } },
      }),
    });

    if (!aiRes.ok) {
      const t = await aiRes.text();
      console.error("AI gateway error:", aiRes.status, t);
      if (aiRes.status === 429) return new Response(JSON.stringify({ error: "Rate limit reached. Try again in a moment." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (aiRes.status === 402) return new Response(JSON.stringify({ error: "AI workspace credits exhausted." }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      throw new Error("AI request failed");
    }

    const aiJson = await aiRes.json();
    const toolCall = aiJson.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("AI did not return a structured report");

    const report = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify({ report, country }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("ai-accounting-report error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
