import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { ClipboardList, CheckCircle2, ExternalLink, Printer, Pencil } from "lucide-react";
import { format } from "date-fns";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
} from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import FormRenderer, { getFieldsFromRaw, isMultiStepRaw } from "@/components/FormRenderer";

interface FormWithTrip {
  formId: string;
  formName: string;
  formDescription: string | null;
  brandColor: string;
  tripId: string;
  tripName: string;
  clientId: string;
  submitted: boolean;
  submittedAt: string | null;
  submissionId: string | null;
  submissionData: Record<string, string> | null;
}

const ClientForms = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading } = useClientPortal();
  const [forms, setForms] = useState<FormWithTrip[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialog state
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [dialogMode, setDialogMode] = useState<"fill" | "view" | "edit">("fill");
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ctxLoading) return;
    fetchForms();
  }, [clientIds, ctxLoading]);

  const fetchForms = async () => {
    if (clientIds.length === 0) { setForms([]); setLoading(false); return; }

    // Get trip IDs this client is associated with
    const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
      supabase.from("trips").select("id, name, client_id").in("client_id", clientIds),
      supabase.from("trip_clients").select("trip_id, client_id, trips:trip_id(id, name)").in("client_id", clientIds),
    ]);

    const tripMap = new Map<string, string>();
    const tripClientMap = new Map<string, string>();
    (primaryTrips || []).forEach((t: any) => {
      tripMap.set(t.id, t.name);
      tripClientMap.set(t.id, t.client_id);
    });
    ((linkedRows || []) as any[]).forEach(tc => {
      if (tc.trips) {
        tripMap.set(tc.trips.id, tc.trips.name);
        tripClientMap.set(tc.trips.id, tc.client_id);
      }
    });
    const tripIds = Array.from(tripMap.keys());
    if (tripIds.length === 0) { setForms([]); setLoading(false); return; }

    // Get forms linked to those trips
    const { data: tf } = await (supabase.from("trip_forms" as any) as any)
      .select("form_id, trip_id, forms:form_id(id, name, description, brand_color)")
      .in("trip_id", tripIds)
      .order("created_at", { ascending: false });

    if (!tf || tf.length === 0) {
      setForms([]);
      setLoading(false);
      return;
    }

    const formIds = tf.map((t: any) => t.form_id);
    let submissions: any[] = [];
    if (clientId) {
      const { data: subs } = await supabase
        .from("form_submissions")
        .select("id, form_id, created_at, data")
        .in("client_id", clientIds)
        .in("form_id", formIds);
      submissions = subs || [];
    }

    const submissionMap = new Map<string, any>();
    submissions.forEach((s) => submissionMap.set(s.form_id, s));

    const mapped: FormWithTrip[] = tf
      .filter((t: any) => t.forms)
      .map((t: any) => {
        const sub = submissionMap.get(t.form_id);
        return {
          formId: t.forms.id,
          formName: t.forms.name,
          formDescription: t.forms.description,
          brandColor: t.forms.brand_color || "#c9a96e",
          tripId: t.trip_id,
          tripName: tripMap.get(t.trip_id) || "Event",
          clientId: tripClientMap.get(t.trip_id) || clientId || "",
          submitted: !!sub,
          submittedAt: sub?.created_at || null,
          submissionId: sub?.id || null,
          submissionData: (sub?.data as Record<string, string>) || null,
        };
      });

    setForms(mapped);
    setLoading(false);
  };

  const draftKey = (formId: string) => `eq:formDraft:${clientId || "anon"}:${formId}`;

  const openForm = async (formId: string, mode: "fill" | "view" = "fill") => {
    setSelectedFormId(formId);
    setFormLoading(true);
    setDialogMode(mode);
    setValues({});

    const { data: f } = await supabase
      .from("forms")
      .select("*")
      .eq("id", formId)
      .maybeSingle();

    setFormData(f);

    // Pre-fill values if viewing/editing a submission
    const formEntry = forms.find((fm) => fm.formId === formId);
    if (formEntry?.submissionData) {
      setValues(formEntry.submissionData);
    } else if (mode === "fill") {
      // Restore draft from localStorage
      try {
        const raw = localStorage.getItem(draftKey(formId));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            setValues(parsed);
            toast.info("Restored your saved progress");
          }
        }
      } catch {/* ignore */}
    }

    setFormLoading(false);
  };

  // Auto-save draft as user types (only for new submissions in fill mode)
  useEffect(() => {
    if (!selectedFormId || dialogMode !== "fill") return;
    const formEntry = forms.find((fm) => fm.formId === selectedFormId);
    if (formEntry?.submitted) return;
    if (Object.keys(values).length === 0) return;
    try {
      localStorage.setItem(draftKey(selectedFormId), JSON.stringify(values));
    } catch {/* ignore */}
  }, [values, selectedFormId, dialogMode, forms, clientId]);

  const closeDialog = () => {
    setSelectedFormId(null);
    setFormData(null);
    setValues({});
    setDialogMode("fill");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;
    if (isPreview) { toast.info("Form submission disabled in preview mode"); return; }
    setSubmitting(true);
    try {
      const formEntry = forms.find((fm) => fm.formId === formData.id);

      if (formEntry?.submissionId && dialogMode === "edit") {
        const { error } = await supabase
          .from("form_submissions")
          .update({ data: values })
          .eq("id", formEntry.submissionId);
        if (error) throw error;
        toast.success("Form updated successfully.");
      } else {
        const res = await supabase.functions.invoke("submit-form", {
          body: { form_id: formData.id, client_id: formEntry?.clientId || clientId || undefined, ...values },
        });
        if (res.error) throw res.error;
        try { localStorage.removeItem(draftKey(formData.id)); } catch {/* ignore */}
        toast.success("Form submitted successfully.");
      }

      await fetchForms();
      setDialogMode("view");
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  const handlePrint = () => {
    if (!printRef.current || !formData) return;
    const fields = getFieldsFromRaw(formData.fields);
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const rows = fields
      .map((f) => `<tr><td style="padding:8px 12px;font-weight:600;border:1px solid #ddd;background:#f9f7f4;width:35%;">${f.label}</td><td style="padding:8px 12px;border:1px solid #ddd;">${values[f.id] || "—"}</td></tr>`)
      .join("");

    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${formData.name}</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px;color:#333;}
h1{font-size:22px;margin-bottom:4px;}p.sub{font-size:13px;color:#666;margin-bottom:20px;}
table{width:100%;border-collapse:collapse;font-size:14px;}
.footer{margin-top:24px;font-size:11px;color:#999;}</style></head>
<body><h1>${formData.name}</h1>
<p class="sub">Submitted ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
<table>${rows}</table>
<p class="footer">Printed from EventQuo Client Portal</p>
</body></html>`);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 300);
  };

  const pending = forms.filter((f) => !f.submitted);
  const completed = forms.filter((f) => f.submitted);

  return (
    <div>
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Forms</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Forms your planner has shared with you. Please complete any pending forms.
      </p>

      {loading ? (
        <p className="text-muted-foreground text-sm">Loading forms…</p>
      ) : forms.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <ClipboardList className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No forms have been shared with you yet.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {pending.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-4 flex items-center gap-2">
                <ClipboardList className="w-4 h-4" /> Needs Your Attention ({pending.length})
              </h2>
              <div className="space-y-3">
                {pending.map((f) => {
                  let hasDraft = false;
                  try {
                    const raw = localStorage.getItem(draftKey(f.formId));
                    if (raw) {
                      const parsed = JSON.parse(raw);
                      hasDraft = parsed && typeof parsed === "object" && Object.keys(parsed).length > 0;
                    }
                  } catch {/* ignore */}
                  return (
                  <button
                    key={`${f.formId}-${f.tripId}`}
                    onClick={() => openForm(f.formId, "fill")}
                    className="w-full flex items-center justify-between p-4 bg-background border-2 border-accent/30 rounded-sm hover:border-accent transition-colors group text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: f.brandColor + "20", color: f.brandColor }}
                      >
                        <ClipboardList className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-sans font-semibold text-foreground truncate">{f.formName}</p>
                        <p className="text-xs text-muted-foreground truncate">For: {f.tripName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[10px] font-sans font-semibold tracking-widest uppercase px-2.5 py-1 rounded-full ${hasDraft ? "bg-blue-500/10 text-blue-600" : "bg-accent/10 text-accent"}`}>
                        {hasDraft ? "In Progress" : "Pending"}
                      </span>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                    </div>
                  </button>
                  );
                })}
              </div>
            </div>
          )}

          {completed.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Submitted ({completed.length})
              </h2>
              <div className="space-y-2">
                {completed.map((f) => (
                  <button
                    key={`${f.formId}-${f.tripId}`}
                    onClick={() => openForm(f.formId, "view")}
                    className="w-full flex items-center justify-between p-4 bg-background border border-border rounded-sm hover:border-accent/40 transition-colors group text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-sans font-medium text-foreground truncate">{f.formName}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          For: {f.tripName} · Submitted {f.submittedAt ? format(new Date(f.submittedAt), "MMM d, yyyy") : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2.5 py-1 bg-green-500/10 text-green-600 rounded-full">
                        Submitted
                      </span>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Form Dialog */}
      <ResponsiveDialog open={!!selectedFormId} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <ResponsiveDialogContent
          className={
            formData?.form_width_type === "full"
              ? "sm:max-w-[95vw] sm:w-[95vw]"
              : "sm:max-w-2xl"
          }
          style={
            formData?.form_width_type === "fixed" && formData?.form_max_width
              ? { maxWidth: `min(95vw, ${formData.form_max_width}px)`, width: "100%" }
              : undefined
          }
        >
          {formLoading ? (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>Loading…</ResponsiveDialogTitle>
                <ResponsiveDialogDescription>Please wait</ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
              <p className="text-sm text-muted-foreground py-8 text-center">Loading form…</p>
            </>
          ) : !formData ? (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>Form not found</ResponsiveDialogTitle>
                <ResponsiveDialogDescription>This form may no longer be available.</ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
            </>
          ) : dialogMode === "view" ? (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>{formData.name}</ResponsiveDialogTitle>
                <ResponsiveDialogDescription>
                  Submitted {forms.find((fm) => fm.formId === formData.id)?.submittedAt
                    ? format(new Date(forms.find((fm) => fm.formId === formData.id)!.submittedAt!), "MMMM d, yyyy")
                    : ""}
                </ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
              <div ref={printRef} className="mt-2">
                <FormRenderer rawFields={formData.fields} values={values} onChange={setValues} readOnly inputSize={formData.input_size || "md"} />
              </div>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print
                </Button>
                {!isPreview && (
                  <Button variant="outline" size="sm" onClick={() => setDialogMode("edit")} className="gap-1.5">
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={closeDialog} className="ml-auto">Close</Button>
              </div>
            </>
          ) : (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>{dialogMode === "edit" ? `Edit: ${formData.name}` : formData.name}</ResponsiveDialogTitle>
                {formData.description && (
                  <ResponsiveDialogDescription>{formData.description}</ResponsiveDialogDescription>
                )}
              </ResponsiveDialogHeader>
              {dialogMode === "fill" && !forms.find((fm) => fm.formId === formData.id)?.submitted && (
                <p className="text-xs text-muted-foreground -mt-1 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-500" />
                  Your progress is saved automatically — you can close and come back anytime.
                </p>
              )}
              <form onSubmit={handleSubmit} className="space-y-4 mt-2">
                {(() => {
                  const multiStep = isMultiStepRaw(formData.fields);
                  const submitBtn = (
                    <Button
                      type="submit"
                      disabled={submitting || isPreview}
                      className="w-full"
                      style={{ background: formData.brand_color || undefined }}
                    >
                      {submitting ? "Submitting…" : dialogMode === "edit" ? "Save Changes" : formData.submit_button_text}
                    </Button>
                  );
                  return (
                    <>
                      <FormRenderer
                        rawFields={formData.fields}
                        values={values}
                        onChange={setValues}
                        brandColor={formData.brand_color}
                        labelStyle={formData.label_style || "above"}
                        inputBorderRadius={formData.input_border_radius ?? undefined}
                        inputSize={formData.input_size || "md"}
                        submitButton={multiStep ? submitBtn : undefined}
                      />
                      {!multiStep && submitBtn}
                      {dialogMode === "fill" && (
                        <Button type="button" variant="outline" size="sm" onClick={closeDialog} className="w-full">
                          Save & Finish Later
                        </Button>
                      )}
                    </>
                  );
                })()}
              </form>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </div>
  );
};

export default ClientForms;
