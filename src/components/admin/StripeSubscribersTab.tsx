import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, RefreshCw, ExternalLink, FileText, Search, DollarSign, AlertCircle, CheckCircle2, XCircle, Trash2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

interface StripeInvoice {
  id: string;
  number: string | null;
  status: string;
  amount_due: number;
  amount_paid: number;
  amount_remaining: number;
  total: number;
  currency: string;
  created: number;
  due_date: number | null;
  period_start: number;
  period_end: number;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  customer_id: string | null;
  customer_email: string | null;
  customer_name: string | null;
  subscription_id: string | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean;
  description: string | null;
}

const fmtMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: (currency || "usd").toUpperCase() })
    .format((cents || 0) / 100);

const fmtDate = (unix: number | null) =>
  unix ? new Date(unix * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

const statusStyle = (status: string) => {
  switch (status) {
    case "paid":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    case "open":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20";
    case "draft":
      return "bg-muted text-muted-foreground border-border";
    case "uncollectible":
      return "bg-destructive/10 text-destructive border-destructive/20";
    case "void":
      return "bg-muted text-muted-foreground border-border line-through";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
};

const StripeSubscribersTab = () => {
  const { orgId } = useOrgId();
  const [loading, setLoading] = useState(false);
  const [invoices, setInvoices] = useState<StripeInvoice[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<StripeInvoice | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMode, setCancelMode] = useState<"period_end" | "immediate">("period_end");
  const [hideTarget, setHideTarget] = useState<StripeInvoice | null>(null);

  const loadHidden = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("hidden_stripe_invoices" as any) as any)
      .select("stripe_invoice_id")
      .eq("org_id", orgId);
    setHiddenIds(new Set(((data as any[]) || []).map((r: any) => r.stripe_invoice_id)));
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes] = await Promise.all([
        supabase.functions.invoke("list-stripe-subscribers", { body: { limit: 100 } }),
        loadHidden(),
      ]);
      const { data, error } = invRes;
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setInvoices(data?.invoices ?? []);
    } catch (e: any) {
      console.error(e);
      setError(e.message || "Failed to load Stripe invoices");
      toast.error("Failed to load Stripe invoices");
    } finally {
      setLoading(false);
    }
  };

  const handleHide = async () => {
    if (!hideTarget || !orgId) return;
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes?.user?.id;
    if (!userId) { toast.error("Not authenticated"); return; }
    const { error } = await (supabase.from("hidden_stripe_invoices" as any) as any).insert({
      org_id: orgId,
      stripe_invoice_id: hideTarget.id,
      stripe_customer_id: hideTarget.customer_id,
      hidden_by: userId,
    });
    if (error) { toast.error("Failed to hide invoice"); return; }
    toast.success("Invoice hidden from view");
    setHideTarget(null);
    await loadHidden();
  };

  const handleUnhide = async (invoiceId: string) => {
    if (!orgId) return;
    const { error } = await (supabase.from("hidden_stripe_invoices" as any) as any)
      .delete()
      .eq("org_id", orgId)
      .eq("stripe_invoice_id", invoiceId);
    if (error) { toast.error("Failed to restore invoice"); return; }
    toast.success("Invoice restored");
    await loadHidden();
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const body: any = { immediate: cancelMode === "immediate" };
      if (cancelTarget.subscription_id) body.subscription_id = cancelTarget.subscription_id;
      else body.customer_id = cancelTarget.customer_id;
      const { data, error } = await supabase.functions.invoke("cancel-stripe-subscription", { body });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(
        cancelMode === "immediate"
          ? "Subscription cancelled immediately"
          : "Subscription will end at period end"
      );
      setCancelTarget(null);
      await load();
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Failed to cancel subscription");
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => { if (orgId) load(); }, [orgId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter(inv => {
      const isHidden = hiddenIds.has(inv.id);
      // showHidden OFF: exclude hidden. ON: only show hidden.
      if (!showHidden && isHidden) return false;
      if (showHidden && !isHidden) return false;
      if (statusFilter !== "all" && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (inv.customer_email || "").toLowerCase().includes(q) ||
        (inv.customer_name || "").toLowerCase().includes(q) ||
        (inv.number || "").toLowerCase().includes(q) ||
        (inv.description || "").toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter, hiddenIds, showHidden]);

  const totals = useMemo(() => {
    const paid = filtered.filter(i => i.status === "paid").reduce((a, i) => a + (i.amount_paid || 0), 0);
    const open = filtered.filter(i => i.status === "open").reduce((a, i) => a + (i.amount_remaining || 0), 0);
    return { paid, open, count: filtered.length };
  }, [filtered]);

  const statuses = ["all", "paid", "open", "draft", "uncollectible", "void"];

  return (
    <div className="space-y-4">
      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Collected (filtered)
          </div>
          <div className="text-2xl font-semibold text-foreground">{fmtMoney(totals.paid, "usd")}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
            Outstanding (filtered)
          </div>
          <div className="text-2xl font-semibold text-foreground">{fmtMoney(totals.open, "usd")}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <DollarSign className="w-3.5 h-3.5 text-primary" />
            Invoices shown
          </div>
          <div className="text-2xl font-semibold text-foreground">{totals.count}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by customer email, name, invoice #…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1 rounded-full bg-muted/60 border border-border p-1">
          {statuses.map(s => (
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
        <Button
          variant={showHidden ? "default" : "outline"}
          size="sm"
          onClick={() => setShowHidden(!showHidden)}
          className="gap-1.5"
          title={showHidden ? "Showing hidden invoices" : "Show hidden invoices"}
        >
          {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {showHidden ? `Hidden (${hiddenIds.size})` : "Hidden"}
        </Button>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-1.5">
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Refresh
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 text-destructive text-sm p-3">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-border overflow-hidden bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="text-left font-medium px-4 py-3">Invoice</th>
                <th className="text-left font-medium px-4 py-3">Customer</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="text-right font-medium px-4 py-3">Amount</th>
                <th className="text-right font-medium px-4 py-3">Paid</th>
                <th className="text-left font-medium px-4 py-3">Created</th>
                <th className="text-left font-medium px-4 py-3">Period</th>
                <th className="text-right font-medium px-4 py-3">Links</th>
              </tr>
            </thead>
            <tbody>
              {loading && invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading from Stripe…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    No invoices match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map(inv => (
                  <tr key={inv.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-foreground">
                      {inv.number || inv.id.slice(0, 14)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-foreground">{inv.customer_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{inv.customer_email || inv.customer_id || "—"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <Badge variant="outline" className={`capitalize w-fit ${statusStyle(inv.status)}`}>
                          {inv.status}
                        </Badge>
                        {inv.subscription_status && (
                          <span className="text-[10px] text-muted-foreground">
                            sub: <span className="font-medium text-foreground capitalize">{inv.subscription_status}</span>
                            {inv.cancel_at_period_end && <span className="text-amber-600 dark:text-amber-400"> · ending</span>}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {fmtMoney(inv.total, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                      {fmtMoney(inv.amount_paid, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{fmtDate(inv.created)}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {fmtDate(inv.period_start)} – {fmtDate(inv.period_end)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {inv.hosted_invoice_url && (
                          <a
                            href={inv.hosted_invoice_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-muted-foreground hover:text-primary transition-colors"
                            title="View hosted invoice"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        {inv.invoice_pdf && (
                          <a
                            href={inv.invoice_pdf}
                            target="_blank"
                            rel="noreferrer"
                            className="text-muted-foreground hover:text-primary transition-colors"
                            title="Download PDF"
                          >
                            <FileText className="w-4 h-4" />
                          </a>
                        )}
                        {(inv.subscription_id || inv.customer_id) &&
                          (inv.subscription_status === "active" ||
                            inv.subscription_status === "trialing" ||
                            inv.subscription_status === "past_due") &&
                          !inv.cancel_at_period_end && (
                            <button
                              onClick={() => { setCancelMode("period_end"); setCancelTarget(inv); }}
                              className="text-muted-foreground hover:text-destructive transition-colors"
                              title="Cancel subscription"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        {showHidden ? (
                          <button
                            onClick={() => handleUnhide(inv.id)}
                            className="text-muted-foreground hover:text-primary transition-colors"
                            title="Restore (unhide) invoice"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => setHideTarget(inv)}
                            className="text-muted-foreground hover:text-destructive transition-colors"
                            title="Hide this invoice from view & reports"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Read-only feed from Stripe. Showing the most recent 100 invoices. No emails are sent to customers from this view.
      </p>

      <AlertDialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel subscription</AlertDialogTitle>
            <AlertDialogDescription>
              Cancel the subscription for{" "}
              <span className="font-medium text-foreground">
                {cancelTarget?.customer_name || cancelTarget?.customer_email || "this customer"}
              </span>
              ? Choose how this should take effect.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2 py-2">
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/40">
              <input
                type="radio"
                name="cancelMode"
                checked={cancelMode === "period_end"}
                onChange={() => setCancelMode("period_end")}
                className="mt-1"
              />
              <div>
                <div className="text-sm font-medium text-foreground">Cancel at period end</div>
                <div className="text-xs text-muted-foreground">
                  Customer keeps access until the end of the current billing period. No refund.
                </div>
              </div>
            </label>
            <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/40">
              <input
                type="radio"
                name="cancelMode"
                checked={cancelMode === "immediate"}
                onChange={() => setCancelMode("immediate")}
                className="mt-1"
              />
              <div>
                <div className="text-sm font-medium text-foreground">Cancel immediately</div>
                <div className="text-xs text-muted-foreground">
                  Subscription ends now. Access is revoked at next sync. No automatic refund.
                </div>
              </div>
            </label>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>Keep subscription</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleCancel(); }}
              disabled={cancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {cancelling ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Cancel subscription
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!hideTarget} onOpenChange={(o) => !o && setHideTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hide this Stripe invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              Hide invoice{" "}
              <span className="font-medium text-foreground">
                {hideTarget?.number || hideTarget?.id.slice(0, 14)}
              </span>{" "}
              for{" "}
              <span className="font-medium text-foreground">
                {hideTarget?.customer_name || hideTarget?.customer_email || "this customer"}
              </span>
              ? It will be removed from the Subscribers list and excluded from accounting reports.
              Stripe records are not modified — you can restore the invoice later via "Hidden".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleHide(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Hide invoice
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default StripeSubscribersTab;
