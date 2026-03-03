import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ClipboardList, CheckCircle2, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
} from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

interface FormField {
  id: string;
  label: string;
  type: string;
  placeholder?: string;
  required?: boolean;
}

interface FormWithTrip {
  formId: string;
  formName: string;
  formDescription: string | null;
  brandColor: string;
  tripId: string;
  tripName: string;
  submitted: boolean;
  submittedAt: string | null;
}

const ClientForms = () => {
  const { user } = useAuth();
  const [forms, setForms] = useState<FormWithTrip[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialog state
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetchForms();
  }, [user]);

  const fetchForms = async () => {
    const { data: tf } = await (supabase.from("trip_forms" as any) as any)
      .select("form_id, trip_id, forms:form_id(id, name, description, brand_color), trips:trip_id(id, name)")
      .order("created_at", { ascending: false });

    if (!tf || tf.length === 0) {
      setLoading(false);
      return;
    }

    const { data: clientRecord } = await supabase
      .from("clients")
      .select("id")
      .eq("user_id", user!.id)
      .maybeSingle();

    const formIds = tf.map((t: any) => t.form_id);
    let submissions: any[] = [];
    if (clientRecord) {
      const { data: subs } = await supabase
        .from("form_submissions")
        .select("form_id, created_at")
        .eq("client_id", clientRecord.id)
        .in("form_id", formIds);
      submissions = subs || [];
    }

    const submissionMap = new Map<string, string>();
    submissions.forEach((s) => submissionMap.set(s.form_id, s.created_at));

    const mapped: FormWithTrip[] = tf
      .filter((t: any) => t.forms && t.trips)
      .map((t: any) => ({
        formId: t.forms.id,
        formName: t.forms.name,
        formDescription: t.forms.description,
        brandColor: t.forms.brand_color || "#c9a96e",
        tripId: t.trips.id,
        tripName: t.trips.name,
        submitted: submissionMap.has(t.form_id),
        submittedAt: submissionMap.get(t.form_id) || null,
      }));

    setForms(mapped);
    setLoading(false);
  };

  const openForm = async (formId: string) => {
    setSelectedFormId(formId);
    setFormLoading(true);
    setSubmitted(false);
    setValues({});
    const { data: f } = await supabase
      .from("forms")
      .select("*")
      .eq("id", formId)
      .maybeSingle();
    setFormData(f);
    setFormLoading(false);
  };

  const closeDialog = () => {
    setSelectedFormId(null);
    setFormData(null);
    setValues({});
    setSubmitted(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;
    setSubmitting(true);
    try {
      // Get client_id for the current user
      const { data: clientRecord } = await supabase
        .from("clients")
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();

      const res = await supabase.functions.invoke("submit-form", {
        body: { form_id: formData.id, client_id: clientRecord?.id, ...values },
      });
      if (res.error) throw res.error;
      setSubmitted(true);
      // Refresh the list so status updates
      fetchForms();
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  const pending = forms.filter((f) => !f.submitted);
  const completed = forms.filter((f) => f.submitted);
  const fields: FormField[] = formData?.fields || [];

  return (
    <div className="max-w-4xl">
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
                {pending.map((f) => (
                  <button
                    key={`${f.formId}-${f.tripId}`}
                    onClick={() => openForm(f.formId)}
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
                      <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2.5 py-1 bg-accent/10 text-accent rounded-full">
                        Pending
                      </span>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {completed.length > 0 && (
            <div>
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Completed ({completed.length})
              </h2>
              <div className="space-y-2">
                {completed.map((f) => (
                  <div
                    key={`${f.formId}-${f.tripId}`}
                    className="flex items-center justify-between p-4 bg-background border border-border rounded-sm opacity-75"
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
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Form Dialog */}
      <ResponsiveDialog open={!!selectedFormId} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <ResponsiveDialogContent className="sm:max-w-lg">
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
          ) : submitted ? (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>Submitted!</ResponsiveDialogTitle>
                <ResponsiveDialogDescription>{formData.success_message}</ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
              <div className="flex flex-col items-center py-6 gap-4">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center text-white text-2xl"
                  style={{ background: formData.brand_color || "#c9a96e" }}
                >
                  ✓
                </div>
                <Button variant="outline" onClick={closeDialog}>Close</Button>
              </div>
            </>
          ) : (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>{formData.name}</ResponsiveDialogTitle>
                {formData.description && (
                  <ResponsiveDialogDescription>{formData.description}</ResponsiveDialogDescription>
                )}
              </ResponsiveDialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 mt-2">
                {fields.map((f) => (
                  <div key={f.id} className="space-y-1.5">
                    <Label htmlFor={f.id}>
                      {f.label}{f.required && <span className="text-destructive"> *</span>}
                    </Label>
                    {f.type === "textarea" ? (
                      <Textarea
                        id={f.id}
                        placeholder={f.placeholder || ""}
                        required={f.required}
                        value={values[f.id] || ""}
                        onChange={(e) => setValues({ ...values, [f.id]: e.target.value })}
                      />
                    ) : (
                      <Input
                        id={f.id}
                        type={f.type}
                        placeholder={f.placeholder || ""}
                        required={f.required}
                        value={values[f.id] || ""}
                        onChange={(e) => setValues({ ...values, [f.id]: e.target.value })}
                      />
                    )}
                  </div>
                ))}
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full"
                  style={{ background: formData.brand_color || undefined }}
                >
                  {submitting ? "Submitting…" : formData.submit_button_text}
                </Button>
              </form>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </div>
  );
};

export default ClientForms;
