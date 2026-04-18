import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const STRIPE_INCOME_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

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

    const { prompt } = await req.json();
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
      { data: payments },
      { data: invoices },
      { data: expenses },
      { data: writeoffs },
      { data: orgFees },
    ] = await Promise.all([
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

    const systemPrompt = `You are an expert accounting assistant generating a custom report based on the user's request.
Today's date is ${today}.
You have full access to the organization's accounting data: payments, invoices, expenses, write-offs, and tax settings.
Parse the user's natural-language date range (e.g. "last quarter", "2025 YTD", "March 2025") and filter accordingly.
Return ONLY a tool call with structured report data. No prose outside the tool call.`;

    const userMessage = `User's report request: "${prompt}"

DATA AVAILABLE:
Payments (${compactPayments.length}): ${JSON.stringify(compactPayments).slice(0, 60000)}
Invoices (${compactInvoices.length}): ${JSON.stringify(compactInvoices).slice(0, 30000)}
Expenses (${compactExpenses.length}): ${JSON.stringify(compactExpenses).slice(0, 60000)}
Write-off settings: ${JSON.stringify(writeoffs || {})}
Sales tax: ${JSON.stringify(orgFees || {})}

Generate the requested report.`;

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
                title: { type: "string", description: "Concise report title" },
                date_range_label: { type: "string", description: "Human-readable date range used (e.g. 'Q1 2025', 'Jan 1 – Mar 31, 2025')" },
                summary: { type: "string", description: "1-3 sentence executive summary" },
                kpis: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      label: { type: "string" },
                      value: { type: "string", description: "Formatted value (include $ or % as needed)" },
                    },
                    required: ["label", "value"],
                    additionalProperties: false,
                  },
                },
                columns: {
                  type: "array",
                  items: { type: "string" },
                  description: "Column headers for the data table",
                },
                rows: {
                  type: "array",
                  items: { type: "array", items: { type: "string" } },
                  description: "Data rows. Each row's length must match columns.",
                },
                notes: { type: "string", description: "Optional methodology / notes / caveats" },
              },
              required: ["title", "date_range_label", "summary", "kpis", "columns", "rows"],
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

    return new Response(JSON.stringify({ report }), {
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
