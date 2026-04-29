import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Link as LinkIcon, FileText, ScrollText, ClipboardList, CreditCard, ChevronRight, ChevronLeft, ChevronUp, ChevronDown, Check, Copy, Send, DollarSign, Plus, Trash2, Users, Eye } from "lucide-react";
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
  manual_input_values: Record<string, string> | null;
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
interface AgreementTemplate { id: string; name: string; body: string; }
interface FormTemplate { id: string; name: string; }
interface InvoiceLineItem { id: string; label: string; price: number; has_quantity: boolean; unit_label: string | null; }
interface SelectedLineItem { line_item_id: string; label: string; price: number; quantity: number; is_custom?: boolean; }
interface ContactOption { id: string; first_name: string; last_name: string; email: string | null; }

const STEPS = [
  { key: "invoice", label: "Invoice & Terms", icon: DollarSign },
  { key: "form", label: "Intake Form", icon: ClipboardList },
  { key: "agreement", label: "Agreement", icon: ScrollText },
  { key: "signers", label: "Signers", icon: Users },
  { key: "review", label: "Review & Send", icon: Send },
];

/** Extract [[manual_input]] tag names */
const extractManualTags = (body: string): string[] => {
  if (!body) return [];
  const regex = /\[\[([^\]]+)\]\]/g;
  const tags = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) tags.add(match[1]);
  return Array.from(tags);
};

/** Replace [[tags]] with values, highlighting unfilled */
const replaceManualTags = (body: string, values: Record<string, string>): string => {
  return body.replace(/\[\[([^\]]+)\]\]/g, (_, name) => {
    const val = values[name]?.trim();
    if (val) return `<span style="background:#d1fae5;padding:2px 4px;border-radius:3px;">${val}</span>`;
    return `<span style="background:#fef9c3;padding:2px 6px;border-radius:3px;border:1px dashed #ca8a04;color:#92400e;font-style:italic;">[[${name}]]</span>`;
  });
};

/** Build an HTML invoice table */
const buildInvoiceTableHtml = (items: SelectedLineItem[], taxRate: number): string => {
  if (items.length === 0) return "";
  const subtotal = items.reduce((s, i) => s + i.quantity * Number(i.price), 0);
  const tax = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const total = subtotal + tax;
  let html = `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:1em 0">`;
  html += `<thead><tr style="border-bottom:2px solid #e5e7eb;text-align:left"><th style="padding:8px 4px">Item</th><th style="padding:8px 4px;text-align:center">Qty</th><th style="padding:8px 4px;text-align:right">Price</th><th style="padding:8px 4px;text-align:right">Total</th></tr></thead><tbody>`;
  for (const item of items) {
    html += `<tr style="border-bottom:1px solid #f3f4f6"><td style="padding:6px 4px">${item.label}</td><td style="padding:6px 4px;text-align:center">${item.quantity}</td><td style="padding:6px 4px;text-align:right">$${Number(item.price).toFixed(2)}</td><td style="padding:6px 4px;text-align:right">$${(item.quantity * Number(item.price)).toFixed(2)}</td></tr>`;
  }
  html += `</tbody><tfoot>`;
  html += `<tr><td colspan="3" style="padding:6px 4px;text-align:right;font-weight:600">Subtotal</td><td style="padding:6px 4px;text-align:right">$${subtotal.toFixed(2)}</td></tr>`;
  if (taxRate > 0) html += `<tr><td colspan="3" style="padding:6px 4px;text-align:right">Tax (${taxRate}%)</td><td style="padding:6px 4px;text-align:right">$${tax.toFixed(2)}</td></tr>`;
  html += `<tr style="border-top:2px solid #e5e7eb"><td colspan="3" style="padding:8px 4px;text-align:right;font-weight:700">Total</td><td style="padding:8px 4px;text-align:right;font-weight:700">$${total.toFixed(2)}</td></tr>`;
  html += `</tfoot></table>`;
  return html;
};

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

  // Context for token replacement
  const [tripInfo, setTripInfo] = useState<any>(null);
  const [orgName, setOrgName] = useState("");
  const [clientInfo, setClientInfo] = useState<any>(null);

  // Selections
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>("");
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [appendixEnabled, setAppendixEnabled] = useState(false);
  const [appendixTitle, setAppendixTitle] = useState("Schedule A");
  const [appendixBody, setAppendixBody] = useState("");
  const [selectedInvoiceItems, setSelectedInvoiceItems] = useState<SelectedLineItem[]>([]);
  const [selectedSigners, setSelectedSigners] = useState<string[]>([]);
  const [manualInputValues, setManualInputValues] = useState<Record<string, string>>({});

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
        supabase.from("agreement_templates" as any).select("id, name, body").eq("org_id", orgId).order("name") as any,
        supabase.from("forms").select("id, name").eq("org_id", orgId).eq("form_type", "internal").eq("is_active", true).order("name"),
        supabase.from("invoice_line_items").select("id, label, price, has_quantity, unit_label").eq("org_id", orgId).eq("is_active", true).order("sort_order"),
      ]);
      const terms = (pt as PaymentTerm[]) || [];
      setPaymentTerms(terms);
      setAgreementTemplates((at as AgreementTemplate[]) || []);
      setForms((f as FormTemplate[]) || []);
      setLineItems((li as InvoiceLineItem[]) || []);

      // Fetch event + client info for standard tokens
      const { data: trip } = await supabase.from("trips").select("name, destination, start_date, end_date, client_id, org_id").eq("id", tripId).maybeSingle();
      setTripInfo(trip);
      if (trip?.client_id) {
        const { data: client } = await supabase.from("clients").select("first_name, last_name, email, phone").eq("id", trip.client_id).maybeSingle();
        setClientInfo(client);
      }
      if (trip?.org_id) {
        const { data: org } = await supabase.from("organizations").select("name").eq("id", trip.org_id).maybeSingle();
        setOrgName((org as any)?.name || "");
      }

      // Fetch event contacts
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
        if (editingLink.manual_input_values) {
          setManualInputValues(editingLink.manual_input_values);
        }
      } else {
        const defaultTerm = terms.find(t => t.is_default);
        if (defaultTerm) setSelectedTermId(defaultTerm.id);
        else if (terms.length > 0) setSelectedTermId(terms[0].id);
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
    setManualInputValues({});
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

  const selectedTerm = paymentTerms.find(t => t.id === selectedTermId);
  const selectedAgreement = agreementTemplates.find(a => a.id === selectedAgreementId);
  const selectedForm = forms.find(f => f.id === selectedFormId);

  // Dynamic tokens computed from wizard state
  const depositAmount = selectedTerm ? invoiceTotal * (selectedTerm.deposit_percent / 100) : 0;
  const balanceAmount = invoiceTotal - depositAmount;

  /** Replace all tokens (standard + dynamic wizard tokens) in agreement body */
  const resolveAgreementBody = (body: string): string => {
    if (!body) return body;
    let result = body;
    // Standard tokens
    result = result.replace(/\{\{client_first_name\}\}/g, clientInfo?.first_name || "");
    result = result.replace(/\{\{client_last_name\}\}/g, clientInfo?.last_name || "");
    result = result.replace(/\{\{client_email\}\}/g, clientInfo?.email || "");
    result = result.replace(/\{\{client_phone\}\}/g, clientInfo?.phone || "");
    result = result.replace(/\{\{event_name\}\}/g, tripInfo?.name || "");
    result = result.replace(/\{\{event_destination\}\}/g, tripInfo?.destination || "");
    result = result.replace(/\{\{event_start_date\}\}/g, tripInfo?.start_date ? new Date(tripInfo.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
    result = result.replace(/\{\{event_end_date\}\}/g, tripInfo?.end_date ? new Date(tripInfo.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
    result = result.replace(/\{\{company_name\}\}/g, orgName);
    result = result.replace(/\{\{today_date\}\}/g, new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }));
    // Dynamic wizard tokens
    result = result.replace(/\{\{payment_terms\}\}/g, selectedTerm?.label || "N/A");
    result = result.replace(/\{\{deposit_percent\}\}/g, selectedTerm ? `${selectedTerm.deposit_percent}%` : "N/A");
    result = result.replace(/\{\{deposit_amount\}\}/g, `$${depositAmount.toFixed(2)}`);
    result = result.replace(/\{\{balance_amount\}\}/g, `$${balanceAmount.toFixed(2)}`);
    result = result.replace(/\{\{balance_due_days\}\}/g, selectedTerm ? `${selectedTerm.balance_due_days}` : "N/A");
    result = result.replace(/\{\{invoice_total\}\}/g, `$${invoiceTotal.toFixed(2)}`);
    result = result.replace(/\{\{invoice_table\}\}/g, buildInvoiceTableHtml(selectedInvoiceItems, taxRate));
    return result;
  };

  // Manual tags from selected agreement template
  const manualTags = useMemo(() => {
    if (!selectedAgreement) return [];
    return extractManualTags(selectedAgreement.body);
  }, [selectedAgreement]);

  const allManualFilled = manualTags.length === 0 || manualTags.every(t => manualInputValues[t]?.trim());

  const handleGenerate = async () => {
    if (!user) return;
    setSaving(true);

    // Build ordered signer list with per-signer tokens for sequential signing
    const signerData = selectedSigners
      .map((id, idx) => {
        const c = contacts.find((cc) => cc.id === id);
        if (!c) return null;
        const existing = (editingLink?.signers as any[] | null)?.find((s) => s.id === id);
        return {
          id: c.id,
          name: `${c.first_name} ${c.last_name || ""}`.trim(),
          email: c.email,
          order: idx + 1,
          status: existing?.status || "pending",
          signer_token:
            existing?.signer_token ||
            (typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID().replace(/-/g, "")
              : Math.random().toString(36).slice(2) + Date.now().toString(36)),
        };
      })
      .filter(Boolean);

    const payload: Record<string, any> = {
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
      manual_input_values: manualTags.length > 0 ? manualInputValues : {},
    };

    let link: string;

    if (editingLink) {
      const { error } = await (supabase.from("booking_links" as any) as any).update(payload).eq("id", editingLink.id);
      setSaving(false);
      if (error) {
        toast.error("Failed to update booking link");
        return;
      }
      link = `${window.location.origin}/book/${editingLink.token}`;
      toast.success("Booking link updated!");
    } else {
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

  // Visible steps: skip form if none selected, skip signers if no agreement
  const visibleSteps = STEPS.filter(s => {
    if (s.key === "signers" && !selectedAgreementId) return false;
    if (s.key === "form" && !selectedFormId && !forms.length) return false;
    return true;
  });

  const currentStepKey = visibleSteps[step]?.key;

  const canProceed = () => {
    if (currentStepKey === "invoice") return !!selectedTermId;
    if (currentStepKey === "agreement") return allManualFilled;
    return true;
  };

  // Agreement preview HTML
  const agreementPreviewHtml = useMemo(() => {
    if (!selectedAgreement) return "";
    const tokenReplaced = resolveAgreementBody(selectedAgreement.body);
    return replaceManualTags(tokenReplaced, manualInputValues);
  }, [selectedAgreement, manualInputValues, selectedTerm, selectedInvoiceItems, taxRate, tripInfo, clientInfo, orgName]);

  // Available dynamic tokens for the token dropdown reference
  const WIZARD_TOKENS = [
    { token: "{{payment_terms}}", label: "Payment Terms Name" },
    { token: "{{deposit_percent}}", label: "Deposit %" },
    { token: "{{deposit_amount}}", label: "Deposit Amount" },
    { token: "{{balance_amount}}", label: "Balance Amount" },
    { token: "{{balance_due_days}}", label: "Balance Due Days" },
    { token: "{{invoice_total}}", label: "Invoice Total" },
    { token: "{{invoice_table}}", label: "Full Invoice Table" },
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) resetForm(); onOpenChange(v); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <LinkIcon className="w-5 h-5 text-accent" /> {editingLink ? "Edit Booking Link" : "Create Booking Link"}
          </DialogTitle>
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
            {/* (Payment Terms now embedded inside the Invoice step) */}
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

            {/* Step: Invoice (with embedded Payment Terms) */}
            {currentStepKey === "invoice" && (
              <div className="space-y-5">
                {/* Payment Terms picker — first so deposit/balance reflect the invoice total */}
                <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" /> Payment Terms <span className="text-destructive">*</span>
                  </label>
                  {paymentTerms.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No payment terms configured. Create one in Settings → Payment Terms.</p>
                  ) : (
                    <Select value={selectedTermId} onValueChange={setSelectedTermId}>
                      <SelectTrigger className="bg-background"><SelectValue placeholder="Choose payment terms…" /></SelectTrigger>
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
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{selectedTerm.deposit_percent}%</span> deposit upfront · balance due <span className="font-medium text-foreground">{selectedTerm.balance_due_days} days</span> before event
                    </p>
                  )}
                </div>

                <label className="text-xs font-sans text-muted-foreground block">Invoice Line Items</label>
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
                {lineItems.length > 0 && (
                  <Select onValueChange={(id) => {
                    const item = lineItems.find(l => l.id === id);
                    if (item) setSelectedInvoiceItems(prev => [...prev, { line_item_id: item.id, label: item.label, price: item.price, quantity: 1 }]);
                  }}>
                    <SelectTrigger className="text-xs"><SelectValue placeholder="Add a line item…" /></SelectTrigger>
                    <SelectContent>
                      {lineItems.map((li) => (
                        <SelectItem key={li.id} value={li.id}>{li.label} — ${Number(li.price).toFixed(2)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <div className="border border-dashed border-border rounded-sm p-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Add Custom Line Item</p>
                  <div className="flex gap-2">
                    <Input placeholder="Description" value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} className="text-xs flex-1" />
                    <Input type="number" step="0.01" placeholder="Price" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} className="text-xs w-24" />
                    <Button type="button" size="sm" variant="outline" onClick={addCustomLine} disabled={!customLabel.trim() || !customPrice.trim()} className="gap-1 text-xs h-9">
                      <Plus className="w-3 h-3" /> Add
                    </Button>
                  </div>
                </div>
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

            {/* Step: Signers */}
            {currentStepKey === "signers" && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-sans text-muted-foreground block mb-1">Who will sign — and in what order?</label>
                  <p className="text-xs text-muted-foreground">
                    <strong>Signer 1</strong> fills out the entire booking (invoice review, intake form, payment, agreement).
                    Each subsequent signer is notified <strong>only after</strong> the previous one signs, and only sees the agreement to sign.
                  </p>
                </div>

                {contacts.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">No contacts associated with this event.</p>
                ) : (
                  <>
                    {/* Ordered selected signers */}
                    {selectedSigners.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Signing order</p>
                        {selectedSigners.map((id, idx) => {
                          const c = contacts.find((cc) => cc.id === id);
                          if (!c) return null;
                          return (
                            <div key={id} className="flex items-center gap-2 p-2.5 rounded-md border border-border bg-muted/30">
                              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {c.first_name} {c.last_name || ""}
                                  {idx === 0 && <span className="ml-2 text-[10px] font-semibold text-primary uppercase">Fills everything</span>}
                                  {idx > 0 && <span className="ml-2 text-[10px] font-semibold text-muted-foreground uppercase">Signs only</span>}
                                </p>
                                {c.email && <p className="text-xs text-muted-foreground truncate">{c.email}</p>}
                              </div>
                              <div className="flex flex-col gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    setSelectedSigners((prev) => {
                                      const next = [...prev];
                                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                      return next;
                                    });
                                  }}
                                  className="p-0.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Move up"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === selectedSigners.length - 1}
                                  onClick={() => {
                                    setSelectedSigners((prev) => {
                                      const next = [...prev];
                                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                      return next;
                                    });
                                  }}
                                  className="p-0.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Move down"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0"
                                onClick={() => setSelectedSigners((prev) => prev.filter((sid) => sid !== id))}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Available contacts to add */}
                    {contacts.some((c) => !selectedSigners.includes(c.id)) && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Add a signer</p>
                        {contacts
                          .filter((c) => !selectedSigners.includes(c.id))
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedSigners((prev) => [...prev, c.id])}
                              className="w-full flex items-center gap-2 p-2.5 rounded-md border border-dashed border-border hover:bg-muted/50 transition-colors text-left"
                            >
                              <Plus className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{c.first_name} {c.last_name || ""}</p>
                                {c.email && <p className="text-xs text-muted-foreground truncate">{c.email}</p>}
                              </div>
                            </button>
                          ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}


            {/* Step: Agreement (now after invoice so dynamic tokens work) */}
            {currentStepKey === "agreement" && (
              <div className="space-y-3">
                <label className="text-xs font-sans text-muted-foreground block">Agreement Template</label>
                <Select value={selectedAgreementId} onValueChange={(v) => { setSelectedAgreementId(v); setManualInputValues({}); }}>
                  <SelectTrigger><SelectValue placeholder="Select an agreement (optional)…" /></SelectTrigger>
                  <SelectContent>
                    {agreementTemplates.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Manual Input Fields for admin */}
                {manualTags.length > 0 && (
                  <div className="rounded-lg border-2 border-yellow-300 dark:border-yellow-700 bg-yellow-50/50 dark:bg-yellow-950/20 p-4 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-yellow-600" />
                        Manual Input Fields
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">Fill these in — the client will see the pre-filled values in the agreement.</p>
                    </div>
                    {manualTags.map((tag) => (
                      <div key={tag} className="space-y-1">
                        <label className="text-xs font-semibold text-foreground block">{tag}</label>
                        <Textarea
                          placeholder={`Enter ${tag}…`}
                          value={manualInputValues[tag] || ""}
                          onChange={(e) => setManualInputValues(prev => ({ ...prev, [tag]: e.target.value }))}
                          className="text-sm min-h-[60px] bg-background"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Dynamic token reference */}
                {selectedAgreement && (
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Available Wizard Tokens</p>
                    <div className="flex flex-wrap gap-1.5">
                      {WIZARD_TOKENS.map((t) => (
                        <button
                          key={t.token}
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(t.token);
                            toast.success(`${t.token} copied`);
                          }}
                          className="px-2 py-1 text-[10px] font-mono rounded bg-accent/10 text-accent hover:bg-accent/20 transition-colors"
                          title={`${t.label} — click to copy`}
                        >
                          {t.token}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5">Add these in your template editor. They auto-populate from this wizard.</p>
                  </div>
                )}

                {/* Agreement Preview */}
                {selectedAgreement && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5" /> Live Preview
                    </p>
                    <div
                      className="prose prose-sm max-w-none text-foreground rounded-lg border border-border p-4 max-h-[35vh] overflow-y-auto bg-muted/10 text-xs"
                      style={{ overscrollBehavior: "contain" }}
                      onWheel={(e) => e.stopPropagation()}
                      dangerouslySetInnerHTML={{ __html: agreementPreviewHtml }}
                    />
                  </div>
                )}

                {/* Appendix */}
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
                      {manualTags.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {allManualFilled ? "✓ All manual fields filled" : `⚠ ${manualTags.filter(t => !manualInputValues[t]?.trim()).length} unfilled field(s)`}
                        </p>
                      )}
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
                  {editingLink ? "Update Link" : "Generate Link"}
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
