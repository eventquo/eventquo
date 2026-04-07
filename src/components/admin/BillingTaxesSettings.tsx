import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2, Loader2, Star, Save, Percent, CreditCard, CalendarClock } from "lucide-react";
import { toast } from "sonner";

/* ────────────────────── Types ────────────────────── */

interface OrgFees {
  id: string;
  org_id: string;
  tax_rate: number;
  management_fee_rate: number;
  tax_label: string;
}

interface PaymentTerm {
  id: string;
  label: string;
  deposit_percent: number;
  balance_due_days: number;
  description: string | null;
  is_default: boolean;
  sort_order: number;
  schedule_type: string;
}

const TAX_PRESETS = [
  { label: "Tax", value: "Tax" },
  { label: "GST", value: "GST" },
  { label: "HST", value: "HST" },
  { label: "VAT", value: "VAT" },
  { label: "Sales Tax", value: "Sales Tax" },
  { label: "IVA", value: "IVA" },
  { label: "GST + PST", value: "GST + PST" },
  { label: "Custom", value: "__custom__" },
];

/* ────────────────────── Component ────────────────────── */

const BillingTaxesSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();

  // Fees state
  const [fees, setFees] = useState<OrgFees | null>(null);
  const [feesLoading, setFeesLoading] = useState(true);
  const [feesSaving, setFeesSaving] = useState(false);
  const [taxRate, setTaxRate] = useState("");
  const [taxLabel, setTaxLabel] = useState("Tax");
  const [customTaxLabel, setCustomTaxLabel] = useState("");
  const [mgmtRate, setMgmtRate] = useState("");

  // Payment terms state
  const [terms, setTerms] = useState<PaymentTerm[]>([]);
  const [termsLoading, setTermsLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [termSaving, setTermSaving] = useState(false);
  const [form, setForm] = useState({
    label: "",
    deposit_percent: "30",
    balance_due_days: "30",
    description: "",
    schedule_type: "fixed",
  });

  /* ── Fetch ── */

  const fetchFees = async () => {
    if (!orgId) return;
    setFeesLoading(true);
    const { data } = await (supabase.from("org_fees" as any).select("*").eq("org_id", orgId).maybeSingle() as any);
    const f = data as OrgFees | null;
    setFees(f);
    setTaxRate(f?.tax_rate?.toString() || "0");
    setMgmtRate(f?.management_fee_rate?.toString() || "0");
    const lbl = f?.tax_label || "Tax";
    const isPreset = TAX_PRESETS.some((p) => p.value === lbl && p.value !== "__custom__");
    if (isPreset) {
      setTaxLabel(lbl);
      setCustomTaxLabel("");
    } else {
      setTaxLabel("__custom__");
      setCustomTaxLabel(lbl);
    }
    setFeesLoading(false);
  };

  const fetchTerms = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("payment_terms" as any).select("*").eq("org_id", orgId).order("sort_order") as any);
    setTerms((data as PaymentTerm[]) || []);
    setTermsLoading(false);
  };

  useEffect(() => {
    if (orgId) {
      fetchFees();
      fetchTerms();
    }
  }, [orgId]);

  /* ── Save fees ── */

  const saveFees = async () => {
    if (!orgId) { toast.error("Could not determine your organization"); return; }
    setFeesSaving(true);
    const resolvedLabel = taxLabel === "__custom__" ? (customTaxLabel.trim() || "Tax") : taxLabel;
    const payload = {
      tax_rate: parseFloat(taxRate) || 0,
      management_fee_rate: parseFloat(mgmtRate) || 0,
      tax_label: resolvedLabel,
    };

    let error: any = null;
    if (fees) {
      const res = await (supabase.from("org_fees" as any) as any).update(payload).eq("id", fees.id);
      error = res.error;
    } else {
      const res = await (supabase.from("org_fees" as any) as any).insert({ ...payload, org_id: orgId });
      error = res.error;
    }
    if (error) {
      toast.error("Failed to save");
      console.error(error);
    } else {
      toast.success("Tax & fee settings saved");
    }
    setFeesSaving(false);
    fetchFees();
  };

  /* ── Payment terms actions ── */

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setTermSaving(true);
    const { error } = await (supabase.from("payment_terms" as any) as any).insert({
      label: form.label.trim(),
      deposit_percent: parseFloat(form.deposit_percent) || 30,
      balance_due_days: parseInt(form.balance_due_days) || 30,
      description: form.description.trim() || null,
      schedule_type: form.schedule_type,
      org_id: orgId,
    });
    setTermSaving(false);
    if (error) { toast.error("Failed to add payment schedule"); return; }
    toast.success("Payment schedule added");
    setShowAdd(false);
    setForm({ label: "", deposit_percent: "30", balance_due_days: "30", description: "", schedule_type: "fixed" });
    fetchTerms();
  };

  const handleDeleteTerm = async (id: string) => {
    if (!window.confirm("Delete this payment schedule?")) return;
    await (supabase.from("payment_terms" as any) as any).delete().eq("id", id);
    toast.success("Payment schedule deleted");
    fetchTerms();
  };

  const handleSetDefault = async (id: string) => {
    await (supabase.from("payment_terms" as any) as any).update({ is_default: false }).eq("org_id", orgId);
    await (supabase.from("payment_terms" as any) as any).update({ is_default: true }).eq("id", id);
    toast.success("Default payment schedule updated");
    fetchTerms();
  };

  /* ── Loading state ── */

  if (feesLoading || termsLoading || orgLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* ═══════════════ TAX & FEES SECTION ═══════════════ */}
      <section>
        <div className="flex items-center gap-2.5 mb-1">
          <Percent className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-serif font-semibold text-foreground">Tax & Fees</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-6 ml-[30px]">
          Configure your tax type and rate, plus any management or service fees.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
          {/* Tax label */}
          <div>
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Tax Type</label>
            <Select value={taxLabel} onValueChange={setTaxLabel}>
              <SelectTrigger>
                <SelectValue placeholder="Select tax type" />
              </SelectTrigger>
              <SelectContent>
                {TAX_PRESETS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {taxLabel === "__custom__" && (
              <Input
                className="mt-2"
                placeholder="e.g. IGST, QST…"
                value={customTaxLabel}
                onChange={(e) => setCustomTaxLabel(e.target.value)}
              />
            )}
          </div>

          {/* Tax rate */}
          <div>
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Tax Rate (%)</label>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder="e.g. 13"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Applied to invoices & vendor costs</p>
          </div>

          {/* Management fee */}
          <div>
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Management Fee (%)</label>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder="e.g. 15"
              value={mgmtRate}
              onChange={(e) => setMgmtRate(e.target.value)}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Your fee on total vendor costs</p>
          </div>
        </div>

        <Button onClick={saveFees} disabled={feesSaving} className="gap-2 mt-5">
          {feesSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Tax & Fees
        </Button>
      </section>

      <Separator />

      {/* ═══════════════ PAYMENT SCHEDULES SECTION ═══════════════ */}
      <section>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-serif font-semibold text-foreground">Payment Schedules</h2>
          </div>
          <Button size="sm" onClick={() => setShowAdd(true)} className="gap-1.5">
            <Plus className="w-4 h-4" /> Add Schedule
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mb-6 ml-[30px]">
          Define deposit amounts, balance due dates, or monthly installment plans for booking links.
        </p>

        {terms.length === 0 && !showAdd && (
          <div className="text-center py-10 border border-dashed border-border rounded-sm">
            <p className="text-sm text-muted-foreground mb-3">No payment schedules defined yet.</p>
            <Button size="sm" variant="outline" onClick={() => setShowAdd(true)} className="gap-1.5">
              <Plus className="w-4 h-4" /> Create your first schedule
            </Button>
          </div>
        )}

        <div className="space-y-3">
          {terms.map((term) => (
            <div key={term.id} className="flex items-center justify-between p-4 border border-border rounded-sm bg-card">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-foreground">{term.label}</p>
                  {term.is_default && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-accent/10 text-accent rounded-full border border-accent/20">
                      <Star className="w-3 h-3" /> Default
                    </span>
                  )}
                  <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider bg-muted text-muted-foreground rounded-full">
                    {term.schedule_type === "monthly" ? "Monthly" : "Fixed"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {term.deposit_percent}% deposit
                  {term.schedule_type === "monthly"
                    ? " · Remaining balance split into monthly installments until the event"
                    : ` · Balance due ${term.balance_due_days} days before event`}
                </p>
                {term.description && <p className="text-xs text-muted-foreground mt-1 italic">{term.description}</p>}
              </div>
              <div className="flex items-center gap-2 ml-4 shrink-0">
                {!term.is_default && (
                  <Button size="sm" variant="ghost" onClick={() => handleSetDefault(term.id)} className="text-xs gap-1">
                    <Star className="w-3.5 h-3.5" /> Set Default
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => handleDeleteTerm(term.id)} className="text-destructive hover:text-destructive">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* ── Add form ── */}
        {showAdd && (
          <form onSubmit={handleAddTerm} className="mt-4 p-5 border border-border rounded-sm bg-card space-y-4">
            <Input
              placeholder="e.g. 50% Deposit / Monthly Installments"
              required
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
            />

            {/* Schedule type toggle */}
            <div>
              <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Schedule Type</label>
              <Select value={form.schedule_type} onValueChange={(v) => setForm({ ...form, schedule_type: v })}>
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixed — balance due by a set date</SelectItem>
                  <SelectItem value="monthly">Monthly — installments until event</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Deposit %</label>
                <Input type="number" min="0" max="100" value={form.deposit_percent} onChange={(e) => setForm({ ...form, deposit_percent: e.target.value })} />
              </div>
              {form.schedule_type === "fixed" && (
                <div>
                  <label className="text-xs font-sans text-muted-foreground mb-1 block">Balance due (days before event)</label>
                  <Input type="number" min="0" value={form.balance_due_days} onChange={(e) => setForm({ ...form, balance_due_days: e.target.value })} />
                </div>
              )}
              {form.schedule_type === "monthly" && (
                <div className="flex items-end">
                  <p className="text-xs text-muted-foreground pb-2">Remaining balance will be automatically divided into equal monthly payments from booking date until the event.</p>
                </div>
              )}
            </div>

            <Textarea
              placeholder="Optional description…"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
            />
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={termSaving}>
                {termSaving && <Loader2 className="w-4 h-4 animate-spin mr-1" />} Save
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

export default BillingTaxesSettings;
