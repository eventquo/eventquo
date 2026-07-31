import { useEffect, useState, useMemo } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, CalendarDays, MapPin, ScrollText, ClipboardList, CreditCard, Check, ChevronRight, ChevronLeft, Banknote, Shield, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import SignatureInput, { type SignatureMethod } from "@/components/SignatureInput";
import { toast } from "sonner";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

/* ---------- types ---------- */
interface BookingLink {
  id: string;
  token: string;
  trip_id: string;
  status: string;
  payment_term_id: string | null;
  agreement_template_id: string | null;
  form_id: string | null;
  appendix_enabled: boolean;
  appendix_title: string | null;
  appendix_body: string | null;
  org_id: string | null;
  viewed_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  invoice_items: any[] | null;
  signers: any[] | null;
  tax_rate: number;
  manual_input_values: Record<string, string> | null;
}

interface TripInfo {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  destination: string | null;
  cover_photo_url: string | null;
  client_id: string;
}

interface OrgInfo {
  name: string;
  logo_url: string | null;
  brand_color: string | null;
}

interface ClientInfo {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
}

interface PaymentTerm {
  id: string;
  label: string;
  deposit_percent: number;
  balance_due_days: number;
}

interface AgreementTemplate {
  id: string;
  name: string;
  body: string;
}

interface FormData {
  id: string;
  name: string;
  description: string | null;
  fields: any[];
  submit_button_text: string;
}

/* ---------- helpers ---------- */

/** Build an HTML invoice table */
const buildInvoiceTableHtml = (items: any[], taxRate: number): string => {
  if (!items || items.length === 0) return "";
  const subtotal = items.reduce((s: number, i: any) => s + (i.quantity || 1) * Number(i.price), 0);
  const tax = taxRate > 0 ? subtotal * (taxRate / 100) : 0;
  const total = subtotal + tax;
  let html = `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:1em 0">`;
  html += `<thead><tr style="border-bottom:2px solid #e5e7eb;text-align:left"><th style="padding:8px 4px">Item</th><th style="padding:8px 4px;text-align:center">Qty</th><th style="padding:8px 4px;text-align:right">Price</th><th style="padding:8px 4px;text-align:right">Total</th></tr></thead><tbody>`;
  for (const item of items) {
    const qty = item.quantity || 1;
    html += `<tr style="border-bottom:1px solid #f3f4f6"><td style="padding:6px 4px">${item.label}</td><td style="padding:6px 4px;text-align:center">${qty}</td><td style="padding:6px 4px;text-align:right">$${Number(item.price).toFixed(2)}</td><td style="padding:6px 4px;text-align:right">$${(qty * Number(item.price)).toFixed(2)}</td></tr>`;
  }
  html += `</tbody><tfoot>`;
  html += `<tr><td colspan="3" style="padding:6px 4px;text-align:right;font-weight:600">Subtotal</td><td style="padding:6px 4px;text-align:right">$${subtotal.toFixed(2)}</td></tr>`;
  if (taxRate > 0) html += `<tr><td colspan="3" style="padding:6px 4px;text-align:right">Tax (${taxRate}%)</td><td style="padding:6px 4px;text-align:right">$${tax.toFixed(2)}</td></tr>`;
  html += `<tr style="border-top:2px solid #e5e7eb"><td colspan="3" style="padding:8px 4px;text-align:right;font-weight:700">Total</td><td style="padding:8px 4px;text-align:right;font-weight:700">$${total.toFixed(2)}</td></tr>`;
  html += `</tfoot></table>`;
  return html;
};

const replaceAllTokens = (
  body: string,
  trip: TripInfo | null,
  org: OrgInfo | null,
  paymentTerm: PaymentTerm | null,
  invoiceItems: any[],
  taxRate: number,
  manualValues: Record<string, string>,
  client: ClientInfo | null,
) => {
  if (!body) return body;
  let result = body;
  // Standard tokens
  if (trip) {
    result = result.replace(/\{\{event_name\}\}/g, trip.name || "");
    result = result.replace(/\{\{event_date\}\}/g, trip.start_date ? format(new Date(trip.start_date), "MMMM d, yyyy") : "");
    result = result.replace(/\{\{event_destination\}\}/g, trip.destination || "");
    result = result.replace(/\{\{destination\}\}/g, trip.destination || "");
    result = result.replace(/\{\{event_start_date\}\}/g, trip.start_date ? format(new Date(trip.start_date), "MMMM d, yyyy") : "");
    result = result.replace(/\{\{event_end_date\}\}/g, trip.end_date ? format(new Date(trip.end_date), "MMMM d, yyyy") : "");
  }
  if (org) {
    result = result.replace(/\{\{company_name\}\}/g, org.name || "");
  }
  if (client) {
    result = result.replace(/\{\{client_first_name\}\}/g, client.first_name || "");
    result = result.replace(/\{\{client_last_name\}\}/g, client.last_name || "");
    result = result.replace(/\{\{client_full_name\}\}/g, `${client.first_name || ""} ${client.last_name || ""}`.trim());
    result = result.replace(/\{\{client_name\}\}/g, `${client.first_name || ""} ${client.last_name || ""}`.trim());
    result = result.replace(/\{\{client_email\}\}/g, client.email || "");
    result = result.replace(/\{\{client_phone\}\}/g, client.phone || "");
  }
  result = result.replace(/\{\{today_date\}\}/g, format(new Date(), "MMMM d, yyyy"));

  // Dynamic wizard tokens
  const invSubtotal = invoiceItems.reduce((s: number, i: any) => s + (i.quantity || 1) * Number(i.price), 0);
  const invTax = taxRate > 0 ? invSubtotal * (taxRate / 100) : 0;
  const invTotal = invSubtotal + invTax;
  const depositAmt = paymentTerm ? invTotal * (paymentTerm.deposit_percent / 100) : 0;
  const balanceAmt = invTotal - depositAmt;

  result = result.replace(/\{\{payment_terms\}\}/g, paymentTerm?.label || "N/A");
  result = result.replace(/\{\{deposit_percent\}\}/g, paymentTerm ? `${paymentTerm.deposit_percent}%` : "N/A");
  result = result.replace(/\{\{deposit_amount\}\}/g, `$${depositAmt.toFixed(2)}`);
  result = result.replace(/\{\{balance_amount\}\}/g, `$${balanceAmt.toFixed(2)}`);
  result = result.replace(/\{\{balance_due_days\}\}/g, paymentTerm ? `${paymentTerm.balance_due_days}` : "N/A");
  result = result.replace(/\{\{invoice_total\}\}/g, `$${invTotal.toFixed(2)}`);
  result = result.replace(/\{\{invoice_table\}\}/g, buildInvoiceTableHtml(invoiceItems, taxRate));

  // Replace manual [[tags]] with pre-filled values (no highlighting for client view — just plain text)
  result = result.replace(/\[\[([^\]]+)\]\]/g, (_, name) => {
    return manualValues[name]?.trim() || "";
  });

  return result;
};

/* ---------- component ---------- */
const LEGAL_CONSENT_TEXT =
  "By signing above (drawn or typed) and clicking Adopt & Sign Agreement, I agree that this electronic signature is the legal equivalent of my handwritten signature on this agreement, in accordance with the U.S. ESIGN Act and Canada's PIPEDA. I am the named signer and I intend to be bound by this agreement.";

const BookingWizard = () => {
  const { token } = useParams<{ token: string }>();
  const [searchParams] = useSearchParams();
  const signerToken = searchParams.get("signer");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookingLink, setBookingLink] = useState<BookingLink | null>(null);
  const [trip, setTrip] = useState<TripInfo | null>(null);
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [client, setClient] = useState<ClientInfo | null>(null);
  const [paymentTerm, setPaymentTerm] = useState<PaymentTerm | null>(null);
  const [agreementTemplate, setAgreementTemplate] = useState<AgreementTemplate | null>(null);
  const [formTemplate, setFormTemplate] = useState<FormData | null>(null);
  const [hasStripe, setHasStripe] = useState(false);

  // Wizard state
  const [step, setStep] = useState(0);
  const [completed, setCompleted] = useState(false);

  // Agreement state — drawn / typed PNG signatures keyed by signer.id
  const [signerSignatures, setSignerSignatures] = useState<Record<string, string>>({});
  const [signerMethods, setSignerMethods] = useState<Record<string, SignatureMethod>>({});
  const [legalConsent, setLegalConsent] = useState(false);
  const [agreementSigned, setAgreementSigned] = useState(false);
  const [signAttempted, setSignAttempted] = useState(false);

  // Form state
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Manual input values come pre-filled from admin, not editable by client
  const manualValues = bookingLink?.manual_input_values || {};

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<"credit_card" | "etransfer" | null>(null);
  const [etransferDate, setEtransferDate] = useState("");
  const [paymentAcknowledged, setPaymentAcknowledged] = useState(false);
  const [depositPaid, setDepositPaid] = useState(searchParams.get("deposit_paid") === "1");
  const [processingPayment, setProcessingPayment] = useState(false);

  const [saving, setSaving] = useState(false);

  // Identify which signer (if any) this URL belongs to
  const signers = (bookingLink?.signers as any[]) || [];
  const orderedSigners = useMemo(
    () => [...signers].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [signers],
  );
  const activeSigner = signerToken
    ? orderedSigners.find((s) => s.signer_token === signerToken) || null
    : orderedSigners[0] || null;
  const isSecondarySignerMode = !!signerToken && !!activeSigner && (activeSigner.order ?? 1) > 1;

  // Steps — order: Event Details → Invoice → Form → Agreement → Pay → Confirm
  // Secondary signers see only Event Details → Agreement → Confirm
  const steps: { key: string; label: string; icon: any }[] = [];
  steps.push({ key: "overview", label: "Event Details", icon: CalendarDays });
  if (!isSecondarySignerMode) {
    if (bookingLink?.invoice_items && bookingLink.invoice_items.length > 0) steps.push({ key: "invoice", label: "Invoice", icon: FileText });
    if (bookingLink?.form_id) steps.push({ key: "form", label: "Intake Form", icon: ClipboardList });
  }
  if (bookingLink?.agreement_template_id) steps.push({ key: "agreement", label: "Agreement", icon: ScrollText });
  if (!isSecondarySignerMode) {
    if (bookingLink?.payment_term_id) steps.push({ key: "payment", label: "Payment", icon: CreditCard });
  }
  steps.push({ key: "confirm", label: "Confirm", icon: Check });

  useEffect(() => {
    if (!token) return;
    const load = async () => {
      setLoading(true);
      try {
        const { data, error: fnErr } = await supabase.functions.invoke("lookup-booking", {
          body: { token },
        });

        if (fnErr || !data || data.error) {
          setError(data?.error || "This booking link is invalid or has expired.");
          setLoading(false);
          return;
        }

        setBookingLink(data.bookingLink as BookingLink);
        if (data.trip) setTrip(data.trip as TripInfo);
        if (data.org) setOrg(data.org as OrgInfo);
        if (data.client) setClient(data.client as ClientInfo);
        if (data.paymentTerm) setPaymentTerm(data.paymentTerm as PaymentTerm);
        if (data.agreementTemplate) setAgreementTemplate(data.agreementTemplate as AgreementTemplate);
        if (data.formTemplate) setFormTemplate(data.formTemplate as FormData);
        setHasStripe(!!data.hasStripe);
      } catch {
        setError("This booking link is invalid or has expired.");
      }
      setLoading(false);
    };
    load();
  }, [token]);

  // Handle return from Stripe Checkout
  useEffect(() => {
    if (searchParams.get("deposit_paid") === "1") {
      setPaymentMethod("credit_card");
      setPaymentAcknowledged(true);
      setDepositPaid(true);
      toast.success("Deposit payment received!");
    } else if (searchParams.get("deposit_canceled") === "1") {
      toast.error("Payment canceled. You can try again.");
    }
  }, [searchParams]);

  // Jump to the payment step automatically when returning from Stripe
  useEffect(() => {
    if (depositPaid && steps.length) {
      const idx = steps.findIndex((s) => s.key === "payment");
      if (idx >= 0 && step < idx) setStep(idx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depositPaid, bookingLink]);


  const currentStepKey = steps[step]?.key;

  // In secondary-signer mode, only THIS signer needs to sign now.
  // In primary mode, the primary signer (signer 1) signs here; others get notified after.
  const signerToSignNow = activeSigner;
  const signatureKey = signerToSignNow ? signerToSignNow.id : "__single";
  const allSignersSigned = !!signerSignatures[signatureKey]?.trim();

  const handleSignAgreement = async () => {
    if (!allSignersSigned || !legalConsent || !bookingLink || !trip) return;
    setSaving(true);

    const resolvedBody = agreementTemplate
      ? replaceAllTokens(agreementTemplate.body, trip, org, paymentTerm, bookingLink?.invoice_items || [], bookingLink?.tax_rate || 0, manualValues, client)
      : "";
    let fullBody = resolvedBody;

    if (orderedSigners.length > 0) {
      const signerBlock = `<div style="margin-bottom:1.5rem;padding:1rem;border:1px solid #e5e7eb;border-radius:0.5rem;background:#f9fafb"><p style="font-weight:600;margin-bottom:0.5rem">Signers</p>${orderedSigners.map(s => `<p>${s.order ?? ""}. ${s.name}${s.email ? ` (${s.email})` : ""}</p>`).join("")}</div>`;
      fullBody = signerBlock + fullBody;
    }

    if (bookingLink.appendix_enabled && bookingLink.appendix_title) {
      fullBody += `\n\n---\n\n<h2>${bookingLink.appendix_title}</h2>\n\n${bookingLink.appendix_body || ""}`;
    }

    const { data, error } = await supabase.functions.invoke("lookup-booking", {
      body: {
        action: "sign_agreement",
        booking_id: bookingLink.id,
        trip_id: trip.id,
        org_id: bookingLink.org_id,
        agreement_title: agreementTemplate?.name || "Booking Agreement",
        agreement_body: fullBody,
        signer_id: signerToSignNow?.id || "__single",
        signer_name: signerToSignNow?.name || `${client?.first_name || ""} ${client?.last_name || ""}`.trim() || "Client",
        signature_data: signerSignatures[signatureKey],
        signature_method: signerMethods[signatureKey] || "drawn",
        consent_text: LEGAL_CONSENT_TEXT,
      },
    });

    setSaving(false);
    if (error || data?.error) {
      toast.error(data?.error || "Failed to save agreement");
      return;
    }
    setAgreementSigned(true);
    toast.success("Agreement signed!");
  };

  const handleSubmitForm = async () => {
    if (!formTemplate || !bookingLink || !trip) return false;
    setSaving(true);

    const { data, error } = await supabase.functions.invoke("lookup-booking", {
      body: {
        action: "submit_form",
        booking_id: bookingLink.id,
        form_id: formTemplate.id,
        form_data: formValues,
        client_id: (trip as any).client_id || null,
        trip_id: trip.id,
      },
    });

    if (error || data?.error) {
      setSaving(false);
      toast.error(data?.error || "Failed to submit form");
      return false;
    }

    setSaving(false);
    setFormSubmitted(true);
    return true;
  };

  const handleComplete = async () => {
    if (!bookingLink) return;
    setSaving(true);

    await supabase.functions.invoke("lookup-booking", {
      body: {
        action: "complete",
        booking_id: bookingLink.id,
        payment_method: paymentMethod,
        etransfer_date: paymentMethod === "etransfer" ? etransferDate : null,
      },
    });

    setSaving(false);
    setCompleted(true);
  };

  // No manual tag editing needed — values come pre-filled from admin

  const handlePayWithCard = async () => {
    if (!bookingLink || !token) return;
    setProcessingPayment(true);
    try {
      const { data, error } = await supabase.functions.invoke("booking-checkout", {
        body: { token, booking_id: bookingLink.id },
      });
      if (error || data?.error || !data?.url) {
        toast.error(data?.error || "Could not start checkout");
        setProcessingPayment(false);
        return;
      }
      window.location.href = data.url;
    } catch (e: any) {
      toast.error(e?.message || "Could not start checkout");
      setProcessingPayment(false);
    }
  };

  const canProceed = () => {
    if (currentStepKey === "agreement") return agreementSigned;
    if (currentStepKey === "form") return true;
    if (currentStepKey === "invoice") return true;
    if (currentStepKey === "payment") {
      if (!paymentMethod || !paymentAcknowledged) return false;
      if (paymentMethod === "etransfer") return !!etransferDate;
      if (paymentMethod === "credit_card") return depositPaid;
    }
    return true;
  };

  const handleNext = async () => {
    if (currentStepKey === "form" && !formSubmitted && formTemplate) {
      const success = await handleSubmitForm();
      if (!success) return;
    }
    setStep(s => s + 1);
  };

  const brandColor = org?.brand_color || "hsl(var(--accent))";

  // Invoice calculations
  const invoiceItems = bookingLink?.invoice_items || [];
  const subtotal = invoiceItems.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0);
  const blTaxRate = bookingLink?.tax_rate || 0;
  const taxAmount = blTaxRate > 0 ? subtotal * (blTaxRate / 100) : 0;
  const invoiceTotal = subtotal + taxAmount;

  const progress = Math.round(((step) / (steps.length - 1)) * 100);

  /* ---------- loading ---------- */
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-accent mx-auto" />
          <p className="text-sm text-muted-foreground font-sans">Loading your booking…</p>
        </div>
      </div>
    );
  }

  /* ---------- error ---------- */
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
            <Shield className="w-7 h-7 text-destructive" />
          </div>
          <h1 className="text-xl font-serif text-foreground">Link Unavailable</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  /* ---------- completed ---------- */
  if (completed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-6 max-w-md"
        >
          {org?.logo_url && <img src={org.logo_url} alt={org.name} className="h-14 mx-auto object-contain" />}
          <div className="w-20 h-20 rounded-full bg-green-50 dark:bg-green-950/30 flex items-center justify-center mx-auto">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            >
              <Check className="w-10 h-10 text-green-500" />
            </motion.div>
          </div>
          <div>
            <h1 className="text-3xl font-serif text-foreground mb-2">Booking Complete!</h1>
            <p className="text-muted-foreground font-sans leading-relaxed">
              Thank you for completing your booking for <span className="font-semibold text-foreground">{trip?.name}</span>.
              {org && <> The team at <span className="font-semibold text-foreground">{org.name}</span> will be in touch shortly.</>}
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  /* ---------- main wizard ---------- */
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar */}
      <header className="border-b border-border bg-background/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          {org?.logo_url && <img src={org.logo_url} alt={org.name} className="h-8 object-contain" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{org?.name || "Booking"}</p>
            <p className="text-xs text-muted-foreground truncate">{trip?.name}</p>
          </div>
          <span className="text-xs font-medium text-muted-foreground hidden sm:block">
            Step {step + 1} of {steps.length}
          </span>
        </div>
        {/* Progress bar */}
        <div className="h-1 bg-muted">
          <motion.div
            className="h-full bg-accent"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: "easeInOut" }}
          />
        </div>
      </header>

      {/* Step indicator pills */}
      <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-6 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {steps.map((s, i) => {
            const StepIcon = s.icon;
            const isActive = i === step;
            const isDone = i < step;
            return (
              <button
                key={s.key}
                onClick={() => { if (isDone) setStep(i); }}
                disabled={i > step}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${
                  isActive
                    ? "bg-accent text-accent-foreground border-accent shadow-sm"
                    : isDone
                    ? "bg-accent/10 text-accent border-accent/20 cursor-pointer hover:bg-accent/20"
                    : "bg-muted/50 text-muted-foreground border-transparent"
                }`}
              >
                {isDone ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <StepIcon className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 flex flex-col">
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStepKey}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.3 }}
            >
              {/* Step: Overview */}
              {currentStepKey === "overview" && (
                <div className="space-y-6">
                  {trip?.cover_photo_url && (
                    <div className="relative rounded-xl overflow-hidden shadow-lg">
                      <img src={trip.cover_photo_url} alt={trip.name} className="w-full h-56 sm:h-72 object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-6">
                        <h2 className="text-2xl sm:text-3xl font-serif text-white font-semibold">{trip?.name}</h2>
                      </div>
                    </div>
                  )}
                  {!trip?.cover_photo_url && (
                    <h2 className="text-2xl sm:text-3xl font-serif text-foreground font-semibold">{trip?.name}</h2>
                  )}
                  <div className="grid sm:grid-cols-2 gap-4">
                    {trip?.start_date && (
                      <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/50 border border-border">
                        <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                          <CalendarDays className="w-5 h-5 text-accent" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Date</p>
                          <p className="text-sm font-semibold text-foreground">
                            {format(new Date(trip.start_date), "MMMM d, yyyy")}
                            {trip.end_date && trip.end_date !== trip.start_date && ` — ${format(new Date(trip.end_date), "MMM d, yyyy")}`}
                          </p>
                        </div>
                      </div>
                    )}
                    {trip?.destination && (
                      <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/50 border border-border">
                        <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                          <MapPin className="w-5 h-5 text-accent" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Location</p>
                          <p className="text-sm font-semibold text-foreground">{trip.destination}</p>
                        </div>
                      </div>
                    )}
                  </div>
                  {paymentTerm && (
                    <div className="p-5 rounded-xl bg-accent/5 border border-accent/20">
                      <p className="text-sm font-semibold text-foreground mb-2">Payment Terms — {paymentTerm.label}</p>
                      <div className="grid sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                        <p><span className="font-semibold text-foreground">{paymentTerm.deposit_percent}%</span> deposit required upfront</p>
                        <p>Balance due <span className="font-semibold text-foreground">{paymentTerm.balance_due_days} days</span> before event</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Step: Agreement */}
              {currentStepKey === "agreement" && agreementTemplate && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-serif text-foreground font-semibold mb-1">{agreementTemplate.name}</h2>
                    <p className="text-sm text-muted-foreground">Please review and sign below.</p>
                  </div>

                  {orderedSigners.length > 0 && (
                    <div className="p-4 rounded-xl bg-muted/50 border border-border">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Signing Order</p>
                      <div className="space-y-1">
                        {orderedSigners.map((s: any) => {
                          const isActive = activeSigner?.id === s.id;
                          const isDone = s.status === "signed";
                          return (
                            <div key={s.id} className="flex items-center gap-2 text-sm">
                              <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${isDone ? "bg-green-500 text-white" : isActive ? "bg-accent text-accent-foreground" : "bg-muted-foreground/20 text-muted-foreground"}`}>
                                {isDone ? <Check className="w-3 h-3" /> : (s.order ?? "")}
                              </span>
                              <span className={`${isActive ? "font-semibold text-foreground" : isDone ? "text-muted-foreground line-through" : "text-foreground"}`}>{s.name}</span>
                              {isActive && <span className="text-[10px] uppercase tracking-wider text-accent font-bold ml-auto">Your turn</span>}
                              {isDone && <span className="text-[10px] uppercase tracking-wider text-green-600 ml-auto">Signed</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div
                    className="prose prose-sm max-w-none text-foreground rounded-xl border border-border p-5 sm:p-6 max-h-[50vh] overflow-y-auto bg-muted/20"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(replaceAllTokens(agreementTemplate.body, trip, org, paymentTerm, bookingLink?.invoice_items || [], bookingLink?.tax_rate || 0, manualValues, client)) }}
                  />
                  {bookingLink?.appendix_enabled && bookingLink.appendix_title && (
                    <div className="rounded-xl border border-border p-5 bg-muted/20">
                      <h3 className="text-sm font-semibold text-foreground mb-2">{bookingLink.appendix_title}</h3>
                      <div className="text-sm text-muted-foreground prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeHtml(bookingLink.appendix_body || "") }} />
                    </div>
                  )}
                  {!agreementSigned ? (
                    <div className="space-y-5 border-t border-border pt-6">
                      {signerToSignNow ? (
                        <div className="space-y-3">
                          <div>
                            <label className="text-sm font-semibold text-foreground block mb-1">
                              Sign below — {signerToSignNow.name}
                            </label>
                            <p className="text-xs text-muted-foreground mb-3">
                              Choose <span className="font-medium text-foreground">Draw</span> to sign with your finger, stylus, or mouse — or <span className="font-medium text-foreground">Type</span> to sign with your name.
                            </p>
                          </div>
                          <SignatureInput
                            value={signerSignatures[signerToSignNow.id] || null}
                            defaultName={signerToSignNow.name || ""}
                            onChange={(dataUrl, method) => {
                              setSignerSignatures((prev) => ({ ...prev, [signerToSignNow.id]: dataUrl || "" }));
                              setSignerMethods((prev) => ({ ...prev, [signerToSignNow.id]: method }));
                            }}
                            height={200}
                          />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <label className="text-sm font-semibold text-foreground block">Sign below</label>
                          <p className="text-xs text-muted-foreground">
                            Choose <span className="font-medium text-foreground">Draw</span> to sign with your finger, stylus, or mouse — or <span className="font-medium text-foreground">Type</span> to sign with your name.
                          </p>
                          <SignatureInput
                            value={signerSignatures["__single"] || null}
                            defaultName={`${client?.first_name || ""} ${client?.last_name || ""}`.trim()}
                            onChange={(dataUrl, method) => {
                              setSignerSignatures((prev) => ({ ...prev, __single: dataUrl || "" }));
                              setSignerMethods((prev) => ({ ...prev, __single: method }));
                            }}
                            height={200}
                          />
                        </div>
                      )}

                      {/* Legal consent — required for ESIGN / PIPEDA enforceability */}
                      <label className="flex items-start gap-3 text-sm cursor-pointer p-4 rounded-xl border border-border bg-muted/20 hover:bg-muted/40 transition-colors">
                        <Checkbox
                          checked={legalConsent}
                          onCheckedChange={(c) => setLegalConsent(!!c)}
                          className="mt-0.5"
                        />
                        <span className="text-xs text-muted-foreground leading-relaxed">
                          {LEGAL_CONSENT_TEXT}
                        </span>
                      </label>

                      <div className="space-y-2">
                        <Button
                          onClick={() => {
                            setSignAttempted(true);
                            if (allSignersSigned && legalConsent && !saving) {
                              handleSignAgreement();
                            }
                          }}
                          disabled={saving}
                          size="lg"
                          className="gap-2 w-full sm:w-auto"
                        >
                          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScrollText className="w-4 h-4" />}
                          Adopt &amp; Sign Agreement
                        </Button>
                        {signAttempted && (!allSignersSigned || !legalConsent) && (
                          <p className="text-xs text-destructive font-medium">
                            {!allSignersSigned
                              ? "Please draw or type your signature above to continue."
                              : "Please check the consent box to continue."}
                          </p>
                        )}
                      </div>
                      {isSecondarySignerMode && (
                        <p className="text-xs text-muted-foreground text-center">
                          You only need to sign — the previous signer already completed all other booking details.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold p-4 rounded-xl bg-green-50 dark:bg-green-950/30 text-green-600 dark:text-green-400">
                        <Check className="w-5 h-5" /> Agreement signed by {signerToSignNow?.name || "you"}
                      </div>
                      {orderedSigners.length > 1 && !isSecondarySignerMode && (
                        <p className="text-xs text-muted-foreground">
                          The next signer will receive an email to sign once you complete this booking.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Step: Form */}
              {currentStepKey === "form" && formTemplate && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-serif text-foreground font-semibold mb-1">{formTemplate.name}</h2>
                    {formTemplate.description && (
                      <p className="text-sm text-muted-foreground">{formTemplate.description}</p>
                    )}
                  </div>
                  {formSubmitted ? (
                    <div className="flex items-center gap-2 text-sm font-semibold p-4 rounded-xl bg-green-50 dark:bg-green-950/30 text-green-600 dark:text-green-400">
                      <Check className="w-5 h-5" /> Form submitted successfully
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {(Array.isArray(formTemplate.fields) ? formTemplate.fields : []).map((field: any, i: number) => (
                        <div key={i} className="space-y-1.5">
                          <label className="text-sm font-semibold text-foreground block">
                            {field.label || field.name}
                            {field.required && <span className="text-destructive ml-1">*</span>}
                          </label>
                          {field.type === "textarea" ? (
                            <Textarea
                              placeholder={field.placeholder || ""}
                              value={formValues[field.name || field.label] || ""}
                              onChange={(e) => setFormValues(prev => ({ ...prev, [field.name || field.label]: e.target.value }))}
                              className="text-base min-h-[100px]"
                            />
                          ) : field.type === "select" ? (
                            <select
                              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground"
                              value={formValues[field.name || field.label] || ""}
                              onChange={(e) => setFormValues(prev => ({ ...prev, [field.name || field.label]: e.target.value }))}
                            >
                              <option value="">Select…</option>
                              {(field.options || []).map((opt: string, oi: number) => (
                                <option key={oi} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              type={field.type || "text"}
                              placeholder={field.placeholder || ""}
                              value={formValues[field.name || field.label] || ""}
                              onChange={(e) => setFormValues(prev => ({ ...prev, [field.name || field.label]: e.target.value }))}
                              className="text-base"
                            />
                          )}
                        </div>
                      ))}
                      <p className="text-xs text-muted-foreground">Your responses will be saved when you proceed.</p>
                    </div>
                  )}
                </div>
              )}

              {/* Step: Invoice */}
              {currentStepKey === "invoice" && bookingLink?.invoice_items && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-serif text-foreground font-semibold mb-1">Invoice Summary</h2>
                    <p className="text-sm text-muted-foreground">Review the items and pricing for your event.</p>
                  </div>
                  <div className="rounded-xl border border-border overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/60">
                        <tr>
                          <th className="text-left px-5 py-3 font-semibold text-foreground">Item</th>
                          <th className="text-right px-5 py-3 font-semibold text-foreground">Qty</th>
                          <th className="text-right px-5 py-3 font-semibold text-foreground">Price</th>
                          <th className="text-right px-5 py-3 font-semibold text-foreground">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoiceItems.map((item: any, i: number) => (
                          <tr key={i} className="border-t border-border">
                            <td className="px-5 py-3 text-foreground">{item.label}</td>
                            <td className="px-5 py-3 text-right text-muted-foreground">{item.quantity || 1}</td>
                            <td className="px-5 py-3 text-right text-muted-foreground">${Number(item.price).toFixed(2)}</td>
                            <td className="px-5 py-3 text-right font-semibold text-foreground">${(Number(item.price) * (item.quantity || 1)).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-border bg-muted/30">
                          <td colSpan={3} className="px-5 py-3 text-right text-muted-foreground">Subtotal</td>
                          <td className="px-5 py-3 text-right font-semibold text-foreground">${subtotal.toFixed(2)}</td>
                        </tr>
                        {blTaxRate > 0 && (
                          <tr className="bg-muted/30">
                            <td colSpan={3} className="px-5 py-3 text-right text-muted-foreground">Tax ({blTaxRate}%)</td>
                            <td className="px-5 py-3 text-right font-semibold text-foreground">${taxAmount.toFixed(2)}</td>
                          </tr>
                        )}
                        <tr className="border-t-2 border-border bg-muted/50">
                          <td colSpan={3} className="px-5 py-3 text-right font-bold text-foreground text-base">Total</td>
                          <td className="px-5 py-3 text-right font-bold text-foreground text-base">${invoiceTotal.toFixed(2)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  {paymentTerm && (
                    <div className="p-4 rounded-xl bg-accent/5 border border-accent/20 text-sm">
                      <p className="text-muted-foreground">Deposit due now: <span className="font-bold text-foreground">${(invoiceTotal * paymentTerm.deposit_percent / 100).toFixed(2)}</span> ({paymentTerm.deposit_percent}%)</p>
                    </div>
                  )}
                </div>
              )}

              {/* Step: Payment */}
              {currentStepKey === "payment" && paymentTerm && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-serif text-foreground font-semibold mb-1">Payment Details</h2>
                    <p className="text-sm text-muted-foreground">Choose your preferred payment method.</p>
                  </div>

                  <div className="p-5 rounded-xl bg-muted/50 border border-border space-y-1">
                    <p className="text-sm text-muted-foreground">
                      A <span className="font-bold text-foreground">{paymentTerm.deposit_percent}%</span> deposit is required to confirm your booking.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Balance due <span className="font-bold text-foreground">{paymentTerm.balance_due_days} days</span> before your event.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-foreground">How would you like to pay?</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("etransfer")}
                        className={`group p-5 rounded-xl border-2 text-left transition-all ${
                          paymentMethod === "etransfer"
                            ? "border-accent bg-accent/5 shadow-sm"
                            : "border-border hover:border-accent/40 hover:bg-muted/30"
                        }`}
                      >
                        <div className="flex items-center gap-3 mb-2">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                            paymentMethod === "etransfer" ? "bg-accent/20" : "bg-muted"
                          }`}>
                            <Banknote className={`w-5 h-5 ${paymentMethod === "etransfer" ? "text-accent" : "text-muted-foreground"}`} />
                          </div>
                          <span className="font-semibold text-foreground">eTransfer</span>
                        </div>
                        <p className="text-xs text-muted-foreground">Pay via Interac eTransfer</p>
                      </button>
                      {hasStripe ? (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("credit_card")}
                          className={`group p-5 rounded-xl border-2 text-left transition-all ${
                            paymentMethod === "credit_card"
                              ? "border-accent bg-accent/5 shadow-sm"
                              : "border-border hover:border-accent/40 hover:bg-muted/30"
                          }`}
                        >
                          <div className="flex items-center gap-3 mb-2">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                              paymentMethod === "credit_card" ? "bg-accent/20" : "bg-muted"
                            }`}>
                              <CreditCard className={`w-5 h-5 ${paymentMethod === "credit_card" ? "text-accent" : "text-muted-foreground"}`} />
                            </div>
                            <span className="font-semibold text-foreground">Credit Card</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Pay securely with card</p>
                        </button>
                      ) : (
                        <div className="p-5 rounded-xl border-2 border-border text-left opacity-40">
                          <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                              <CreditCard className="w-5 h-5 text-muted-foreground" />
                            </div>
                            <span className="font-semibold text-muted-foreground">Credit Card</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Not available for this booking</p>
                        </div>
                      )}
                    </div>

                    <AnimatePresence>
                      {paymentMethod === "etransfer" && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="p-5 border border-border rounded-xl space-y-3 bg-muted/30">
                            <p className="text-sm font-semibold text-foreground">eTransfer Details</p>
                            <div>
                              <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                                Anticipated Send Date <span className="text-destructive">*</span>
                              </label>
                              <Input
                                type="date"
                                value={etransferDate}
                                onChange={(e) => setEtransferDate(e.target.value)}
                                min={new Date().toISOString().split("T")[0]}
                                className="text-base"
                              />
                              <p className="text-xs text-muted-foreground mt-1.5">When do you plan to send the eTransfer?</p>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <AnimatePresence>
                      {paymentMethod === "credit_card" && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          {depositPaid ? (
                            <div className="p-5 border-2 border-green-500/40 rounded-xl bg-green-50 dark:bg-green-950/30 flex items-center gap-3">
                              <Check className="w-6 h-6 text-green-600 shrink-0" />
                              <div>
                                <p className="text-sm font-semibold text-green-700 dark:text-green-400">Deposit paid successfully</p>
                                <p className="text-xs text-green-700/80 dark:text-green-400/80">A receipt was emailed to you. You can continue.</p>
                              </div>
                            </div>
                          ) : (
                            <div className="p-5 border border-border rounded-xl bg-muted/30 space-y-3">
                              <div>
                                <p className="text-sm font-semibold text-foreground">Pay your deposit now</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                  You'll be redirected to a secure checkout to enter your card details.
                                  {paymentTerm && (
                                    <> Amount due now: <span className="font-semibold text-foreground">${(invoiceTotal * paymentTerm.deposit_percent / 100).toFixed(2)}</span></>
                                  )}
                                </p>
                              </div>
                              <Button
                                type="button"
                                onClick={handlePayWithCard}
                                disabled={processingPayment}
                                className="w-full gap-2"
                                size="lg"
                              >
                                {processingPayment ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <CreditCard className="w-4 h-4" />
                                )}
                                Pay Deposit Securely
                              </Button>
                              <p className="text-[10px] text-muted-foreground text-center">
                                Payments are processed securely by Stripe. We never see your card details.
                              </p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <label className="flex items-start gap-3 text-sm cursor-pointer p-4 rounded-xl border border-border hover:bg-muted/30 transition-colors">
                    <input
                      type="checkbox"
                      checked={paymentAcknowledged}
                      onChange={(e) => setPaymentAcknowledged(e.target.checked)}
                      className="mt-0.5 rounded border-input accent-[hsl(var(--accent))]"
                    />
                    <span className="text-muted-foreground leading-relaxed">
                      I understand and agree to the payment terms above.
                    </span>
                  </label>
                </div>
              )}

              {/* Step: Confirm */}
              {currentStepKey === "confirm" && (
                <div className="space-y-6">
                  <div className="text-center">
                    <h2 className="text-2xl sm:text-3xl font-serif text-foreground font-semibold mb-2">Ready to Confirm</h2>
                    <p className="text-sm text-muted-foreground">
                      Everything looks good for <span className="font-semibold text-foreground">{trip?.name}</span>.
                    </p>
                  </div>

                  <div className="space-y-3 max-w-sm mx-auto">
                    {agreementSigned && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-950/30">
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                        <span className="text-sm font-medium text-green-700 dark:text-green-400">Agreement signed</span>
                      </div>
                    )}
                    {formSubmitted && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-950/30">
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                        <span className="text-sm font-medium text-green-700 dark:text-green-400">Intake form submitted</span>
                      </div>
                    )}
                    {bookingLink?.invoice_items && bookingLink.invoice_items.length > 0 && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-950/30">
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                        <span className="text-sm font-medium text-green-700 dark:text-green-400">Invoice reviewed — ${invoiceTotal.toFixed(2)}</span>
                      </div>
                    )}
                    {paymentMethod && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-950/30">
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                        <span className="text-sm font-medium text-green-700 dark:text-green-400">
                          Payment: {paymentMethod === "etransfer" ? `eTransfer (sending ${etransferDate})` : "Credit Card"}
                        </span>
                      </div>
                    )}
                    {paymentAcknowledged && (
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-950/30">
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                        <span className="text-sm font-medium text-green-700 dark:text-green-400">Payment terms accepted</span>
                      </div>
                    )}
                  </div>

                  <div className="text-center pt-2">
                    <Button onClick={handleComplete} disabled={saving} size="lg" className="gap-2 px-10 text-base">
                      {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                      Complete Booking
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom navigation */}
        {currentStepKey !== "confirm" && (
          <div className="sticky bottom-0 border-t border-border bg-background/80 backdrop-blur-md">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
              <Button
                variant="ghost"
                onClick={() => setStep(s => s - 1)}
                disabled={step === 0}
                className="gap-2"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>
              <Button
                onClick={handleNext}
                disabled={!canProceed() || saving}
                size="lg"
                className="gap-2 px-8"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Next <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BookingWizard;
