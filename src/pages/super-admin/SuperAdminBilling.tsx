import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Loader2, RefreshCw, Search, ExternalLink, FileText, XCircle, Undo2,
} from "lucide-react";

interface StripeInvoice {
  id: string;
  number: string | null;
  status: string;
  amount_due: number;
  amount_paid: number;
  amount_refunded?: number;
  total: number;
  currency: string;
  created: number;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  customer_id: string | null;
  customer_email: string | null;
  customer_name: string | null;
  subscription_id: string | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean;
  payment_intent_id?: string | null;
}

const fmtMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: (currency || "usd").toUpperCase() })
    .format((cents || 0) / 100);

const fmtDate = (unix: number | null) =>
  unix ? new Date(unix * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

const SuperAdminBilling = () => {
  const [invoices, setInvoices] = useState<StripeInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [refundTarget, setRefundTarget] = useState<StripeInvoice | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refunding, setRefunding] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<StripeInvoice | null>(null);
  const [cancelImmediate, setCancelImmediate] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase.functions.invoke("list-stripe-subscribers");
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setInvoices(data?.invoices || []);
    } catch (e: any) {
      setError(e.message || "Failed to load billing data");
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const statuses = ["all", "paid", "open", "draft", "void", "uncollectible"];

  const filtered = useMemo(() => {
    let list = invoices;
    if (statusFilter !== "all") list = list.filter((i) => i.status === statusFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((i) =>
        (i.customer_email || "").toLowerCase().includes(q) ||
        (i.customer_name || "").toLowerCase().includes(q) ||
        (i.number || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [invoices, search, statusFilter]);

  const totals = useMemo(() => {
    const paid = filtered.filter((i) => i.status === "paid").reduce((s, i) => s + (i.amount_paid || 0), 0);
    const open = filtered.filter((i) => i.status === "open").reduce((s, i) => s + (i.amount_due || 0), 0);
    return { paid, open, count: filtered.length };
  }, [filtered]);

  const doRefund = async () => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      const cents = refundAmount.trim() ? Math.round(parseFloat(refundAmount) * 100) : undefined;
      if (refundAmount.trim() && (!cents || cents <= 0)) throw new Error("Enter a valid amount");
      const { data, error } = await supabase.functions.invoke("admin-refund-payment", {
        body: { invoice_id: refundTarget.id, amount_cents: cents },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Refunded ${fmtMoney(data.refund.amount, data.refund.currency)}`);
      setRefundTarget(null);
      setRefundAmount("");
      load();
    } catch (e: any) {
      toast.error(e.message || "Refund failed");
    }
    setRefunding(false);
  };

  const doCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const { data, error } = await supabase.functions.invoke("cancel-stripe-subscription", {
        body: cancelTarget.subscription_id
          ? { subscription_id: cancelTarget.subscription_id, immediate: cancelImmediate }
          : { customer_id: cancelTarget.customer_id, immediate: cancelImmediate },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(cancelImmediate ? "Subscription cancelled immediately" : "Subscription will end at period end");
      setCancelTarget(null);
      setCancelImmediate(false);
      load();
    } catch (e: any) {
      toast.error(e.message || "Cancellation failed");
    }
    setCancelling(false);
  };

  const canCancel = (inv: StripeInvoice) =>
    (inv.subscription_id || inv.customer_id) &&
    ["active", "trialing", "past_due", "unpaid"].includes(inv.subscription_status || "") &&
    !inv.cancel_at_period_end;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Payments & Refunds</h1>
          <p className="text-sm text-muted-foreground">Refund charges and cancel customer subscriptions.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border text-sm hover:bg-muted transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground mb-1">Collected (filtered)</div>
          <div className="text-2xl font-semibold text-foreground">{fmtMoney(totals.paid, "usd")}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground mb-1">Outstanding</div>
          <div className="text-2xl font-semibold text-foreground">{fmtMoney(totals.open, "usd")}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground mb-1">Invoices shown</div>
          <div className="text-2xl font-semibold text-foreground">{totals.count}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or invoice…"
            className="w-full pl-9 pr-3 py-2 text-base sm:text-sm rounded-lg border border-border bg-background text-foreground"
          />
        </div>
        <div className="flex flex-wrap gap-1 rounded-full bg-muted/60 border border-border p-1">
          {statuses.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors ${
                statusFilter === s ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 text-destructive text-sm p-3">{error}</div>
      )}

      {loading && invoices.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">No invoices match the current filters.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => (
            <div key={inv.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{inv.customer_name || inv.customer_email || "—"}</div>
                  <div className="text-xs text-muted-foreground truncate">{inv.customer_email}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {inv.number || inv.id.slice(0, 14)} · {fmtDate(inv.created)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold text-foreground tabular-nums">{fmtMoney(inv.total, inv.currency)}</div>
                  <div className="text-xs capitalize text-muted-foreground">
                    {inv.status}
                    {inv.subscription_status && <> · sub {inv.subscription_status}</>}
                    {inv.cancel_at_period_end && <span className="text-amber-500"> · ending</span>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                {inv.status === "paid" && inv.amount_paid > 0 && (
                  <button
                    onClick={() => { setRefundTarget(inv); setRefundAmount(""); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Refund
                  </button>
                )}
                {canCancel(inv) && (
                  <button
                    onClick={() => { setCancelTarget(inv); setCancelImmediate(false); }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-xs hover:bg-destructive/10 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel subscription
                  </button>
                )}
                {inv.hosted_invoice_url && (
                  <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted transition-colors">
                    <ExternalLink className="w-3.5 h-3.5" /> Invoice
                  </a>
                )}
                {inv.invoice_pdf && (
                  <a href={inv.invoice_pdf} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted transition-colors">
                    <FileText className="w-3.5 h-3.5" /> PDF
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Refund modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !refunding && setRefundTarget(null)}>
          <div className="bg-card border border-border rounded-xl p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-foreground mb-1">Refund payment</h3>
            <p className="text-sm text-muted-foreground mb-4">
              {refundTarget.customer_email} · {fmtMoney(refundTarget.amount_paid, refundTarget.currency)} paid.
              Leave the amount blank for a full refund.
            </p>
            <input
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              placeholder={`Partial amount (max ${(refundTarget.amount_paid / 100).toFixed(2)})`}
              inputMode="decimal"
              className="w-full px-3 py-2 text-base rounded-lg border border-border bg-background text-foreground mb-4"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRefundTarget(null)} disabled={refunding} className="px-3 py-2 rounded-lg border border-border text-sm hover:bg-muted">Cancel</button>
              <button onClick={doRefund} disabled={refunding} className="px-3 py-2 rounded-lg bg-destructive text-destructive-foreground text-sm inline-flex items-center gap-2 disabled:opacity-50">
                {refunding && <Loader2 className="w-4 h-4 animate-spin" />} Issue refund
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !cancelling && setCancelTarget(null)}>
          <div className="bg-card border border-border rounded-xl p-5 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-foreground mb-1">Cancel subscription</h3>
            <p className="text-sm text-muted-foreground mb-4">{cancelTarget.customer_email} will not be billed again.</p>
            <label className="flex items-center gap-2 text-sm text-foreground mb-4">
              <input type="checkbox" checked={cancelImmediate} onChange={(e) => setCancelImmediate(e.target.checked)} />
              Cancel immediately (otherwise access continues to period end)
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCancelTarget(null)} disabled={cancelling} className="px-3 py-2 rounded-lg border border-border text-sm hover:bg-muted">Keep it</button>
              <button onClick={doCancel} disabled={cancelling} className="px-3 py-2 rounded-lg bg-destructive text-destructive-foreground text-sm inline-flex items-center gap-2 disabled:opacity-50">
                {cancelling && <Loader2 className="w-4 h-4 animate-spin" />} Confirm cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminBilling;
