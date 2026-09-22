import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2, Loader2, Star, Save, Receipt, Percent, CalendarClock, Globe } from "lucide-react";
import { toast } from "sonner";

type TaxCountry = "US" | "CA" | "AU" | "AE";

const COUNTRIES: { value: TaxCountry; label: string; flag: string; authority: string; currency: string }[] = [
  { value: "US", label: "United States", flag: "🇺🇸", authority: "IRS — Schedule C, 1099-NEC, Sales Tax", currency: "USD" },
  { value: "CA", label: "Canada", flag: "🇨🇦", authority: "CRA — T2125, GST/HST, T4A", currency: "CAD" },
  { value: "AU", label: "Australia", flag: "🇦🇺", authority: "ATO — BAS, PAYG, TPAR", currency: "AUD" },
  { value: "AE", label: "United Arab Emirates", flag: "🇦🇪", authority: "FTA — VAT (5%), Corporate Tax", currency: "AED" },
];

/* ────────────────────── Types ────────────────────── */

interface OrgTax {
  id: string;
  org_id: string;
  label: string;
  rate: number;
  sort_order: number;
}

interface OrgFees {
  id: string;
  org_id: string;
  management_fee_rate: number;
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

const TAX_PRESETS = ["GST", "PST", "HST", "VAT", "Sales Tax", "IVA", "QST", "IGST", "Tax"];

/* ────────────────────── Component ────────────────────── */

const BillingTaxesSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();

  // Taxes
  const [taxes, setTaxes] = useState<OrgTax[]>([]);
  const [taxesLoading, setTaxesLoading] = useState(true);
  const [newTaxLabel, setNewTaxLabel] = useState("GST");
  const [newTaxRate, setNewTaxRate] = useState("");
  const [addingTax, setAddingTax] = useState(false);

  // Mgmt fee
  const [fees, setFees] = useState<OrgFees | null>(null);
  const [feesLoading, setFeesLoading] = useState(true);
  const [feesSaving, setFeesSaving] = useState(false);
  const [mgmtRate, setMgmtRate] = useState("");

  // Payment terms
  const [terms, setTerms] = useState<PaymentTerm[]>([]);
  const [termsLoading, setTermsLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [termSaving, setTermSaving] = useState(false);
  const [form, setForm] = useState({ label: "", deposit_percent: "30", balance_due_days: "30", description: "", schedule_type: "fixed" });

  // Tax country
  const [taxCountry, setTaxCountry] = useState<TaxCountry>("US");
  const [countryLoading, setCountryLoading] = useState(true);

  /* ── Fetch ── */

  const fetchTaxes = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("org_taxes" as any).select("*").eq("org_id", orgId).order("sort_order") as any);
    setTaxes((data as OrgTax[]) || []);
    setTaxesLoading(false);
  };

  const fetchFees = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("org_fees" as any).select("*").eq("org_id", orgId).maybeSingle() as any);
    const f = data as OrgFees | null;
    setFees(f);
    setMgmtRate(f?.management_fee_rate?.toString() || "0");
    setFeesLoading(false);
  };

  const fetchTerms = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("payment_terms" as any).select("*").eq("org_id", orgId).order("sort_order") as any);
    setTerms((data as PaymentTerm[]) || []);
    setTermsLoading(false);
  };

  const fetchCountry = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("organizations") as any).select("tax_country").eq("id", orgId).maybeSingle();
    const c = (data as any)?.tax_country;
    if (c === "US" || c === "CA" || c === "AU" || c === "AE") setTaxCountry(c);
    setCountryLoading(false);
  };

  const saveCountry = async (next: TaxCountry) => {
    if (!orgId) return;
    const prev = taxCountry;
    setTaxCountry(next);
    const nextCurrency = COUNTRIES.find(c => c.value === next)?.currency || "USD";
    const { error } = await (supabase.from("organizations") as any)
      .update({ tax_country: next, currency: nextCurrency })
      .eq("id", orgId);
    if (error) {
      setTaxCountry(prev);
      toast.error("Could not update jurisdiction");
    } else {
      const label = COUNTRIES.find(c => c.value === next)?.label;
      toast.success(`Tax jurisdiction set to ${label} — invoices will now use ${nextCurrency}`);
    }
  };

  useEffect(() => {
    if (orgId) { fetchTaxes(); fetchFees(); fetchTerms(); fetchCountry(); }
  }, [orgId]);

  /* ── Tax actions ── */

  const handleAddTax = async () => {
    if (!orgId || !newTaxLabel.trim()) return;
    setAddingTax(true);
    const { error } = await (supabase.from("org_taxes" as any) as any).insert({
      org_id: orgId,
      label: newTaxLabel.trim(),
      rate: parseFloat(newTaxRate) || 0,
      sort_order: taxes.length,
    });
    setAddingTax(false);
    if (error) { toast.error("Failed to add tax"); console.error(error); return; }
    toast.success(`${newTaxLabel.trim()} added`);
    setNewTaxRate("");
    fetchTaxes();
  };

  const handleUpdateTaxRate = async (tax: OrgTax, newRate: string) => {
    await (supabase.from("org_taxes" as any) as any).update({ rate: parseFloat(newRate) || 0 }).eq("id", tax.id);
    fetchTaxes();
  };

  const handleDeleteTax = async (id: string) => {
    await (supabase.from("org_taxes" as any) as any).delete().eq("id", id);
    toast.success("Tax removed");
    fetchTaxes();
  };

  /* ── Mgmt fee ── */

  const saveFees = async () => {
    if (!orgId) return;
    setFeesSaving(true);
    const payload = { management_fee_rate: parseFloat(mgmtRate) || 0 };
    let error: any = null;
    if (fees) {
      const res = await (supabase.from("org_fees" as any) as any).update(payload).eq("id", fees.id);
      error = res.error;
    } else {
      const res = await (supabase.from("org_fees" as any) as any).insert({ ...payload, org_id: orgId, tax_rate: 0 });
      error = res.error;
    }
    if (error) { toast.error("Failed to save"); console.error(error); }
    else toast.success("Management fee saved");
    setFeesSaving(false);
    fetchFees();
  };

  /* ── Payment terms actions ── */

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setTermSaving(true);
    const { error } = await (supabase.from("payment_terms" as any) as any).insert({
      label: form.label.trim(), deposit_percent: parseFloat(form.deposit_percent) || 30,
      balance_due_days: parseInt(form.balance_due_days) || 30, description: form.description.trim() || null,
      schedule_type: form.schedule_type, org_id: orgId,
    });
    setTermSaving(false);
    if (error) { toast.error("Failed to add schedule"); return; }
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
    toast.success("Default updated");
    fetchTerms();
  };

  /* ── Loading ── */
  if (taxesLoading || feesLoading || termsLoading || orgLoading || countryLoading) {
    return <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>;
  }

  return (
    <div className="space-y-10">

      {/* ═══════════════ TAX JURISDICTION ═══════════════ */}
      <section>
        <div className="flex items-center gap-2.5 mb-1">
          <Globe className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-serif font-semibold text-foreground">Tax Jurisdiction</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-5 ml-[30px]">
          Sets which country's tax forms and reports the AI Report Generator uses (Schedule C, T2125, BAS, GST/HST, 1099-NEC, T4A, TPAR, etc.).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl">
          {COUNTRIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => saveCountry(c.value)}
              className={`text-left p-4 rounded-sm border transition-colors ${
                taxCountry === c.value
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:bg-muted"
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">{c.flag}</span>
                <span className="text-sm font-medium text-foreground">{c.label}</span>
                <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{c.currency}</span>
              </div>
              <p className="text-xs text-muted-foreground">{c.authority}</p>
            </button>
          ))}
        </div>
      </section>

      <Separator />

      {/* ═══════════════ TAXES ═══════════════ */}
      <section>
        <div className="flex items-center gap-2.5 mb-1">
          <Receipt className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-serif font-semibold text-foreground">Taxes</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-5 ml-[30px]">
          Add one or more taxes that apply to your invoices (e.g. GST + PST, or a single VAT).
        </p>

        {/* Existing taxes */}
        <div className="space-y-2.5 max-w-xl mb-4">
          {taxes.map((tax) => (
            <div key={tax.id} className="flex items-center gap-3 p-3 border border-border rounded-sm bg-card">
              <span className="text-sm font-medium text-foreground min-w-[80px]">{tax.label}</span>
              <Input
                type="number" step="0.01" min="0" max="100"
                className="w-24"
                defaultValue={tax.rate.toString()}
                onBlur={(e) => handleUpdateTaxRate(tax, e.target.value)}
              />
              <span className="text-xs text-muted-foreground">%</span>
              <div className="flex-1" />
              <Button size="sm" variant="ghost" onClick={() => handleDeleteTax(tax.id)} className="text-destructive hover:text-destructive h-8 w-8 p-0">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>

        {/* Add new tax */}
        <div className="flex items-end gap-3 max-w-xl">
          <div className="flex-1">
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Tax Name</label>
            <Select value={newTaxLabel} onValueChange={setNewTaxLabel}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TAX_PRESETS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                <SelectItem value="__custom__">Custom…</SelectItem>
              </SelectContent>
            </Select>
            {newTaxLabel === "__custom__" && (
              <Input className="mt-2" placeholder="e.g. Municipal Tax" onChange={(e) => setNewTaxLabel(e.target.value || "__custom__")} />
            )}
          </div>
          <div className="w-24">
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Rate %</label>
            <Input type="number" step="0.01" min="0" max="100" placeholder="5" value={newTaxRate} onChange={(e) => setNewTaxRate(e.target.value)} />
          </div>
          <Button onClick={handleAddTax} disabled={addingTax} size="sm" className="gap-1.5 mb-0">
            {addingTax ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add Tax
          </Button>
        </div>
      </section>

      <Separator />

      {/* ═══════════════ MANAGEMENT FEE ═══════════════ */}
      <section>
        <div className="flex items-center gap-2.5 mb-1">
          <Percent className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-serif font-semibold text-foreground">Management Fee</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-5 ml-[30px]">
          Your service fee calculated on total company costs for each event.
        </p>

        <div className="flex items-end gap-3 max-w-sm">
          <div className="flex-1">
            <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Fee Rate (%)</label>
            <Input type="number" step="0.01" min="0" max="100" placeholder="e.g. 15" value={mgmtRate} onChange={(e) => setMgmtRate(e.target.value)} />
          </div>
          <Button onClick={saveFees} disabled={feesSaving} className="gap-2">
            {feesSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </Button>
        </div>
      </section>

      <Separator />

      {/* ═══════════════ PAYMENT SCHEDULES ═══════════════ */}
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
            <Button size="sm" variant="outline" onClick={() => setShowAdd(true)} className="gap-1.5"><Plus className="w-4 h-4" /> Create your first schedule</Button>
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
                  <Button size="sm" variant="ghost" onClick={() => handleSetDefault(term.id)} className="text-xs gap-1"><Star className="w-3.5 h-3.5" /> Set Default</Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => handleDeleteTerm(term.id)} className="text-destructive hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          ))}
        </div>

        {showAdd && (
          <form onSubmit={handleAddTerm} className="mt-4 p-5 border border-border rounded-sm bg-card space-y-4">
            <Input placeholder="e.g. 50% Deposit / Monthly Installments" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            <div>
              <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Schedule Type</label>
              <Select value={form.schedule_type} onValueChange={(v) => setForm({ ...form, schedule_type: v })}>
                <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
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
              {form.schedule_type === "fixed" ? (
                <div>
                  <label className="text-xs font-sans text-muted-foreground mb-1 block">Balance due (days before event)</label>
                  <Input type="number" min="0" value={form.balance_due_days} onChange={(e) => setForm({ ...form, balance_due_days: e.target.value })} />
                </div>
              ) : (
                <div className="flex items-end">
                  <p className="text-xs text-muted-foreground pb-2">Remaining balance will be automatically divided into equal monthly payments from booking date until the event.</p>
                </div>
              )}
            </div>
            <Textarea placeholder="Optional description…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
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
