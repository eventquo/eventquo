import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, CalendarDays, MapPin, ScrollText, ClipboardList, CreditCard, Check, ChevronRight, Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { format } from "date-fns";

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
const replaceTokens = (body: string, trip: TripInfo | null, org: OrgInfo | null) => {
  if (!body) return body;
  let result = body;
  if (trip) {
    result = result.replace(/\{\{event_name\}\}/g, trip.name || "");
    result = result.replace(/\{\{event_date\}\}/g, trip.start_date ? format(new Date(trip.start_date), "MMMM d, yyyy") : "");
    result = result.replace(/\{\{destination\}\}/g, trip.destination || "");
  }
  if (org) {
    result = result.replace(/\{\{company_name\}\}/g, org.name || "");
  }
  return result;
};

/* ---------- component ---------- */
const BookingWizard = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookingLink, setBookingLink] = useState<BookingLink | null>(null);
  const [trip, setTrip] = useState<TripInfo | null>(null);
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [paymentTerm, setPaymentTerm] = useState<PaymentTerm | null>(null);
  const [agreementTemplate, setAgreementTemplate] = useState<AgreementTemplate | null>(null);
  const [formTemplate, setFormTemplate] = useState<FormData | null>(null);
  const [hasStripe, setHasStripe] = useState(false);

  // Wizard state
  const [step, setStep] = useState(0);
  const [completed, setCompleted] = useState(false);

  // Agreement state — per-signer signatures
  const [signerSignatures, setSignerSignatures] = useState<Record<string, string>>({});
  const [agreementSigned, setAgreementSigned] = useState(false);

  // Form state
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Payment state
  const [paymentMethod, setPaymentMethod] = useState<"credit_card" | "etransfer" | null>(null);
  const [etransferDate, setEtransferDate] = useState("");
  const [paymentAcknowledged, setPaymentAcknowledged] = useState(false);

  const [saving, setSaving] = useState(false);

  // Determine which steps to show
  const steps: { key: string; label: string; icon: any }[] = [];
  steps.push({ key: "overview", label: "Event Details", icon: CalendarDays });
  if (bookingLink?.agreement_template_id) steps.push({ key: "agreement", label: "Agreement", icon: ScrollText });
  if (bookingLink?.form_id) steps.push({ key: "form", label: "Intake Form", icon: ClipboardList });
  if (bookingLink?.invoice_items && bookingLink.invoice_items.length > 0) steps.push({ key: "invoice", label: "Invoice", icon: CreditCard });
  if (bookingLink?.payment_term_id) steps.push({ key: "payment", label: "Payment", icon: CreditCard });
  steps.push({ key: "confirm", label: "Confirmation", icon: Check });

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

  const currentStepKey = steps[step]?.key;
  const signers = (bookingLink?.signers as any[]) || [];

  const allSignersSigned = signers.length === 0 || signers.every(s => signerSignatures[s.id]?.trim());

  const handleSignAgreement = async () => {
    if (!allSignersSigned || !bookingLink || !trip) return;
    setSaving(true);

    const body = agreementTemplate ? replaceTokens(agreementTemplate.body, trip, org) : "";
    let fullBody = body;

    // Add signers block at the top
    if (signers.length > 0) {
      const signerBlock = `<div style="margin-bottom:1.5rem;padding:1rem;border:1px solid #e5e7eb;border-radius:0.5rem;background:#f9fafb"><p style="font-weight:600;margin-bottom:0.5rem">Signers</p>${signers.map(s => `<p>${s.name}${s.email ? ` (${s.email})` : ""}</p>`).join("")}</div>`;
      fullBody = signerBlock + fullBody;
    }

    if (bookingLink.appendix_enabled && bookingLink.appendix_title) {
      fullBody += `\n\n---\n\n<h2>${bookingLink.appendix_title}</h2>\n\n${bookingLink.appendix_body || ""}`;
    }

    // Create one agreement per signer
    const signedNames = signers.map(s => `${s.name}: ${signerSignatures[s.id]}`).join("; ");
    const primarySignerName = signers.length > 0 ? signerSignatures[signers[0].id] : "";

    const { error } = await supabase.from("agreements").insert({
      trip_id: trip.id,
      title: agreementTemplate?.name || "Booking Agreement",
      body: fullBody,
      status: "signed",
      signed_by_name: signers.length > 1 ? signedNames : primarySignerName,
      signed_at: new Date().toISOString(),
      signature_method: "typed",
      signature_data: signers.length > 1 ? signedNames : primarySignerName,
      org_id: bookingLink.org_id,
    });

    setSaving(false);
    if (error) {
      toast.error("Failed to save agreement");
      return;
    }
    setAgreementSigned(true);
    toast.success("Agreement signed!");
  };

  const handleSubmitForm = async () => {
    if (!formTemplate || !bookingLink || !trip) return false;
    setSaving(true);

    const { error } = await supabase.from("form_submissions").insert({
      form_id: formTemplate.id,
      data: formValues,
      client_id: (trip as any).client_id || null,
    });

    if (error) {
      setSaving(false);
      toast.error("Failed to submit form");
      return false;
    }

    await supabase.from("trip_forms").insert({
      trip_id: trip.id,
      form_id: formTemplate.id,
    } as any);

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

  const canProceed = () => {
    if (currentStepKey === "agreement") return agreementSigned;
    if (currentStepKey === "form") return true;
    if (currentStepKey === "invoice") return true;
    if (currentStepKey === "payment") return paymentAcknowledged && !!paymentMethod && (paymentMethod !== "etransfer" || !!etransferDate);
    return true;
  };

  const handleNext = async () => {
    if (currentStepKey === "form" && !formSubmitted && formTemplate) {
      const success = await handleSubmitForm();
      if (!success) return;
    }
    setStep(s => s + 1);
  };

  const brandColor = org?.brand_color || "#c9a96e";

  // Invoice calculations
  const invoiceItems = bookingLink?.invoice_items || [];
  const subtotal = invoiceItems.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0);
  const blTaxRate = bookingLink?.tax_rate || 0;
  const taxAmount = blTaxRate > 0 ? subtotal * (blTaxRate / 100) : 0;
  const invoiceTotal = subtotal + taxAmount;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3 p-8">
          <h1 className="text-xl font-serif text-foreground">Link Unavailable</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4 p-8 max-w-md">
          {org?.logo_url && <img src={org.logo_url} alt={org.name} className="h-12 mx-auto mb-4 object-contain" />}
          <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto">
            <Check className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-serif text-foreground">Booking Complete!</h1>
          <p className="text-sm text-muted-foreground">
            Thank you for completing your booking for <span className="font-medium text-foreground">{trip?.name}</span>.
            {org && <> The team at <span className="font-medium text-foreground">{org.name}</span> will be in touch shortly.</>}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Header */}
      <header className="bg-background border-b border-border sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          {org?.logo_url && <img src={org.logo_url} alt={org.name} className="h-8 object-contain" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{org?.name || "Booking"}</p>
            <p className="text-xs text-muted-foreground truncate">{trip?.name}</p>
          </div>
        </div>
      </header>

      {/* Step indicators */}
      <div className="max-w-2xl mx-auto px-4 py-4">
        <div className="flex items-center gap-1 mb-6">
          {steps.map((s, i) => (
            <div key={s.key} className="flex items-center gap-1 flex-1">
              <div
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[10px] font-sans font-semibold uppercase tracking-wider w-full transition-colors ${
                  i === step
                    ? "bg-accent/10 text-accent border border-accent/20"
                    : i < step
                    ? "text-accent/70 bg-accent/5"
                    : "text-muted-foreground"
                }`}
              >
                <s.icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">{s.label}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-background rounded-lg border border-border p-6 shadow-sm">
          {/* Step: Overview */}
          {currentStepKey === "overview" && (
            <div className="space-y-4">
              {trip?.cover_photo_url && (
                <img src={trip.cover_photo_url} alt={trip.name} className="w-full h-48 object-cover rounded-md" />
              )}
              <h2 className="text-xl font-serif text-foreground">{trip?.name}</h2>
              <div className="space-y-2 text-sm text-muted-foreground">
                {trip?.start_date && (
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4" />
                    <span>
                      {format(new Date(trip.start_date), "MMMM d, yyyy")}
                      {trip.end_date && trip.end_date !== trip.start_date && ` — ${format(new Date(trip.end_date), "MMMM d, yyyy")}`}
                    </span>
                  </div>
                )}
                {trip?.destination && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    <span>{trip.destination}</span>
                  </div>
                )}
              </div>
              {paymentTerm && (
                <div className="p-3 bg-muted/50 rounded-sm text-xs text-muted-foreground border border-border">
                  <p className="font-medium text-foreground text-sm mb-1">Payment Terms: {paymentTerm.label}</p>
                  <p><span className="font-medium text-foreground">{paymentTerm.deposit_percent}%</span> deposit required upfront</p>
                  <p>Balance due <span className="font-medium text-foreground">{paymentTerm.balance_due_days} days</span> before event</p>
                </div>
              )}
            </div>
          )}

          {/* Step: Agreement */}
          {currentStepKey === "agreement" && agreementTemplate && (
            <div className="space-y-4">
              <h2 className="text-lg font-serif text-foreground">{agreementTemplate.name}</h2>

              {/* Signers block */}
              {signers.length > 0 && (
                <div className="p-3 bg-muted/50 rounded-md border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Signers</p>
                  {signers.map((s: any) => (
                    <p key={s.id} className="text-sm text-foreground">{s.name}{s.email ? ` (${s.email})` : ""}</p>
                  ))}
                </div>
              )}

              <div
                className="prose prose-sm max-w-none text-foreground border border-border rounded-md p-4 max-h-80 overflow-y-auto bg-muted/20"
                dangerouslySetInnerHTML={{ __html: replaceTokens(agreementTemplate.body, trip, org) }}
              />
              {bookingLink?.appendix_enabled && bookingLink.appendix_title && (
                <div className="border border-border rounded-md p-4 bg-muted/20">
                  <h3 className="text-sm font-semibold text-foreground mb-2">{bookingLink.appendix_title}</h3>
                  <div className="text-sm text-muted-foreground prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: bookingLink.appendix_body || "" }} />
                </div>
              )}
              {!agreementSigned ? (
                <div className="space-y-3 border-t border-border pt-4">
                  {signers.length > 0 ? (
                    <>
                      <p className="text-sm text-muted-foreground">Each signer must type their full name below to sign this agreement.</p>
                      {signers.map((s: any) => (
                        <div key={s.id} className="space-y-1">
                          <label className="text-xs font-medium text-foreground block">{s.name}</label>
                          <Input
                            placeholder={`${s.name}'s full legal name`}
                            value={signerSignatures[s.id] || ""}
                            onChange={(e) => setSignerSignatures(prev => ({ ...prev, [s.id]: e.target.value }))}
                          />
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <label className="text-sm text-muted-foreground block">Type your full name to sign this agreement</label>
                      <Input
                        placeholder="Your full legal name"
                        value={signerSignatures["__single"] || ""}
                        onChange={(e) => setSignerSignatures(prev => ({ ...prev, __single: e.target.value }))}
                      />
                    </>
                  )}
                  <Button
                    onClick={handleSignAgreement}
                    disabled={!allSignersSigned || saving}
                    className="gap-1.5"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScrollText className="w-4 h-4" />}
                    Sign Agreement
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-sm font-medium pt-2" style={{ color: "hsl(var(--accent))" }}>
                  <Check className="w-4 h-4" /> Agreement signed
                  {signers.length > 0 && ` by ${signers.map((s: any) => s.name).join(", ")}`}
                </div>
              )}
            </div>
          )}

          {/* Step: Form */}
          {currentStepKey === "form" && formTemplate && (
            <div className="space-y-4">
              <h2 className="text-lg font-serif text-foreground">{formTemplate.name}</h2>
              {formTemplate.description && (
                <p className="text-sm text-muted-foreground">{formTemplate.description}</p>
              )}
              {formSubmitted ? (
                <div className="flex items-center gap-2 text-sm font-medium pt-2" style={{ color: "hsl(var(--accent))" }}>
                  <Check className="w-4 h-4" /> Form submitted successfully
                </div>
              ) : (
                <div className="space-y-3">
                  {(Array.isArray(formTemplate.fields) ? formTemplate.fields : []).map((field: any, i: number) => (
                    <div key={i} className="space-y-1">
                      <label className="text-sm font-medium text-foreground block">
                        {field.label || field.name}
                        {field.required && <span className="text-destructive ml-1">*</span>}
                      </label>
                      {field.type === "textarea" ? (
                        <Textarea
                          placeholder={field.placeholder || ""}
                          value={formValues[field.name || field.label] || ""}
                          onChange={(e) => setFormValues(prev => ({ ...prev, [field.name || field.label]: e.target.value }))}
                        />
                      ) : field.type === "select" ? (
                        <select
                          className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground"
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
                        />
                      )}
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground italic">Your responses will be saved when you proceed to the next step.</p>
                </div>
              )}
            </div>
          )}

          {/* Step: Invoice */}
          {currentStepKey === "invoice" && bookingLink?.invoice_items && (
            <div className="space-y-4">
              <h2 className="text-lg font-serif text-foreground">Invoice Summary</h2>
              <div className="border border-border rounded-md overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium text-foreground">Item</th>
                      <th className="text-right px-4 py-2 font-medium text-foreground">Qty</th>
                      <th className="text-right px-4 py-2 font-medium text-foreground">Price</th>
                      <th className="text-right px-4 py-2 font-medium text-foreground">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceItems.map((item: any, i: number) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-4 py-2 text-foreground">{item.label}</td>
                        <td className="px-4 py-2 text-right text-muted-foreground">{item.quantity || 1}</td>
                        <td className="px-4 py-2 text-right text-muted-foreground">${Number(item.price).toFixed(2)}</td>
                        <td className="px-4 py-2 text-right font-medium text-foreground">${(Number(item.price) * (item.quantity || 1)).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td colSpan={3} className="px-4 py-2 text-right text-muted-foreground">Subtotal</td>
                      <td className="px-4 py-2 text-right font-medium text-foreground">${subtotal.toFixed(2)}</td>
                    </tr>
                    {blTaxRate > 0 && (
                      <tr>
                        <td colSpan={3} className="px-4 py-2 text-right text-muted-foreground">Sales Tax ({blTaxRate}%)</td>
                        <td className="px-4 py-2 text-right font-medium text-foreground">${taxAmount.toFixed(2)}</td>
                      </tr>
                    )}
                    <tr className="border-t-2 border-border">
                      <td colSpan={3} className="px-4 py-2 font-bold text-foreground text-right">Total</td>
                      <td className="px-4 py-2 text-right font-bold text-foreground">${invoiceTotal.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {paymentTerm && (
                <div className="p-3 bg-muted/50 rounded-sm text-xs text-muted-foreground border border-border">
                  <p>Deposit due now: <span className="font-semibold text-foreground">${(invoiceTotal * paymentTerm.deposit_percent / 100).toFixed(2)}</span> ({paymentTerm.deposit_percent}%)</p>
                </div>
              )}
            </div>
          )}

          {/* Step: Payment */}
          {currentStepKey === "payment" && paymentTerm && (
            <div className="space-y-4">
              <h2 className="text-lg font-serif text-foreground">Payment Details</h2>
              <div className="p-4 bg-muted/50 rounded-md border border-border space-y-2">
                <p className="text-sm text-muted-foreground">
                  A <span className="font-semibold text-foreground">{paymentTerm.deposit_percent}%</span> deposit is required to confirm your booking.
                </p>
                <p className="text-sm text-muted-foreground">
                  The remaining balance will be due <span className="font-semibold text-foreground">{paymentTerm.balance_due_days} days</span> before your event.
                </p>
              </div>

              {/* Payment method selection */}
              <div className="space-y-3">
                <p className="text-sm font-medium text-foreground">How would you like to pay?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("etransfer")}
                    className={`p-4 rounded-md border-2 text-left transition-all ${paymentMethod === "etransfer" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Banknote className="w-5 h-5 text-accent" />
                      <span className="font-medium text-foreground text-sm">eTransfer</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Pay via Interac eTransfer</p>
                  </button>
                  {hasStripe && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("credit_card")}
                      className={`p-4 rounded-md border-2 text-left transition-all ${paymentMethod === "credit_card" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <CreditCard className="w-5 h-5 text-accent" />
                        <span className="font-medium text-foreground text-sm">Credit Card</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Pay securely with card</p>
                    </button>
                  )}
                  {!hasStripe && (
                    <button
                      type="button"
                      disabled
                      className="p-4 rounded-md border-2 border-border text-left opacity-50 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <CreditCard className="w-5 h-5 text-muted-foreground" />
                        <span className="font-medium text-muted-foreground text-sm">Credit Card</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Not available for this booking</p>
                    </button>
                  )}
                </div>

                {paymentMethod === "etransfer" && (
                  <div className="p-4 border border-border rounded-md space-y-3 bg-muted/30">
                    <p className="text-sm text-foreground font-medium">eTransfer Details</p>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Anticipated Send Date <span className="text-destructive">*</span></label>
                      <Input
                        type="date"
                        value={etransferDate}
                        onChange={(e) => setEtransferDate(e.target.value)}
                        min={new Date().toISOString().split("T")[0]}
                      />
                      <p className="text-xs text-muted-foreground mt-1">When do you plan to send the eTransfer?</p>
                    </div>
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={paymentAcknowledged}
                  onChange={(e) => setPaymentAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-input"
                />
                <span className="text-muted-foreground">
                  I understand and agree to the payment terms above.
                </span>
              </label>
            </div>
          )}

          {/* Step: Confirm */}
          {currentStepKey === "confirm" && (
            <div className="space-y-4 text-center">
              <h2 className="text-lg font-serif text-foreground">Ready to Confirm</h2>
              <p className="text-sm text-muted-foreground">
                Review your selections and click below to complete your booking for <span className="font-medium text-foreground">{trip?.name}</span>.
              </p>
              <div className="space-y-2 text-left max-w-sm mx-auto">
                {agreementSigned && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: "hsl(var(--accent))" }}>
                    <Check className="w-4 h-4" /> Agreement signed
                  </div>
                )}
                {formSubmitted && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: "hsl(var(--accent))" }}>
                    <Check className="w-4 h-4" /> Intake form submitted
                  </div>
                )}
                {bookingLink?.invoice_items && bookingLink.invoice_items.length > 0 && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: "hsl(var(--accent))" }}>
                    <Check className="w-4 h-4" /> Invoice reviewed — ${invoiceTotal.toFixed(2)}
                  </div>
                )}
                {paymentMethod && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: "hsl(var(--accent))" }}>
                    <Check className="w-4 h-4" /> Payment: {paymentMethod === "etransfer" ? `eTransfer (sending ${etransferDate})` : "Credit Card"}
                  </div>
                )}
                {paymentAcknowledged && (
                  <div className="flex items-center gap-2 text-sm" style={{ color: "hsl(var(--accent))" }}>
                    <Check className="w-4 h-4" /> Payment terms accepted
                  </div>
                )}
              </div>
              <Button onClick={handleComplete} disabled={saving} size="lg" className="gap-2 mt-4">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Complete Booking
              </Button>
            </div>
          )}

          {/* Navigation */}
          {currentStepKey !== "confirm" && (
            <div className="flex justify-between pt-6 border-t border-border mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStep(s => s - 1)}
                disabled={step === 0}
              >
                Back
              </Button>
              <Button
                size="sm"
                onClick={handleNext}
                disabled={!canProceed() || saving}
                className="gap-1.5"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Next <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BookingWizard;
