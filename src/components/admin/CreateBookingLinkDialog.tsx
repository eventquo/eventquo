import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Link as LinkIcon, FileText, ScrollText, ClipboardList, CreditCard, ChevronRight, ChevronLeft, Check, Copy, Send, DollarSign, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  tripName: string;
  clientEmail: string | null;
  onCreated: () => void;
}

interface PaymentTerm { id: string; label: string; deposit_percent: number; balance_due_days: number; is_default: boolean; }
interface AgreementTemplate { id: string; name: string; }
interface FormTemplate { id: string; name: string; }
interface InvoiceLineItem { id: string; label: string; price: number; has_quantity: boolean; unit_label: string | null; }
interface SelectedLineItem { line_item_id: string; label: string; price: number; quantity: number; }

const STEPS = [
  { key: "payment", label: "Payment Terms", icon: CreditCard },
  { key: "agreement", label: "Agreement", icon: ScrollText },
  { key: "form", label: "Intake Form", icon: ClipboardList },
  { key: "invoice", label: "Invoice", icon: DollarSign },
  { key: "review", label: "Review & Send", icon: Send },
];

const CreateBookingLinkDialog = ({ open, onOpenChange, tripId, tripName, clientEmail, onCreated }: Props) => {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  // Data
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerm[]>([]);
  const [agreementTemplates, setAgreementTemplates] = useState<AgreementTemplate[]>([]);
  const [forms, setForms] = useState<FormTemplate[]>([]);
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);

  // Selections
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>("");
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [appendixEnabled, setAppendixEnabled] = useState(false);
  const [appendixTitle, setAppendixTitle] = useState("Schedule A");
  const [appendixBody, setAppendixBody] = useState("");
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState<SelectedLineItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setGeneratedLink(null);

    const fetchAll = async () => {
      const [{ data: pt }, { data: at }, { data: f }, { data: li }] = await Promise.all([
        supabase.from("payment_terms" as any).select("id, label, deposit_percent, balance_due_days, is_default").order("sort_order") as any,
        supabase.from("agreement_templates").select("id, name").order("name"),
        supabase.from("forms").select("id, name").eq("form_type", "internal").eq("is_active", true).order("name"),
        supabase.from("invoice_line_items").select("id, label, price, has_quantity, unit_label").eq("is_active", true).order("sort_order"),
      ]);
      const terms = (pt as PaymentTerm[]) || [];
      setPaymentTerms(terms);
      setAgreementTemplates((at as AgreementTemplate[]) || []);
      setForms((f as FormTemplate[]) || []);
      setLineItems((li as InvoiceLineItem[]) || []);

      // Pre-select defaults
      const defaultTerm = terms.find(t => t.is_default);
      if (defaultTerm) setSelectedTermId(defaultTerm.id);
      else if (terms.length > 0) setSelectedTermId(terms[0].id);
    };
    fetchAll();
  }, [open]);

  const resetForm = () => {
    setStep(0);
    setSelectedTermId("");
    setSelectedAgreementId("");
    setSelectedFormId("");
    setAppendixEnabled(false);
    setAppendixTitle("Schedule A");
    setAppendixBody("");
    setSelectedInvoiceItems([]);
    setGeneratedLink(null);
  };

  const handleGenerate = async () => {
    if (!user) return;
    setSaving(true);

    const { data, error } = await (supabase.from("booking_links" as any) as any).insert({
      trip_id: tripId,
      payment_term_id: selectedTermId || null,
      agreement_template_id: selectedAgreementId || null,
      form_id: selectedFormId || null,
      appendix_enabled: appendixEnabled,
      appendix_title: appendixEnabled ? appendixTitle.trim() : null,
      appendix_body: appendixEnabled ? appendixBody.trim() : null,
      invoice_items: selectedInvoiceItems.length > 0 ? selectedInvoiceItems : null,
      created_by: user.id,
    }).select("token").single();

    setSaving(false);

    if (error || !data) {
      toast.error("Failed to create booking link");
      return;
    }

    const link = `${window.location.origin}/book/${(data as any).token}`;
    setGeneratedLink(link);

    // Auto-update event status to "booking"
    await supabase.from("trips").update({ status: "booking" }).eq("id", tripId);

    onCreated();
    toast.success("Booking link created!");
  };

  const copyLink = () => {
    if (!generatedLink) return;
    navigator.clipboard.writeText(generatedLink);
    toast.success("Link copied to clipboard");
  };

  const selectedTerm = paymentTerms.find(t => t.id === selectedTermId);
  const selectedAgreement = agreementTemplates.find(a => a.id === selectedAgreementId);
  const selectedForm = forms.find(f => f.id === selectedFormId);

  const canProceed = () => {
    if (step === 0) return !!selectedTermId;
    return true;
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <LinkIcon className="w-5 h-5 text-accent" /> Create Booking Link
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-sans mt-1">{tripName}</p>
        </DialogHeader>

        {/* Step indicator */}
        {!generatedLink && (
          <div className="flex items-center gap-1 mb-2">
            {STEPS.map((s, i) => (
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
            {/* Step 0: Payment Terms */}
            {step === 0 && (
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

            {/* Step 1: Agreement */}
            {step === 1 && (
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
                    <Textarea
                      placeholder="Custom terms, conditions, or specifications…"
                      value={appendixBody}
                      onChange={(e) => setAppendixBody(e.target.value)}
                      rows={4}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Form */}
            {step === 2 && (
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
                {forms.length === 0 && (
                  <p className="text-xs text-muted-foreground">No internal forms available. Create one in the Forms section first.</p>
                )}
              </div>
            )}

            {/* Step 3: Invoice */}
            {step === 3 && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Invoice Line Items</label>
                {lineItems.length === 0 ? (
                  <div className="text-center py-6 border border-dashed border-border rounded-sm">
                    <p className="text-sm text-muted-foreground mb-2">No line items configured.</p>
                    <p className="text-xs text-muted-foreground">Go to Settings → Invoice Line Items to create them.</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      {selectedInvoiceItems.map((si, idx) => (
                        <div key={idx} className="flex items-center gap-2 p-2 bg-muted/50 rounded-sm text-xs">
                          <span className="flex-1 font-medium text-foreground">{si.label}</span>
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
                    {selectedInvoiceItems.length > 0 && (
                      <div className="text-right text-sm font-semibold text-foreground pt-1">
                        Total: ${selectedInvoiceItems.reduce((sum, i) => sum + i.quantity * Number(i.price), 0).toFixed(2)}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Step 4: Review */}
            {step === 4 && (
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
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <ClipboardList className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Intake Form</p>
                      <p className="text-xs text-muted-foreground">{selectedForm?.name || "None"}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-3 bg-muted/50 rounded-sm">
                    <DollarSign className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-foreground">Invoice</p>
                      <p className="text-xs text-muted-foreground">
                        {selectedInvoiceItems.length > 0
                          ? `${selectedInvoiceItems.length} item${selectedInvoiceItems.length > 1 ? "s" : ""} — $${selectedInvoiceItems.reduce((s, i) => s + i.quantity * Number(i.price), 0).toFixed(2)}`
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

              {step < 4 ? (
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
