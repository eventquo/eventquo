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

interface StripeRefund {
  id: string;
  amount: number;
  currency: string;
  status: string | null;
  reason: string | null;
  created: number;
  invoice_id: string | null;
  payment_intent_id: string | null;
}

const fmtMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: (currency || "usd").toUpperCase() })
    .format((cents || 0) / 100);

const fmtDate = (unix: number | null) =>
  unix ? new Date(unix * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

/* Glass card matching the Super Admin dashboard theme */
const GlassCard = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div
    className={`rounded-2xl ${className}`}
    style={{
      background: "rgba(255,255,255,0.03)",
      border: "1px solid rgba(255,255,255,0.06)",
      backdropFilter: "blur(12px)",
    }}
  >
    {children}
  </div>
);

const chipBase =
  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border border-white/10 text-white/70 hover:bg-white/[0.08] hover:text-white";

const SuperAdminBilling = () => {
  const [invoices, setInvoices] = useState<StripeInvoice[]>([]);
  const [refunds, setRefunds] = useState<StripeRefund[]>([]);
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
      setRefunds(data?.refunds || []);
    } catch (e: any) {
      setError(e.message || "Failed to load billing data");
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const statuses = ["all", "paid", "refunded", "open", "draft", "void", "uncollectible"];

  const filtered = useMemo(() => {
    let list = invoices;
    if (statusFilter === "refunded") list = list.filter((i) => (i.amount_refunded || 0) > 0);
    else if (statusFilter !== "all") list = list.filter((i) => i.status === statusFilter);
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
    const refunded = filtered.reduce((s, i) => s + (i.amount_refunded || 0), 0);
    return { paid, open, refunded, net: paid - refunded, count: filtered.length };
  }, [filtered]);

  const unmatchedRefunds = useMemo(() => {
    const invoiceIds = new Set(invoices.map((i) => i.id));
    return refunds.filter((r) => !r.invoice_id || !invoiceIds.has(r.invoice_id));
  }, [refunds, invoices]);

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
          <h1 className="text-xl font-semibold text-white">Payments &amp; Refunds</h1>
          <p className="text-sm text-white/50">Track collected revenue, issue refunds and cancel subscriptions.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-sm text-white/80 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <GlassCard className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-white/40 mb-1">Collected</div>
          <div className="text-2xl font-semibold text-white tabular-nums">{fmtMoney(totals.paid, "usd")}</div>
        </GlassCard>
        <GlassCard className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-white/40 mb-1">Refunded</div>
          <div className="text-2xl font-semibold text-rose-400 tabular-nums">
            {totals.refunded > 0 ? `-${fmtMoney(totals.refunded, "usd")}` : fmtMoney(0, "usd")}
          </div>
        </GlassCard>
        <GlassCard className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-white/40 mb-1">Net revenue</div>
          <div className="text-2xl font-semibold text-emerald-400 tabular-nums">{fmtMoney(totals.net, "usd")}</div>
        </GlassCard>
        <GlassCard className="p-4">
          <div className="text-[11px] uppercase tracking-wider text-white/40 mb-1">Outstanding</div>
          <div className="text-2xl font-semibold text-amber-400 tabular-nums">{fmtMoney(totals.open, "usd")}</div>
        </GlassCard>
      </div>

      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or invoice…"
            className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm rounded-xl border border-white/10 bg-white/[0.04] text-white placeholder:text-white/35 focus:outline-none focus:border-white/25"
          />
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {statuses.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                statusFilter === s
                  ? "bg-white/[0.12] text-white"
                  : "text-white/45 hover:text-white/80 hover:bg-white/[0.05]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-sm p-3">{error}</div>
      )}

      {loading && invoices.length === 0 ? (
        <div className="py-12 text-center text-white/50">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-white/40">No invoices match the current filters.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const refunded = inv.amount_refunded || 0;
            const fullyRefunded = refunded > 0 && refunded >= (inv.amount_paid || 0);
            return (
              <GlassCard key={inv.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">{inv.customer_name || inv.customer_email || "—"}</div>
                    <div className="text-xs text-white/45 truncate">{inv.customer_email}</div>
                    <div className="text-xs text-white/35 mt-1">
                      {inv.number || inv.id.slice(0, 14)} · {fmtDate(inv.created)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-lg font-semibold tabular-nums ${fullyRefunded ? "text-white/40 line-through" : "text-white"}`}>
                      {fmtMoney(inv.total, inv.currency)}
                    </div>
                    <div className="text-xs capitalize text-white/45">
                      {inv.status}
                      {inv.subscription_status && <> · sub {inv.subscription_status}</>}
                      {inv.cancel_at_period_end && <span className="text-amber-400"> · ending</span>}
                    </div>
                    {refunded > 0 && (
                      <div className="text-xs font-medium text-rose-400 tabular-nums mt-0.5">
                        {fullyRefunded ? "Fully refunded" : "Refunded"} −{fmtMoney(refunded, inv.currency)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {inv.status === "paid" && inv.amount_paid > 0 && !fullyRefunded && (
                    <button onClick={() => { setRefundTarget(inv); setRefundAmount(""); }} className={chipBase}>
                      <Undo2 className="w-3.5 h-3.5" /> Refund
                    </button>
                  )}
                  {canCancel(inv) && (
                    <button
                      onClick={() => { setCancelTarget(inv); setCancelImmediate(false); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-500/10 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel subscription
                    </button>
                  )}
                  {inv.hosted_invoice_url && (
                    <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" className={chipBase}>
                      <ExternalLink className="w-3.5 h-3.5" /> Invoice
                    </a>
                  )}
                  {inv.invoice_pdf && (
                    <a href={inv.invoice_pdf} target="_blank" rel="noreferrer" className={chipBase}>
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </a>
                  )}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Recent refunds ledger */}
      <div>
        <h2 className="text-sm font-semibold text-white/80 mt-6 mb-2">Recent refunds</h2>
        {refunds.length === 0 ? (
          <GlassCard className="p-4 text-sm text-white/40">No refunds have been issued yet.</GlassCard>
        ) : (
          <GlassCard className="divide-y divide-white/[0.06]">
            {refunds.map((r) => {
              const inv = invoices.find((i) => i.id === r.invoice_id || i.payment_intent_id === r.payment_intent_id);
              return (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm text-white truncate">
                      {inv?.customer_name || inv?.customer_email || r.invoice_id || r.payment_intent_id || r.id}
                    </div>
                    <div className="text-xs text-white/40 capitalize">
                      {fmtDate(r.created)} · {r.status || "—"}
                      {r.reason && <> · {r.reason.replace(/_/g, " ")}</>}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-rose-400 tabular-nums">
                    −{fmtMoney(r.amount, r.currency)}
                  </div>
                </div>
              );
            })}
          </GlassCard>
        )}
        {unmatchedRefunds.length > 0 && (
          <p className="text-xs text-white/35 mt-2">
            {unmatchedRefunds.length} refund{unmatchedRefunds.length !== 1 ? "s" : ""} are not tied to an invoice shown above.
          </p>
        )}
      </div>

      {/* Refund modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => !refunding && setRefundTarget(null)}>
          <div className="rounded-2xl border border-white/10 bg-[#111726] p-5 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white mb-1">Refund payment</h3>
            <p className="text-sm text-white/50 mb-4">
              {refundTarget.customer_email} · {fmtMoney(refundTarget.amount_paid, refundTarget.currency)} paid.
              Leave the amount blank for a full refund.
            </p>
            <input
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              placeholder={`Partial amount (max ${(refundTarget.amount_paid / 100).toFixed(2)})`}
              inputMode="decimal"
              className="w-full px-3 py-2.5 text-base rounded-xl border border-white/10 bg-white/[0.04] text-white placeholder:text-white/35 focus:outline-none focus:border-white/25 mb-4"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRefundTarget(null)} disabled={refunding} className="px-3 py-2 rounded-xl border border-white/10 text-sm text-white/70 hover:bg-white/[0.06]">Cancel</button>
              <button onClick={doRefund} disabled={refunding} className="px-3 py-2 rounded-xl bg-rose-500 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-rose-500/90 disabled:opacity-50">
                {refunding && <Loader2 className="w-4 h-4 animate-spin" />} Issue refund
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => !cancelling && setCancelTarget(null)}>
          <div className="rounded-2xl border border-white/10 bg-[#111726] p-5 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white mb-1">Cancel subscription</h3>
            <p className="text-sm text-white/50 mb-4">{cancelTarget.customer_email} will not be billed again.</p>
            <label className="flex items-center gap-2 text-sm text-white/80 mb-4">
              <input type="checkbox" checked={cancelImmediate} onChange={(e) => setCancelImmediate(e.target.checked)} />
              Cancel immediately (otherwise access continues to period end)
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setCancelTarget(null)} disabled={cancelling} className="px-3 py-2 rounded-xl border border-white/10 text-sm text-white/70 hover:bg-white/[0.06]">Keep it</button>
              <button onClick={doCancel} disabled={cancelling} className="px-3 py-2 rounded-xl bg-rose-500 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-rose-500/90 disabled:opacity-50">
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
