import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BarChart3, Receipt, DollarSign, PieChart, Users, ArrowUpRight, ArrowDownRight, Home, Calculator, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import AiAccountingReportDialog from "@/components/admin/AiAccountingReportDialog";

interface Payment {
  id: string;
  amount: number;
  status: string;
  created_at: string;
  client_id: string;
  trip_id: string | null;
  clients: { first_name: string; last_name: string } | null;
  trips: { name: string } | null;
}

interface Expense {
  id: string;
  amount: number;
  tax_amount: number;
  is_tax_deductible: boolean;
  expense_date: string;
  category_id: string | null;
  expense_categories: { name: string; color: string } | null;
}

type ReportView = "pnl" | "tax" | "revenue_client" | "expense_breakdown";

// Org that should see Stripe platform invoices counted as income (EventQuo CRM / swequity10)
const STRIPE_INCOME_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

interface WriteoffSettings {
  home_enabled: boolean;
  home_office_sqft: number | null;
  home_total_sqft: number | null;
  home_monthly_rent_or_mortgage: number | null;
  home_monthly_utilities: number | null;
  home_monthly_insurance: number | null;
  vehicle_enabled: boolean;
  vehicle_business_miles: number | null;
  vehicle_total_miles: number | null;
  vehicle_monthly_payment: number | null;
  vehicle_monthly_gas: number | null;
  vehicle_monthly_insurance: number | null;
  vehicle_monthly_maintenance: number | null;
  other_items: { name: string; monthly_cost: number; business_pct: number }[];
}

const AccountingReports = () => {
  const { orgId } = useOrgId();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [writeoffs, setWriteoffs] = useState<WriteoffSettings | null>(null);
  const [salesTaxRate, setSalesTaxRate] = useState<number>(0);
  const [salesTaxLabel, setSalesTaxLabel] = useState<string>("Sales Tax");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ReportView>("pnl");
  const [aiOpen, setAiOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(0, 1);
    return d.toISOString().split("T")[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split("T")[0]);

  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    const includeStripe = orgId === STRIPE_INCOME_ORG_ID;

    Promise.all([
      supabase
        .from("payments")
        .select("id, amount, status, created_at, client_id, trip_id, clients!inner(first_name, last_name, org_id), trips(name)")
        .eq("clients.org_id", orgId)
        .eq("status", "paid")
        .order("created_at", { ascending: false }),
      supabase
        .from("expenses")
        .select("id, amount, tax_amount, is_tax_deductible, expense_date, category_id, expense_categories(name, color)")
        .eq("org_id", orgId)
        .order("expense_date", { ascending: false }),
      includeStripe
        ? supabase.functions.invoke("list-stripe-subscribers", { body: { limit: 100 } })
        : Promise.resolve({ data: null, error: null } as any),
      includeStripe
        ? (supabase.from("hidden_stripe_invoices" as any) as any).select("stripe_invoice_id").eq("org_id", orgId)
        : Promise.resolve({ data: [] } as any),
      (supabase.from("writeoff_settings" as any) as any).select("*").eq("org_id", orgId).maybeSingle(),
      supabase.from("org_fees").select("tax_rate, tax_label").eq("org_id", orgId).maybeSingle(),
    ]).then(([{ data: pData }, { data: eData }, stripeRes, hiddenRes, woRes, feeRes]: any[]) => {
      const dbPayments = (pData as any[]) || [];
      const hiddenIds = new Set<string>(((hiddenRes?.data as any[]) || []).map((r: any) => r.stripe_invoice_id));
      let stripePayments: Payment[] = [];
      if (includeStripe && stripeRes?.data?.invoices) {
        // Only count invoices from 2025 onward — exclude legacy 2024 and earlier
        const CUTOFF_TS = Math.floor(new Date("2025-01-01T00:00:00Z").getTime() / 1000);
        stripePayments = (stripeRes.data.invoices as any[])
          .filter((i) => i.status === "paid" && (i.amount_paid || 0) > 0 && (i.created || 0) >= CUTOFF_TS && !hiddenIds.has(i.id))
          .map((i) => ({
            id: `stripe_${i.id}`,
            amount: (i.amount_paid || 0) / 100,
            status: "paid",
            created_at: new Date((i.created || 0) * 1000).toISOString(),
            client_id: `stripe_${i.customer_id || "unknown"}`,
            trip_id: null,
            clients: {
              first_name: i.customer_name || i.customer_email || "Stripe Customer",
              last_name: "",
            },
            trips: null,
          }));
      }
      setPayments([...dbPayments, ...stripePayments]);
      setExpenses((eData as any[]) || []);
      setWriteoffs(woRes?.data ? { ...woRes.data, other_items: woRes.data.other_items || [] } : null);
      if (feeRes?.data) {
        setSalesTaxRate(Number(feeRes.data.tax_rate) || 0);
        setSalesTaxLabel(feeRes.data.tax_label || "Sales Tax");
      }
      setLoading(false);
    });
  }, [orgId]);

  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      const d = p.created_at.split("T")[0];
      return d >= dateFrom && d <= dateTo;
    });
  }, [payments, dateFrom, dateTo]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => e.expense_date >= dateFrom && e.expense_date <= dateTo);
  }, [expenses, dateFrom, dateTo]);

  const totalRevenue = filteredPayments.reduce((s, p) => s + Number(p.amount), 0);
  const totalExpenses = filteredExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalTaxPaid = filteredExpenses.reduce((s, e) => s + Number(e.tax_amount || 0), 0);
  const totalDeductible = filteredExpenses.filter(e => e.is_tax_deductible).reduce((s, e) => s + Number(e.amount), 0);

  // ─── Write-Offs (prorated for the date range) ───────────────────
  const writeoffMonthly = useMemo(() => {
    if (!writeoffs) return { home: 0, vehicle: 0, other: 0, total: 0 };
    const num = (v: any) => (v == null || isNaN(parseFloat(v)) ? 0 : parseFloat(v));
    const homePct =
      writeoffs.home_enabled && num(writeoffs.home_total_sqft) > 0
        ? num(writeoffs.home_office_sqft) / num(writeoffs.home_total_sqft)
        : 0;
    const homeMonthly =
      (num(writeoffs.home_monthly_rent_or_mortgage) +
        num(writeoffs.home_monthly_utilities) +
        num(writeoffs.home_monthly_insurance)) *
      homePct;
    const vehiclePct =
      writeoffs.vehicle_enabled && num(writeoffs.vehicle_total_miles) > 0
        ? num(writeoffs.vehicle_business_miles) / num(writeoffs.vehicle_total_miles)
        : 0;
    const vehicleMonthly =
      (num(writeoffs.vehicle_monthly_payment) +
        num(writeoffs.vehicle_monthly_gas) +
        num(writeoffs.vehicle_monthly_insurance) +
        num(writeoffs.vehicle_monthly_maintenance)) *
      vehiclePct;
    const otherMonthly = (writeoffs.other_items || []).reduce(
      (acc, it) => acc + (Number(it.monthly_cost) || 0) * (Number(it.business_pct) || 0) / 100,
      0
    );
    return {
      home: homeMonthly,
      vehicle: vehicleMonthly,
      other: otherMonthly,
      total: homeMonthly + vehicleMonthly + otherMonthly,
    };
  }, [writeoffs]);

  // Months covered by current date range (min 1)
  const monthsInRange = useMemo(() => {
    const from = new Date(dateFrom);
    const to = new Date(dateTo);
    const days = Math.max(1, (to.getTime() - from.getTime()) / 86_400_000 + 1);
    return Math.max(1, days / 30.4375);
  }, [dateFrom, dateTo]);

  const writeoffForRange = {
    home: writeoffMonthly.home * monthsInRange,
    vehicle: writeoffMonthly.vehicle * monthsInRange,
    other: writeoffMonthly.other * monthsInRange,
    total: writeoffMonthly.total * monthsInRange,
  };

  const netProfit = totalRevenue - totalExpenses - writeoffForRange.total;

  // ─── Sales Tax Liability ────────────────────────────────────────
  // Assume payment amounts are tax-inclusive (totals shown to client).
  const salesTaxCollected = useMemo(() => {
    if (!salesTaxRate) return 0;
    const rate = salesTaxRate / 100;
    return filteredPayments.reduce(
      (s, p) => s + (Number(p.amount) * rate) / (1 + rate),
      0
    );
  }, [filteredPayments, salesTaxRate]);
  const netSalesTaxOwed = salesTaxCollected - totalTaxPaid;

  // Revenue by client
  const revenueByClient = useMemo(() => {
    const map: Record<string, { name: string; total: number; count: number }> = {};
    for (const p of filteredPayments) {
      const name = p.clients ? `${p.clients.first_name} ${p.clients.last_name}` : "Unknown";
      if (!map[p.client_id]) map[p.client_id] = { name, total: 0, count: 0 };
      map[p.client_id].total += Number(p.amount);
      map[p.client_id].count += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [filteredPayments]);

  // Expense breakdown by category
  const expenseByCategory = useMemo(() => {
    const map: Record<string, { name: string; color: string; total: number; count: number }> = {};
    for (const e of filteredExpenses) {
      const key = e.category_id || "uncategorized";
      const name = e.expense_categories?.name || "Uncategorized";
      const color = e.expense_categories?.color || "#6b7280";
      if (!map[key]) map[key] = { name, color, total: 0, count: 0 };
      map[key].total += Number(e.amount);
      map[key].count += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [filteredExpenses]);

  // Monthly P&L data
  const monthlyData = useMemo(() => {
    const months: Record<string, { revenue: number; expenses: number }> = {};
    for (const p of filteredPayments) {
      const m = p.created_at.substring(0, 7);
      if (!months[m]) months[m] = { revenue: 0, expenses: 0 };
      months[m].revenue += Number(p.amount);
    }
    for (const e of filteredExpenses) {
      const m = e.expense_date.substring(0, 7);
      if (!months[m]) months[m] = { revenue: 0, expenses: 0 };
      months[m].expenses += Number(e.amount);
    }
    return Object.entries(months).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredPayments, filteredExpenses]);

  const fmtCurrency = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  

  if (loading) return <p className="text-muted-foreground text-sm py-8 text-center">Loading reports…</p>;

  return (
    <div>
      {/* Ask Quo AI */}
      <div className="flex justify-center mb-4">
        <Button
          onClick={() => setAiOpen(true)}
          className="bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 shadow-md"
          size="sm"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          Ask Quo AI for a Report
          <span className="ml-2 text-[10px] opacity-90 bg-white/20 px-1.5 py-0.5 rounded-full">5 Quos</span>
        </Button>
      </div>

      {/* Report Selector + Date Range */}
      <div className="flex flex-col items-center gap-4 mb-8">
        <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-1 shadow-sm backdrop-blur-sm">
          {([
            { key: "pnl", label: "P&L", icon: BarChart3 },
            { key: "tax", label: "Tax", icon: Receipt },
            { key: "revenue_client", label: "Revenue", icon: Users },
            { key: "expense_breakdown", label: "Expenses", icon: PieChart },
          ] as const).map(tab => (
            <button
              key={tab.key}
              onClick={() => setView(tab.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                view === tab.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-2 py-1 shadow-sm">
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="text-xs h-8 w-36 border-0 bg-transparent focus-visible:ring-0 shadow-none" />
          <span className="text-muted-foreground text-xs">to</span>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="text-xs h-8 w-36 border-0 bg-transparent focus-visible:ring-0 shadow-none" />
        </div>
      </div>

      <AiAccountingReportDialog open={aiOpen} onOpenChange={setAiOpen} />

      {/* P&L Report */}
      {view === "pnl" && (
        <div className="space-y-6">
          {/* Summary cards — refined, brand-aligned */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-secondary/30 p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-icon-sage flex items-center justify-center">
                  <ArrowUpRight className="w-5 h-5 text-icon-mint" />
                </div>
                <span className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium">Revenue</span>
              </div>
              <p className="text-3xl font-serif font-light text-foreground tracking-tight">{fmtCurrency(totalRevenue)}</p>
              <p className="text-xs text-muted-foreground mt-1">{filteredPayments.length} paid invoice{filteredPayments.length === 1 ? "" : "s"}</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-secondary/30 p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-icon-rose flex items-center justify-center">
                  <ArrowDownRight className="w-5 h-5 text-destructive" />
                </div>
                <span className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium">Expenses</span>
              </div>
              <p className="text-3xl font-serif font-light text-foreground tracking-tight">{fmtCurrency(totalExpenses)}</p>
              <p className="text-xs text-muted-foreground mt-1">{filteredExpenses.length} record{filteredExpenses.length === 1 ? "" : "s"}</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-accent/20 p-6 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-icon-champagne flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-icon-taupe" />
                </div>
                <span className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium">Net Profit</span>
              </div>
              <p className={`text-3xl font-serif font-light tracking-tight ${netProfit >= 0 ? "text-foreground" : "text-destructive"}`}>{fmtCurrency(netProfit)}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {totalRevenue > 0 ? `${((netProfit / totalRevenue) * 100).toFixed(1)}% margin` : "—"}
              </p>
            </div>
          </div>

          {/* Monthly bar chart — recharts */}
          {monthlyData.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-sm font-serif font-medium text-foreground">Monthly Performance</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Revenue vs. expenses over time</p>
                </div>
                <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-icon-mint" /> Revenue</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-icon-taupe" /> Expenses</span>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData.map(([month, d]) => ({
                      month: new Date(month + "-01").toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
                      Revenue: d.revenue,
                      Expenses: d.expenses,
                    }))}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    barGap={4}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickLine={false}
                      axisLine={{ stroke: "hsl(var(--border))" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "0.75rem",
                        fontSize: "12px",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                      }}
                      formatter={(value: number) => fmtCurrency(value)}
                    />
                    <Bar dataKey="Revenue" fill="hsl(var(--icon-mint))" radius={[6, 6, 0, 0]} maxBarSize={40} />
                    <Bar dataKey="Expenses" fill="hsl(var(--icon-taupe))" radius={[6, 6, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* P&L Statement — refined */}
          <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-serif font-medium text-foreground">Profit &amp; Loss Statement</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{new Date(dateFrom).toLocaleDateString()} — {new Date(dateTo).toLocaleDateString()}</p>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between items-center py-3 border-b border-border/40">
                <span className="text-sm font-medium text-foreground">Total Revenue</span>
                <span className="text-sm font-semibold text-foreground tabular-nums">{fmtCurrency(totalRevenue)}</span>
              </div>
              {expenseByCategory.length > 0 && (
                <div className="pt-3 pb-1">
                  <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground mb-1">Operating Expenses</p>
                </div>
              )}
              {expenseByCategory.map(cat => (
                <div key={cat.name} className="flex justify-between items-center py-2 pl-4 group">
                  <span className="text-sm text-muted-foreground flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                    {cat.name}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">({fmtCurrency(cat.total)})</span>
                </div>
              ))}
              <div className="flex justify-between items-center py-3 border-t border-border/40">
                <span className="text-sm font-medium text-foreground">Total Expenses</span>
                <span className="text-sm font-semibold text-foreground tabular-nums">({fmtCurrency(totalExpenses)})</span>
              </div>

              {writeoffForRange.total > 0 && (
                <>
                  <div className="pt-3 pb-1">
                    <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground mb-1 flex items-center gap-1.5">
                      <Calculator className="w-3 h-3" /> Estimated Write-Offs
                      <span className="text-[9px] text-muted-foreground/70 normal-case tracking-normal ml-1">(non-cash, tax-deductible)</span>
                    </p>
                  </div>
                  {writeoffForRange.home > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground flex items-center gap-2">
                        <Home className="w-3 h-3" /> Home Office
                      </span>
                      <span className="text-sm text-muted-foreground tabular-nums">({fmtCurrency(writeoffForRange.home)})</span>
                    </div>
                  )}
                  {writeoffForRange.vehicle > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground">Vehicle</span>
                      <span className="text-sm text-muted-foreground tabular-nums">({fmtCurrency(writeoffForRange.vehicle)})</span>
                    </div>
                  )}
                  {writeoffForRange.other > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground">Other (Internet, Phone, etc.)</span>
                      <span className="text-sm text-muted-foreground tabular-nums">({fmtCurrency(writeoffForRange.other)})</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center py-3 border-t border-b border-border/40">
                    <span className="text-sm font-medium text-foreground">Total Write-Offs</span>
                    <span className="text-sm font-semibold text-foreground tabular-nums">({fmtCurrency(writeoffForRange.total)})</span>
                  </div>
                </>
              )}

              <div className="flex justify-between items-center py-4 mt-2 px-4 -mx-2 rounded-xl bg-secondary/40">
                <span className="text-sm font-serif font-medium text-foreground">Net Income</span>
                <span className={`text-lg font-serif font-medium tabular-nums ${netProfit >= 0 ? "text-foreground" : "text-destructive"}`}>{fmtCurrency(netProfit)}</span>
              </div>
              {writeoffForRange.total > 0 && (
                <p className="text-[10px] text-muted-foreground italic mt-2 text-right">
                  Net Income includes ${writeoffForRange.total.toFixed(2)} in estimated write-offs prorated for this period.
                </p>
              )}
            </div>
          </div>
        </div>
      )}


      {/* Tax Summary */}
      {view === "tax" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-secondary/30 p-6 shadow-sm">
              <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium mb-3">Taxable Income</p>
              <p className="text-3xl font-serif font-light text-foreground tracking-tight">{fmtCurrency(totalRevenue - salesTaxCollected)}</p>
              {salesTaxCollected > 0 && (
                <p className="text-[10px] text-muted-foreground mt-1">Net of {salesTaxLabel} collected</p>
              )}
            </div>
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-secondary/30 p-6 shadow-sm">
              <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium mb-3">Total Deductible</p>
              <p className="text-3xl font-serif font-light text-foreground tracking-tight">{fmtCurrency(totalDeductible + writeoffForRange.total)}</p>
              {writeoffForRange.total > 0 && (
                <p className="text-[10px] text-muted-foreground mt-1">Includes {fmtCurrency(writeoffForRange.total)} in write-offs</p>
              )}
            </div>
            <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-accent/20 p-6 shadow-sm">
              <p className="text-[10px] tracking-[0.18em] uppercase text-muted-foreground font-medium mb-3">Net Taxable</p>
              <p className="text-3xl font-serif font-light text-foreground tracking-tight">{fmtCurrency(totalRevenue - salesTaxCollected - totalDeductible - writeoffForRange.total)}</p>
            </div>
          </div>

          {/* Sales Tax Liability — owed to gov, not deductible */}
          {(salesTaxCollected > 0 || totalTaxPaid > 0) && (
            <div className="rounded-2xl border border-icon-rose/40 bg-gradient-to-br from-card to-icon-rose/10 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="text-sm font-serif font-medium text-foreground">{salesTaxLabel} Liability</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Money held in trust for the government — not income, not deductible</p>
                </div>
                <span className="text-[10px] tracking-[0.18em] uppercase text-destructive font-medium px-2 py-1 rounded-md bg-destructive/10">Non-Deductible</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-center py-2.5 border-b border-border/40">
                  <span className="text-sm text-foreground">{salesTaxLabel} Collected from Clients{salesTaxRate > 0 ? ` (${salesTaxRate}%)` : ""}</span>
                  <span className="text-sm font-medium tabular-nums">{fmtCurrency(salesTaxCollected)}</span>
                </div>
                <div className="flex justify-between items-center py-2.5 border-b border-border/40">
                  <span className="text-sm text-foreground">{salesTaxLabel} Paid on Expenses <span className="text-[10px] text-muted-foreground ml-1">(input tax credit)</span></span>
                  <span className="text-sm font-medium tabular-nums">({fmtCurrency(totalTaxPaid)})</span>
                </div>
                <div className="flex justify-between items-center py-4 mt-2 px-4 -mx-2 rounded-xl bg-secondary/40">
                  <span className="text-sm font-serif font-medium text-foreground">Net {salesTaxLabel} Owed to Government</span>
                  <span className={`text-lg font-serif font-medium tabular-nums ${netSalesTaxOwed >= 0 ? "text-destructive" : "text-foreground"}`}>{fmtCurrency(netSalesTaxOwed)}</span>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground mt-4 italic">* This is a liability you owe — not an expense you can write off.</p>
            </div>
          )}

          <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
            <h3 className="text-sm font-serif font-medium text-foreground mb-5">Income Tax Details</h3>
            <div className="space-y-1">
              <div className="flex justify-between items-center py-2.5 border-b border-border/40">
                <span className="text-sm text-foreground">Gross Revenue</span>
                <span className="text-sm font-medium tabular-nums">{fmtCurrency(totalRevenue)}</span>
              </div>
              {salesTaxCollected > 0 && (
                <div className="flex justify-between items-center py-2 pl-4">
                  <span className="text-sm text-muted-foreground">— Less: {salesTaxLabel} Collected (liability)</span>
                  <span className="text-sm text-muted-foreground tabular-nums">({fmtCurrency(salesTaxCollected)})</span>
                </div>
              )}
              <div className="flex justify-between items-center py-2.5 border-b border-border/40">
                <span className="text-sm text-foreground">Total Expenses</span>
                <span className="text-sm font-medium tabular-nums">({fmtCurrency(totalExpenses)})</span>
              </div>
              <div className="flex justify-between items-center py-2 pl-4">
                <span className="text-sm text-muted-foreground">— Tax Deductible</span>
                <span className="text-sm text-muted-foreground tabular-nums">{fmtCurrency(totalDeductible)}</span>
              </div>
              <div className="flex justify-between items-center py-2 pl-4">
                <span className="text-sm text-muted-foreground">— Non-Deductible</span>
                <span className="text-sm text-muted-foreground tabular-nums">{fmtCurrency(totalExpenses - totalDeductible)}</span>
              </div>

              {writeoffForRange.total > 0 && (
                <>
                  <div className="flex justify-between items-center py-2.5 border-t border-border/40">
                    <span className="text-sm text-foreground flex items-center gap-1.5">
                      <Calculator className="w-3 h-3" /> Estimated Write-Offs
                    </span>
                    <span className="text-sm font-medium tabular-nums">({fmtCurrency(writeoffForRange.total)})</span>
                  </div>
                  {writeoffForRange.home > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground">— Home Office</span>
                      <span className="text-sm text-muted-foreground tabular-nums">{fmtCurrency(writeoffForRange.home)}</span>
                    </div>
                  )}
                  {writeoffForRange.vehicle > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground">— Vehicle</span>
                      <span className="text-sm text-muted-foreground tabular-nums">{fmtCurrency(writeoffForRange.vehicle)}</span>
                    </div>
                  )}
                  {writeoffForRange.other > 0 && (
                    <div className="flex justify-between items-center py-2 pl-4">
                      <span className="text-sm text-muted-foreground">— Other (Internet, Phone)</span>
                      <span className="text-sm text-muted-foreground tabular-nums">{fmtCurrency(writeoffForRange.other)}</span>
                    </div>
                  )}
                </>
              )}

              <div className="flex justify-between items-center py-4 mt-2 px-4 -mx-2 rounded-xl bg-secondary/40">
                <span className="text-sm font-serif font-medium text-foreground">Estimated Taxable Income</span>
                <span className="text-lg font-serif font-medium text-foreground tabular-nums">{fmtCurrency(totalRevenue - salesTaxCollected - totalDeductible - writeoffForRange.total)}</span>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground mt-4 italic">* Estimate only. Consult a tax professional for accurate filing.</p>
          </div>
        </div>
      )}

      {/* Revenue by Client */}
      {view === "revenue_client" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted">
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Client</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Invoices</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Total Revenue</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden sm:table-cell">% of Total</th>
                </tr>
              </thead>
              <tbody>
                {revenueByClient.map(c => (
                  <tr key={c.name} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium text-foreground">{c.name}</td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{c.count}</td>
                    <td className="px-4 py-3 text-right font-medium">{fmtCurrency(c.total)}</td>
                    <td className="px-4 py-3 text-right text-muted-foreground hidden sm:table-cell">
                      {totalRevenue > 0 ? `${((c.total / totalRevenue) * 100).toFixed(1)}%` : "—"}
                    </td>
                  </tr>
                ))}
                {revenueByClient.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">No paid invoices in this period.</td></tr>
                )}
              </tbody>
              {revenueByClient.length > 0 && (
                <tfoot>
                  <tr className="bg-muted/50">
                    <td className="px-4 py-3 font-bold text-foreground">Total</td>
                    <td className="px-4 py-3 text-right font-medium">{revenueByClient.reduce((s, c) => s + c.count, 0)}</td>
                    <td className="px-4 py-3 text-right font-bold">{fmtCurrency(totalRevenue)}</td>
                    <td className="px-4 py-3 text-right font-medium hidden sm:table-cell">100%</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Expense Breakdown */}
      {view === "expense_breakdown" && (
        <div className="space-y-4">
          {/* Visual breakdown */}
          {expenseByCategory.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4">Expense Distribution</h3>
              <div className="flex rounded-lg overflow-hidden h-8 mb-4">
                {expenseByCategory.map(cat => (
                  <div
                    key={cat.name}
                    style={{ width: `${(cat.total / totalExpenses) * 100}%`, backgroundColor: cat.color }}
                    className="transition-all"
                    title={`${cat.name}: ${fmtCurrency(cat.total)}`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                {expenseByCategory.map(cat => (
                  <div key={cat.name} className="flex items-center gap-1.5 text-xs">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    <span className="text-foreground font-medium">{cat.name}</span>
                    <span className="text-muted-foreground">({((cat.total / totalExpenses) * 100).toFixed(0)}%)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Table */}
          <div className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted">
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Category</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Count</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Total</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden sm:table-cell">% of Total</th>
                </tr>
              </thead>
              <tbody>
                {expenseByCategory.map(cat => (
                  <tr key={cat.name} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                        <span className="font-medium text-foreground">{cat.name}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{cat.count}</td>
                    <td className="px-4 py-3 text-right font-medium">{fmtCurrency(cat.total)}</td>
                    <td className="px-4 py-3 text-right text-muted-foreground hidden sm:table-cell">
                      {totalExpenses > 0 ? `${((cat.total / totalExpenses) * 100).toFixed(1)}%` : "—"}
                    </td>
                  </tr>
                ))}
                {expenseByCategory.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground text-sm">No expenses in this period.</td></tr>
                )}
              </tbody>
              {expenseByCategory.length > 0 && (
                <tfoot>
                  <tr className="bg-muted/50">
                    <td className="px-4 py-3 font-bold text-foreground">Total</td>
                    <td className="px-4 py-3 text-right font-medium">{expenseByCategory.reduce((s, c) => s + c.count, 0)}</td>
                    <td className="px-4 py-3 text-right font-bold">{fmtCurrency(totalExpenses)}</td>
                    <td className="px-4 py-3 text-right font-medium hidden sm:table-cell">100%</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountingReports;
