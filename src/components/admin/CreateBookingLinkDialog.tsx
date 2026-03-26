import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Link as LinkIcon, FileText, ScrollText, ClipboardList, CreditCard, ChevronRight, ChevronLeft, Check, Copy, Send, DollarSign, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import RichTextEditor from "@/components/admin/RichTextEditor";

interface BookingLinkData {
  id: string;
  token: string;
  payment_term_id: string | null;
  agreement_template_id: string | null;
  form_id: string | null;
  appendix_enabled: boolean;
  appendix_title: string | null;
  appendix_body: string | null;
  invoice_items: any[] | null;
  signers: any[] | null;
  tax_rate: number | null;
  payment_method: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  tripName: string;
  clientEmail: string | null;
  onCreated: () => void;
  editingLink?: BookingLinkData | null;
}

interface PaymentTerm { id: string; label: string; deposit_percent: number; balance_due_days: number; is_default: boolean; }
interface AgreementTemplate { id: string; name: string; }
interface FormTemplate { id: string; name: string; }
interface InvoiceLineItem { id: string; label: string; price: number; has_quantity: boolean; unit_label: string | null; }
interface SelectedLineItem { line_item_id: string; label: string; price: number; quantity: number; is_custom?: boolean; }
interface ContactOption { id: string; first_name: string; last_name: string; email: string | null; }

const STEPS = [
  { key: "payment", label: "Payment Terms", icon: CreditCard },
  { key: "agreement", label: "Agreement", icon: ScrollText },
  { key: "signers", label: "Signers", icon: Users },
  { key: "form", label: "Intake Form", icon: ClipboardList },
  { key: "invoice", label: "Invoice", icon: DollarSign },
  { key: "review", label: "Review & Send", icon: Send },
];

const CreateBookingLinkDialog = ({ open, onOpenChange, tripId, tripName, clientEmail, onCreated, editingLink }: Props) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  // Data
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerm[]>([]);
  const [agreementTemplates, setAgreementTemplates] = useState<AgreementTemplate[]>([]);
  const [forms, setForms] = useState<FormTemplate[]>([]);
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [taxRate, setTaxRate] = useState(0);

  // Selections
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>("");
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [appendixEnabled, setAppendixEnabled] = useState(false);
  const [appendixTitle, setAppendixTitle] = useState("Schedule A");
  const [appendixBody, setAppendixBody] = useState("");
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState<SelectedLineItem[]>([]);
  const [selectedSigners, setSelectedSigners] = useState<string[]>([]);

  // Custom line item
  const [customLabel, setCustomLabel] = useState("");
  const [customPrice, setCustomPrice] = useState("");

  useEffect(() => {
    if (!open || !orgId) return;
    setStep(0);
    setGeneratedLink(null);

    const fetchAll = async () => {
      const [{ data: pt }, { data: at }, { data: f }, { data: li }] = await Promise.all([
        supabase.from("payment_terms" as any).select("id, label, deposit_percent, balance_due_days, is_default").eq("org_id", orgId).order("sort_order") as any,
        supabase.from("agreement_templates").select("id, name").eq("org_id", orgId).order("name"),
        supabase.from("forms").select("id, name").eq("org_id", orgId).eq("form_type", "internal").eq("is_active", true).order("name"),
        supabase.from("invoice_line_items").select("id, label, price, has_quantity, unit_label").eq("org_id", orgId).eq("is_active", true).order("sort_order"),
      ]);
      const terms = (pt as PaymentTerm[]) || [];
      setPaymentTerms(terms);
      setAgreementTemplates((at as AgreementTemplate[]) || []);
      setForms((f as FormTemplate[]) || []);
      setLineItems((li as InvoiceLineItem[]) || []);

      // Fetch event contacts (primary + associated)
      const { data: trip } = await supabase.from("trips").select("client_id").eq("id", tripId).maybeSingle();
      let allContacts: ContactOption[] = [];
      if (trip) {
        const { data: primary } = await supabase.from("clients").select("id, first_name, last_name, email").eq("id", trip.client_id).maybeSingle();
        const { data: tc } = await supabase.from("trip_clients").select("client_id, clients:client_id(id, first_name, last_name, email)").eq("trip_id", tripId);
        if (primary) allContacts.push(primary as ContactOption);
        if (tc) {
          for (const r of tc) {
            const c = (r as any).clients;
            if (c && c.id !== trip.client_id) allContacts.push(c as ContactOption);
          }
        }
        setContacts(allContacts);
      }

      // Fetch tax rate
      const { data: fees } = await (supabase.from("org_fees" as any).select("tax_rate").eq("org_id", orgId).maybeSingle() as any);
      setTaxRate(fees?.tax_rate || 0);

      // If editing, pre-fill selections
      if (editingLink) {
        setSelectedTermId(editingLink.payment_term_id || "");
        setSelectedAgreementId(editingLink.agreement_template_id || "");
        setSelectedFormId(editingLink.form_id || "");
        setAppendixEnabled(editingLink.appendix_enabled || false);
        setAppendixTitle(editingLink.appendix_title || "Schedule A");
        setAppendixBody(editingLink.appendix_body || "");
        setTaxRate(editingLink.tax_rate || fees?.tax_rate || 0);
        if (editingLink.invoice_items && Array.isArray(editingLink.invoice_items)) {
          setSelectedInvoiceItems(editingLink.invoice_items as SelectedLineItem[]);
        }
        if (editingLink.signers && Array.isArray(editingLink.signers)) {
          setSelectedSigners((editingLink.signers as any[]).map((s: any) => s.id));
        }
      } else {
        // Pre-select defaults for new link
        const defaultTerm = terms.find(t => t.is_default);
        if (defaultTerm) setSelectedTermId(defaultTerm.id);
        else if (terms.length > 0) setSelectedTermId(terms[0].id);
        // Default: all contacts are signers
        setSelectedSigners(allContacts.map(c => c.id));
      }
    };
    fetchAll();
  }, [open, tripId, orgId, editingLink]);

  const resetForm = () => {
    setStep(0);
    setSelectedTermId("");
    setSelectedAgreementId("");
    setSelectedFormId("");
    setAppendixEnabled(false);
    setAppendixTitle("Schedule A");
    setAppendixBody("");
    setSelectedInvoiceItems([]);
    setSelectedSigners([]);
    setCustomLabel("");
    setCustomPrice("");
    setGeneratedLink(null);
  };

  const addCustomLine = () => {
    if (!customLabel.trim() || !customPrice.trim()) return;
    setSelectedInvoiceItems(prev => [...prev, {
      line_item_id: `custom-${Date.now()}`,
      label: customLabel.trim(),
      price: parseFloat(customPrice) || 0,
      quantity: 1,
      is_custom: true,
    }]);
    setCustomLabel("");
    setCustomPrice("");
  };

  const subtotal = selectedInvoiceItems.reduce((sum, i) => sum + i.quantity * Number(i.price), 0);
  const taxAmount = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const invoiceTotal = subtotal + taxAmount;

  const handleGenerate = async () => {
    if (!user) return;
    setSaving(true);

    const signerData = contacts.filter(c => selectedSigners.includes(c.id)).map(c => ({
      id: c.id,
      name: `${c.first_name} ${c.last_name || ""}`.trim(),
      email: c.email,
    }));

    const payload = {
      trip_id: tripId,
      payment_term_id: selectedTermId || null,
      agreement_template_id: selectedAgreementId || null,
      form_id: selectedFormId || null,
      appendix_enabled: appendixEnabled,
      appendix_title: appendixEnabled ? appendixTitle.trim() : null,
      appendix_body: appendixEnabled ? appendixBody.trim() : null,
      invoice_items: selectedInvoiceItems.length > 0 ? selectedInvoiceItems : null,
      signers: signerData,
      tax_rate: taxRate,
    };

    let link: string;

    if (editingLink) {
      // Update existing
      const { error } = await (supabase.from("booking_links" as any) as any).update(payload).eq("id", editingLink.id);
      setSaving(false);
      if (error) {
        toast.error("Failed to update booking link");
        return;
      }
      link = `${window.location.origin}/book/${editingLink.token}`;
      toast.success("Booking link updated!");
    } else {
      // Create new
      const { data, error } = await (supabase.from("booking_links" as any) as any).insert({
        ...payload,
        created_by: user.id,
      }).select("token").single();
      setSaving(false);
      if (error || !data) {
        toast.error("Failed to create booking link");
        return;
      }
      link = `${window.location.origin}/book/${(data as any).token}`;
      // Auto-update event status to "booking"
      await supabase.from("trips").update({ status: "booking" }).eq("id", tripId);
      toast.success("Booking link created!");
    }

    setGeneratedLink(link);
    onCreated();
  };

  const copyLink = () => {
    if (!generatedLink) return;
    navigator.clipboard.writeText(generatedLink);
    toast.success("Link copied to clipboard");
  };

  const selectedTerm = paymentTerms.find(t => t.id === selectedTermId);
  const selectedAgreement = agreementTemplates.find(a => a.id === selectedAgreementId);
  const selectedForm = forms.find(f => f.id === selectedFormId);

  // Determine visible steps (skip signers if no agreement, skip form step label but keep it)
  const visibleSteps = STEPS.filter(s => {
    if (s.key === "signers" && !selectedAgreementId) return false;
    return true;
  });

  const currentStepKey = visibleSteps[step]?.key;

  const canProceed = () => {
    if (currentStepKey === "payment") return !!selectedTermId;
    return true;
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <LinkIcon className="w-5 h-5 text-accent" /> {editingLink ? "Edit Booking Link" : "Create Booking Link"}
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-sans mt-1">{tripName}</p>
        </DialogHeader>
          <p className="text-xs text-muted-foreground font-sans mt-1">{tripName}</p>
        </DialogHeader>

        {/* Step indicator */}
        {!generatedLink && (
          <div className="flex items-center gap-1 mb-2">
            {visibleSteps.map((s, i) => (
              <div key={s.key} className="flex items-center gap-1 flex-1">
                <button
                  type="button"
                  onClick={() => i <= step && setStep(i)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[10px] font-sans font-semibold uppercase tracking-wider transition-colors w-full ${
                    i === step
                      ? "bg-accent/10 text-accent border border-accent/20"
                      : i < step
                      ? "text-accent/70 bg-accent/5"
                      : "text-muted-foreground"
                  }`}
                >
                  <s.icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline truncate">{s.label}</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {generatedLink ? (
          /* Success state */
          <div className="text-center py-4 space-y-4">
            <div className="w-12 h-12 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-foreground">Booking link ready!</p>
            <div className="flex items-center gap-2 bg-muted rounded-md p-2">
              <Input readOnly value={generatedLink} className="text-xs flex-1 bg-transparent border-0 focus-visible:ring-0" />
              <Button size="sm" variant="outline" onClick={copyLink} className="shrink-0 gap-1.5">
                <Copy className="w-3.5 h-3.5" /> Copy
              </Button>
            </div>
            {clientEmail && (
              <p className="text-xs text-muted-foreground">
                Send this link to <span className="font-medium text-foreground">{clientEmail}</span>
              </p>
            )}
            <Button size="sm" onClick={() => { resetForm(); onOpenChange(false); }}>Done</Button>
          </div>
        ) : (
          <>
            {/* Step: Payment Terms */}
            {currentStepKey === "payment" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Select Payment Terms <span className="text-destructive">*</span></label>
                {paymentTerms.length === 0 ? (
                  <div className="text-center py-6 border border-dashed border-border rounded-sm">
                    <p className="text-sm text-muted-foreground mb-2">No payment terms configured.</p>
                    <p className="text-xs text-muted-foreground">Go to Settings → Payment Terms to create one.</p>
                  </div>
                ) : (
                  <Select value={selectedTermId} onValueChange={setSelectedTermId}>
                    <SelectTrigger><SelectValue placeholder="Choose payment terms…" /></SelectTrigger>
                    <SelectContent>
                      {paymentTerms.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.label} ({t.deposit_percent}% deposit)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {selectedTerm && (
                  <div className="p-3 bg-muted/50 rounded-sm text-xs text-muted-foreground">
                    <p><span className="font-medium text-foreground">{selectedTerm.deposit_percent}%</span> deposit required upfront</p>
                    <p>Balance due <span className="font-medium text-foreground">{selectedTerm.balance_due_days} days</span> before event</p>
                  </div>
                )}
              </div>
            )}

            {/* Step: Agreement */}
            {currentStepKey === "agreement" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Agreement Template</label>
                <Select value={selectedAgreementId} onValueChange={setSelectedAgreementId}>
                  <SelectTrigger><SelectValue placeholder="Select an agreement (optional)…" /></SelectTrigger>
                  <SelectContent>
                    {agreementTemplates.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="flex items-center gap-3 pt-2">
                  <Switch checked={appendixEnabled} onCheckedChange={setAppendixEnabled} />
                  <label className="text-sm font-sans text-foreground">Add Appendix / Schedule</label>
                </div>

                {appendixEnabled && (
                  <div className="space-y-2 pl-1 border-l-2 border-accent/20 ml-1">
                    <Input
                      placeholder="Appendix title (e.g. Schedule A)"
                      value={appendixTitle}
                      onChange={(e) => setAppendixTitle(e.target.value)}
                    />
                    <RichTextEditor
                      content={appendixBody}
                      onChange={setAppendixBody}
                      placeholder="Custom terms, conditions, or specifications…"
                      compact
                    />
                  </div>
                )}
              </div>
            )}

            {/* Step: Signers */}
            {currentStepKey === "signers" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Who will sign this agreement?</label>
                <p className="text-xs text-muted-foreground">Select the contacts who need to sign. Their names will appear at the top of the agreement.</p>
                {contacts.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">No contacts associated with this event.</p>
                ) : (
                  <div className="space-y-2 mt-2">
                    {contacts.map((c) => (
                      <label key={c.id} className="flex items-center gap-3 p-3 rounded-md border border-border hover:bg-muted/50 cursor-pointer transition-colors">
                        <Checkbox
                          checked={selectedSigners.includes(c.id)}
                          onCheckedChange={(checked) => {
                            setSelectedSigners(prev =>
                              checked ? [...prev, c.id] : prev.filter(id => id !== c.id)
                            );
                          }}
                        />
                        <div>
                          <p className="text-sm font-medium text-foreground">{c.first_name} {c.last_name || ""}</p>
                          {c.email && <p className="text-xs text-muted-foreground">{c.email}</p>}
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Step: Form */}
            {currentStepKey === "form" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Intake Form</label>
                <Select value={selectedFormId} onValueChange={setSelectedFormId}>
                  <SelectTrigger><SelectValue placeholder="Select an intake form (optional)…" /></SelectTrigger>
                  <SelectContent>
                    {forms.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Leave empty to skip the intake form step in the booking wizard.</p>
                {forms.length === 0 && (
                  <p className="text-xs text-muted-foreground">No internal forms available. Create one in the Forms section first.</p>
                )}
              </div>
            )}

            {/* Step: Invoice */}
            {currentStepKey === "invoice" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Invoice Line Items</label>
                
                {/* Existing line items */}
                <div className="space-y-2">
                  {selectedInvoiceItems.map((si, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 bg-muted/50 rounded-sm text-xs">
                      <span className="flex-1 font-medium text-foreground">
                        {si.label}
                        {si.is_custom && <span className="text-muted-foreground ml-1">(custom)</span>}
                      </span>
                      <Input
                        type="number"
                        min={1}
                        value={si.quantity}
                        onChange={(e) => {
                          const updated = [...selectedInvoiceItems];
                          updated[idx] = { ...updated[idx], quantity: Math.max(1, parseInt(e.target.value) || 1) };
                          setSelectedInvoiceItems(updated);
                        }}
                        className="w-16 h-7 text-xs"
                      />
                      <span className="text-muted-foreground whitespace-nowrap">× ${Number(si.price).toFixed(2)}</span>
                      <span className="font-medium text-foreground whitespace-nowrap">${(si.quantity * Number(si.price)).toFixed(2)}</span>
                      <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => {
                        setSelectedInvoiceItems(prev => prev.filter((_, i) => i !== idx));
                      }}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                </div>

                {/* Add from existing line items */}
                {lineItems.length > 0 && (
                  <Select onValueChange={(id) => {
                    const item = lineItems.find(l => l.id === id);
                    if (item) {
                      setSelectedInvoiceItems(prev => [...prev, { line_item_id: item.id, label: item.label, price: item.price, quantity: 1 }]);
                    }
                  }}>
                    <SelectTrigger className="text-xs"><SelectValue placeholder="Add a line item…" /></SelectTrigger>
                    <SelectContent>
                      {lineItems.map((li) => (
                        <SelectItem key={li.id} value={li.id}>{li.label} — ${Number(li.price).toFixed(2)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {/* Custom line item */}
                <div className="border border-dashed border-border rounded-sm p-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Add Custom Line Item</p>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Description"
                      value={customLabel}
                      onChange={(e) => setCustomLabel(e.target.value)}
                      className="text-xs flex-1"
                    />
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="Price"
                      value={customPrice}
                      onChange={(e) => setCustomPrice(e.target.value)}
                      className="text-xs w-24"
                    />
                    <Button type="button" size="sm" variant="outline" onClick={addCustomLine} disabled={!customLabel.trim() || !customPrice.trim()} className="gap-1 text-xs h-9">
                      <Plus className="w-3 h-3" /> Add
                    </Button>
                  </div>
                </div>

                {/* Totals */}
                {selectedInvoiceItems.length > 0 && (
                  <div className="border-t border-border pt-2 space-y-1 text-sm text-right">
                    <div className="flex justify-end gap-4">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-medium text-foreground">${subtotal.toFixed(2)}</span>
                    </div>
                    {taxRate > 0 && (
                      <div className="flex justify-end gap-4">
                        <span className="text-muted-foreground">Sales Tax ({taxRate}%)</span>
                        <span className="font-medium text-foreground">${taxAmount.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-end gap-4 pt-1 border-t border-border">
                      <span className="font-bold text-foreground">Total</span>
                      <span className="font-bold text-foreground">${invoiceTotal.toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step: Review */}
            {currentStepKey === "review" && (
              <div className="space-y-3">
                <p className="text-xs font-sans text-muted-foreground mb-2">Review your booking link configuration:</p>
                <div className="space-y-2">
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <CreditCard className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Payment Terms</p>
                      <p className="text-xs text-muted-foreground">{selectedTerm?.label || "Not selected"}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <ScrollText className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Agreement</p>
                      <p className="text-xs text-muted-foreground">{selectedAgreement?.name || "None"}</p>
                      {appendixEnabled && <p className="text-xs text-muted-foreground mt-0.5">+ {appendixTitle}</p>}
                      {selectedSigners.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Signers: {contacts.filter(c => selectedSigners.includes(c.id)).map(c => `${c.first_name} ${c.last_name || ""}`).join(", ")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <ClipboardList className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Intake Form</p>
                      <p className="text-xs text-muted-foreground">{selectedForm?.name || "Skipped"}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <DollarSign className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Invoice</p>
                      <p className="text-xs text-muted-foreground">
                        {selectedInvoiceItems.length > 0
                          ? `${selectedInvoiceItems.length} item${selectedInvoiceItems.length > 1 ? "s" : ""} — $${invoiceTotal.toFixed(2)}`
                          : "None"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep(s => s - 1)}
                disabled={step === 0}
                className="gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>

              {step < visibleSteps.length - 1 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStep(s => s + 1)}
                  disabled={!canProceed()}
                  className="gap-1.5"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={handleGenerate}
                  disabled={saving || !selectedTermId}
                  className="gap-1.5"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <LinkIcon className="w-4 h-4" />}
                  Generate Link
                </Button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateBookingLinkDialog;
