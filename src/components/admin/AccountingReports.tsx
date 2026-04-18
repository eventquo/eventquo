import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Input } from "@/components/ui/input";
import { BarChart3, TrendingUp, TrendingDown, Receipt, DollarSign, PieChart, Users, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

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

const AccountingReports = () => {
  const { orgId } = useOrgId();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ReportView>("pnl");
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
    ]).then(([{ data: pData }, { data: eData }, stripeRes, hiddenRes]: any[]) => {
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
  const netProfit = totalRevenue - totalExpenses;
  const totalTaxPaid = filteredExpenses.reduce((s, e) => s + Number(e.tax_amount || 0), 0);
  const totalDeductible = filteredExpenses.filter(e => e.is_tax_deductible).reduce((s, e) => s + Number(e.amount), 0);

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
  const maxBar = useMemo(() => Math.max(...monthlyData.map(([, d]) => Math.max(d.revenue, d.expenses)), 1), [monthlyData]);

  if (loading) return <p className="text-muted-foreground text-sm py-8 text-center">Loading reports…</p>;

  return (
    <div>
      {/* Report Selector + Date Range */}
      <div className="flex flex-col items-center gap-4 mb-6">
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
        <div className="flex items-center gap-2">
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="text-xs h-8 w-36" />
          <span className="text-muted-foreground text-xs">to</span>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="text-xs h-8 w-36" />
        </div>
      </div>

      {/* P&L Report */}
      {view === "pnl" && (
        <div className="space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-green-100 dark:bg-green-950/30 flex items-center justify-center"><TrendingUp className="w-4 h-4 text-green-600 dark:text-green-400" /></div>
                <span className="text-xs tracking-widest uppercase text-muted-foreground">Revenue</span>
              </div>
              <p className="text-2xl font-semibold text-foreground">{fmtCurrency(totalRevenue)}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-950/30 flex items-center justify-center"><TrendingDown className="w-4 h-4 text-red-600 dark:text-red-400" /></div>
                <span className="text-xs tracking-widest uppercase text-muted-foreground">Expenses</span>
              </div>
              <p className="text-2xl font-semibold text-foreground">{fmtCurrency(totalExpenses)}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${netProfit >= 0 ? "bg-green-100 dark:bg-green-950/30" : "bg-red-100 dark:bg-red-950/30"}`}>
                  <DollarSign className={`w-4 h-4 ${netProfit >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`} />
                </div>
                <span className="text-xs tracking-widest uppercase text-muted-foreground">Net Profit</span>
              </div>
              <p className={`text-2xl font-semibold ${netProfit >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>{fmtCurrency(netProfit)}</p>
            </div>
          </div>

          {/* Monthly bar chart */}
          {monthlyData.length > 0 && (
            <div className="rounded-xl border bg-card p-5">
              <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4">Monthly Breakdown</h3>
              <div className="space-y-3">
                {monthlyData.map(([month, data]) => {
                  const label = new Date(month + "-01").toLocaleDateString("en-US", { month: "short", year: "numeric" });
                  return (
                    <div key={month} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-foreground">{label}</span>
                        <span className={`text-xs font-semibold ${data.revenue - data.expenses >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                          Net: {fmtCurrency(data.revenue - data.expenses)}
                        </span>
                      </div>
                      <div className="flex gap-1 h-5">
                        <div className="bg-green-500/20 rounded-sm relative overflow-hidden" style={{ width: `${(data.revenue / maxBar) * 100}%`, minWidth: data.revenue > 0 ? 4 : 0 }}>
                          <div className="absolute inset-0 bg-green-500/60 rounded-sm" />
                        </div>
                        <div className="bg-red-500/20 rounded-sm relative overflow-hidden" style={{ width: `${(data.expenses / maxBar) * 100}%`, minWidth: data.expenses > 0 ? 4 : 0 }}>
                          <div className="absolute inset-0 bg-red-500/60 rounded-sm" />
                        </div>
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>Revenue: {fmtCurrency(data.revenue)}</span>
                        <span>Expenses: {fmtCurrency(data.expenses)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-4 mt-4 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-green-500/60" /> Revenue</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-500/60" /> Expenses</span>
              </div>
            </div>
          )}

          {/* P&L Statement */}
          <div className="rounded-xl border bg-card p-5">
            <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4">Profit & Loss Statement</h3>
            <div className="divide-y divide-border">
              <div className="flex justify-between py-2">
                <span className="text-sm font-semibold text-foreground">Total Revenue</span>
                <span className="text-sm font-semibold text-green-600 dark:text-green-400">{fmtCurrency(totalRevenue)}</span>
              </div>
              {expenseByCategory.map(cat => (
                <div key={cat.name} className="flex justify-between py-2 pl-4">
                  <span className="text-sm text-muted-foreground">{cat.name}</span>
                  <span className="text-sm text-foreground">({fmtCurrency(cat.total)})</span>
                </div>
              ))}
              <div className="flex justify-between py-2">
                <span className="text-sm font-semibold text-foreground">Total Expenses</span>
                <span className="text-sm font-semibold text-red-600 dark:text-red-400">({fmtCurrency(totalExpenses)})</span>
              </div>
              <div className="flex justify-between py-3">
                <span className="text-sm font-bold text-foreground">Net Income</span>
                <span className={`text-sm font-bold ${netProfit >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>{fmtCurrency(netProfit)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tax Summary */}
      {view === "tax" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Total Revenue (Taxable Income)</p>
              <p className="text-2xl font-semibold text-foreground">{fmtCurrency(totalRevenue)}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Tax-Deductible Expenses</p>
              <p className="text-2xl font-semibold text-foreground">{fmtCurrency(totalDeductible)}</p>
            </div>
            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs tracking-widest uppercase text-muted-foreground mb-1">Taxable Net Income</p>
              <p className="text-2xl font-semibold text-foreground">{fmtCurrency(totalRevenue - totalDeductible)}</p>
            </div>
          </div>
          <div className="rounded-xl border bg-card p-5">
            <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4">Tax Details</h3>
            <div className="divide-y divide-border">
              <div className="flex justify-between py-2">
                <span className="text-sm text-foreground">Gross Revenue</span>
                <span className="text-sm font-medium">{fmtCurrency(totalRevenue)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-sm text-foreground">Total Expenses</span>
                <span className="text-sm font-medium">({fmtCurrency(totalExpenses)})</span>
              </div>
              <div className="flex justify-between py-2 pl-4">
                <span className="text-sm text-muted-foreground">— Tax Deductible</span>
                <span className="text-sm text-muted-foreground">{fmtCurrency(totalDeductible)}</span>
              </div>
              <div className="flex justify-between py-2 pl-4">
                <span className="text-sm text-muted-foreground">— Non-Deductible</span>
                <span className="text-sm text-muted-foreground">{fmtCurrency(totalExpenses - totalDeductible)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-sm text-foreground">HST/GST Paid on Expenses</span>
                <span className="text-sm font-medium">{fmtCurrency(totalTaxPaid)}</span>
                <span className="text-[10px] text-muted-foreground">(input tax credit)</span>
              </div>
              <div className="flex justify-between py-3 bg-muted/30 -mx-5 px-5 rounded-b-lg">
                <span className="text-sm font-bold text-foreground">Estimated Taxable Income</span>
                <span className="text-sm font-bold text-foreground">{fmtCurrency(totalRevenue - totalDeductible)}</span>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground mt-3">* This is an estimate. Consult a tax professional for accurate filing.</p>
          </div>
        </div>
      )}

      {/* Revenue by Client */}
      {view === "revenue_client" && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card overflow-hidden">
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
            <div className="rounded-xl border bg-card p-5">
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
          <div className="rounded-xl border bg-card overflow-hidden">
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
