import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, CalendarDays, MapPin, ScrollText, ClipboardList, CreditCard, Check, ChevronRight } from "lucide-react";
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

  // Wizard state
  const [step, setStep] = useState(0);
  const [completed, setCompleted] = useState(false);

  // Agreement state
  const [signatureName, setSignatureName] = useState("");
  const [agreementSigned, setAgreementSigned] = useState(false);

  // Form state
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [formSubmitted, setFormSubmitted] = useState(false);

  // Payment state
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
      // Fetch booking link by token
      const { data: bl, error: blErr } = await supabase
        .from("booking_links")
        .select("*")
        .eq("token", token)
        .eq("status", "active")
        .single();

      if (blErr || !bl) {
        setError("This booking link is invalid or has expired.");
        setLoading(false);
        return;
      }

      const link = bl as unknown as BookingLink;
      setBookingLink(link);

      // Mark viewed
      if (!link.viewed_at) {
        await supabase.from("booking_links").update({ viewed_at: new Date().toISOString() } as any).eq("id", link.id);
      }

      // Fetch trip, org, related data in parallel
      const tripRes = await supabase.from("trips").select("id, name, start_date, end_date, destination, cover_photo_url, org_id, client_id").eq("id", link.trip_id).single();

      if (tripRes.data) {
        const t = tripRes.data as any;
        setTrip(t);
        if (t.org_id) {
          const { data: orgData } = await supabase.from("organizations").select("name, logo_url, brand_color").eq("id", t.org_id).single();
          if (orgData) setOrg(orgData as OrgInfo);
        }
      }

      if (link.payment_term_id) {
        const { data } = await supabase.from("payment_terms").select("id, label, deposit_percent, balance_due_days").eq("id", link.payment_term_id).single();
        if (data) setPaymentTerm(data as PaymentTerm);
      }
      if (link.agreement_template_id) {
        const { data } = await supabase.from("agreement_templates").select("id, name, body").eq("id", link.agreement_template_id).single();
        if (data) setAgreementTemplate(data as AgreementTemplate);
      }
      if (link.form_id) {
        const { data } = await supabase.from("forms").select("id, name, description, fields, submit_button_text").eq("id", link.form_id).single();
        if (data) setFormTemplate(data as FormData);
      }

      // Mark started
      if (!link.started_at) {
        await supabase.from("booking_links").update({ started_at: new Date().toISOString() } as any).eq("id", link.id);
      }

      setLoading(false);
    };
    load();
  }, [token]);

  const currentStepKey = steps[step]?.key;

  const handleSignAgreement = async () => {
    if (!signatureName.trim() || !bookingLink || !trip) return;
    setSaving(true);

    // Create an agreement record
    const body = agreementTemplate ? replaceTokens(agreementTemplate.body, trip, org) : "";
    let fullBody = body;
    if (bookingLink.appendix_enabled && bookingLink.appendix_title) {
      fullBody += `\n\n---\n\n## ${bookingLink.appendix_title}\n\n${bookingLink.appendix_body || ""}`;
    }

    const { error } = await supabase.from("agreements").insert({
      trip_id: trip.id,
      title: agreementTemplate?.name || "Booking Agreement",
      body: fullBody,
      status: "signed",
      signed_by_name: signatureName.trim(),
      signed_at: new Date().toISOString(),
      signature_method: "typed",
      signature_data: signatureName.trim(),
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

    // Submit form data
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

    // Attach form to the trip's forms section (trip_forms)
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

    await supabase.from("booking_links").update({
      completed_at: new Date().toISOString(),
      status: "completed",
    } as any).eq("id", bookingLink.id);

    // Auto-update event status to "booked"
    await supabase.from("trips").update({ status: "booked" }).eq("id", bookingLink.trip_id);

    setSaving(false);
    setCompleted(true);
  };

  const canProceed = () => {
    if (currentStepKey === "agreement") return agreementSigned;
    if (currentStepKey === "form") return true; // auto-submit on Next
    if (currentStepKey === "invoice") return true;
    if (currentStepKey === "payment") return paymentAcknowledged;
    return true;
  };

  const handleNext = async () => {
    // Auto-submit form when moving past form step
    if (currentStepKey === "form" && !formSubmitted && formTemplate) {
      const success = await handleSubmitForm();
      if (!success) return;
    }
    setStep(s => s + 1);
  };

  const brandColor = org?.brand_color || "#c9a96e";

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
              <div
                className="prose prose-sm max-w-none text-foreground border border-border rounded-md p-4 max-h-80 overflow-y-auto bg-muted/20"
                dangerouslySetInnerHTML={{ __html: replaceTokens(agreementTemplate.body, trip, org) }}
              />
              {bookingLink?.appendix_enabled && bookingLink.appendix_title && (
                <div className="border border-border rounded-md p-4 bg-muted/20">
                  <h3 className="text-sm font-semibold text-foreground mb-2">{bookingLink.appendix_title}</h3>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{bookingLink.appendix_body}</p>
                </div>
              )}
              {!agreementSigned ? (
                <div className="space-y-3 border-t border-border pt-4">
                  <label className="text-sm text-muted-foreground block">Type your full name to sign this agreement</label>
                  <Input
                    placeholder="Your full legal name"
                    value={signatureName}
                    onChange={(e) => setSignatureName(e.target.value)}
                  />
                  <Button onClick={handleSignAgreement} disabled={!signatureName.trim() || saving} className="gap-1.5">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScrollText className="w-4 h-4" />}
                    Sign Agreement
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-green-600 text-sm font-medium pt-2">
                  <Check className="w-4 h-4" /> Agreement signed by {signatureName}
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
                    {bookingLink.invoice_items.map((item: any, i: number) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-4 py-2 text-foreground">{item.label}</td>
                        <td className="px-4 py-2 text-right text-muted-foreground">{item.quantity || 1}</td>
                        <td className="px-4 py-2 text-right text-muted-foreground">${Number(item.price).toFixed(2)}</td>
                        <td className="px-4 py-2 text-right font-medium text-foreground">${(Number(item.price) * (item.quantity || 1)).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border">
                    <tr>
                      <td colSpan={3} className="px-4 py-2 font-semibold text-foreground text-right">Total</td>
                      <td className="px-4 py-2 text-right font-semibold text-foreground">
                        ${bookingLink.invoice_items.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0).toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {paymentTerm && (
                <div className="p-3 bg-muted/50 rounded-sm text-xs text-muted-foreground border border-border">
                  <p>Deposit due now: <span className="font-semibold text-foreground">${(bookingLink.invoice_items.reduce((sum: number, item: any) => sum + Number(item.price) * (item.quantity || 1), 0) * paymentTerm.deposit_percent / 100).toFixed(2)}</span> ({paymentTerm.deposit_percent}%)</p>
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
              <p className="text-xs text-muted-foreground">
                Your event planner will send you an invoice with the exact amount and payment link shortly after you complete this booking.
              </p>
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
                    <Check className="w-4 h-4" /> Invoice reviewed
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
