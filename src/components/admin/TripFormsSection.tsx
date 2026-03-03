import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { ClipboardList, Plus, Trash2, ExternalLink, Loader2, Eye, Check, Printer } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface FormField {
  id: string;
  label: string;
  type: string;
}

interface TripForm {
  id: string;
  form_id: string;
  forms: {
    id: string;
    name: string;
    description: string | null;
    is_active: boolean;
    fields: FormField[];
  } | null;
}

interface Submission {
  id: string;
  form_id: string;
  data: Record<string, string>;
  created_at: string;
  client_id: string | null;
  clients: { first_name: string; last_name: string; email: string | null } | null;
}

interface AvailableForm {
  id: string;
  name: string;
}

const TripFormsSection = ({ tripId }: { tripId: string }) => {
  const navigate = useNavigate();
  const [tripForms, setTripForms] = useState<TripForm[]>([]);
  const [availableForms, setAvailableForms] = useState<AvailableForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState("");
  const [adding, setAdding] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [previewSub, setPreviewSub] = useState<{ sub: Submission; form: TripForm["forms"] } | null>(null);

  const fetchData = async () => {
    const [{ data: tf }, { data: allForms }] = await Promise.all([
      (supabase.from("trip_forms" as any) as any)
        .select("id, form_id, forms:form_id(id, name, description, is_active, fields)")
        .eq("trip_id", tripId),
      (supabase.from("forms" as any) as any)
        .select("id, name")
        .eq("is_active", true)
        .eq("form_type", "internal")
        .order("name"),
    ]);
    const tripFormsList = (tf as TripForm[]) || [];
    setTripForms(tripFormsList);
    const linkedIds = new Set(tripFormsList.map((t) => t.form_id));
    setAvailableForms(((allForms as AvailableForm[]) || []).filter((f) => !linkedIds.has(f.id)));

    // Fetch submissions for all attached forms
    if (tripFormsList.length > 0) {
      const formIds = tripFormsList.map((t) => t.form_id);
      const { data: subs } = await (supabase.from("form_submissions" as any) as any)
        .select("id, form_id, data, created_at, client_id, clients:client_id(first_name, last_name, email)")
        .in("form_id", formIds)
        .order("created_at", { ascending: false });
      setSubmissions((subs as Submission[]) || []);
    } else {
      setSubmissions([]);
    }
  };

  useEffect(() => { fetchData(); }, [tripId]);

  const addForm = async () => {
    if (!selectedFormId) return;
    setAdding(true);
    await (supabase.from("trip_forms" as any) as any).insert({
      trip_id: tripId,
      form_id: selectedFormId,
    });
    setSelectedFormId("");
    setAdding(false);
    fetchData();
    toast.success("Form linked to event");
  };

  const createAndAttachForm = async () => {
    setCreatingNew(true);
    const defaultFields = [
      { id: crypto.randomUUID(), label: "Dietary Restrictions", type: "text", required: false, placeholder: "Any dietary needs?" },
      { id: crypto.randomUUID(), label: "Special Requests", type: "textarea", required: false, placeholder: "Any additional details..." },
    ];
    const { data: newForm, error } = await (supabase.from("forms" as any) as any)
      .insert({ name: "New Internal Form", fields: defaultFields, form_type: "internal" })
      .select()
      .single();
    if (error || !newForm) {
      toast.error("Failed to create form");
      setCreatingNew(false);
      return;
    }
    // Auto-attach to this event
    await (supabase.from("trip_forms" as any) as any).insert({ trip_id: tripId, form_id: newForm.id });
    setCreatingNew(false);
    toast.success("Form created and attached");
    // Navigate to form editor
    navigate(`/admin/forms/${newForm.id}`);
  };

  const removeForm = async (id: string) => {
    await (supabase.from("trip_forms" as any) as any).delete().eq("id", id);
    fetchData();
    toast.success("Form unlinked");
  };

  const handlePrint = (sub: Submission, formData: TripForm["forms"]) => {
    if (!formData) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    const fields: FormField[] = formData.fields || [];
    const clientName = sub.clients ? `${sub.clients.first_name} ${sub.clients.last_name}` : "Anonymous";
    const rows = fields
      .map((f) => `<tr><td style="padding:8px 12px;font-weight:600;border:1px solid #ddd;background:#f9f7f4;width:35%;">${f.label}</td><td style="padding:8px 12px;border:1px solid #ddd;">${sub.data?.[f.id] || "—"}</td></tr>`)
      .join("");
    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${formData.name} — ${clientName}</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px;color:#333;}
h1{font-size:22px;margin-bottom:4px;}p.sub{font-size:13px;color:#666;margin-bottom:20px;}
table{width:100%;border-collapse:collapse;font-size:14px;}
.footer{margin-top:24px;font-size:11px;color:#999;}</style></head>
<body><h1>${formData.name}</h1>
<p class="sub">${clientName} · Submitted ${format(new Date(sub.created_at), "MMMM d, yyyy")}</p>
<table>${rows}</table>
<p class="footer">Printed from EventQuo Admin</p></body></html>`);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 300);
  };

  // Build a map of form_id → submissions
  const subsByForm = new Map<string, Submission[]>();
  submissions.forEach((s) => {
    const arr = subsByForm.get(s.form_id) || [];
    arr.push(s);
    subsByForm.set(s.form_id, arr);
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <ClipboardList className="w-4 h-4 text-accent" />
          </span>
          Forms
        </h2>
        <Button size="sm" variant="outline" onClick={createAndAttachForm} disabled={creatingNew} className="gap-2">
          {creatingNew ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} New Form
        </Button>
      </div>

      {/* Add form */}
      {availableForms.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <Select value={selectedFormId} onValueChange={setSelectedFormId}>
            <SelectTrigger className="flex-1 h-9 text-sm">
              <SelectValue placeholder="Select a form to attach…" />
            </SelectTrigger>
            <SelectContent>
              {availableForms.map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={addForm} disabled={!selectedFormId || adding} className="gap-1.5">
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Attach
          </Button>
        </div>
      )}

      {tripForms.length === 0 ? (
        <p className="text-sm text-muted-foreground">No forms attached to this event yet.</p>
      ) : (
        <div className="space-y-3">
          {tripForms.map((tf) => {
            const form = tf.forms;
            if (!form) return null;
            const formSubs = subsByForm.get(form.id) || [];
            const hasSubmissions = formSubs.length > 0;
            return (
              <div key={tf.id} className="bg-muted/30 border border-border rounded-sm p-4">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-3 min-w-0">
                    <ClipboardList className="w-4 h-4 text-accent shrink-0" />
                    <div className="min-w-0">
                      <Link to={`/admin/forms/${form.id}`} className="text-sm font-sans font-medium text-foreground hover:text-accent transition-colors truncate block">
                        {form.name}
                      </Link>
                      {form.description && <p className="text-[10px] text-muted-foreground truncate">{form.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {hasSubmissions ? (
                      <span className="text-[10px] font-sans font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-accent/10 text-accent flex items-center gap-1">
                        <Check className="w-3 h-3" /> {formSubs.length} submitted
                      </span>
                    ) : (
                      <span className="text-[10px] font-sans font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                        Pending
                      </span>
                    )}
                    <button onClick={() => removeForm(tf.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Submissions list */}
                {hasSubmissions && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    {formSubs.map((sub) => {
                      const clientName = sub.clients
                        ? `${sub.clients.first_name} ${sub.clients.last_name}`
                        : "Anonymous";
                      return (
                        <div key={sub.id} className="flex items-center justify-between text-sm">
                          <div className="min-w-0">
                            <p className="text-foreground font-medium text-sm">{clientName}</p>
                            <p className="text-[10px] text-muted-foreground">
                              Submitted {format(new Date(sub.created_at), "MMM d, yyyy 'at' h:mm a")}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => setPreviewSub({ sub, form })}
                              className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                              title="View Submission"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handlePrint(sub, form)}
                              className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
                              title="Print"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Submission Preview Dialog */}
      <Dialog open={!!previewSub} onOpenChange={(open) => { if (!open) setPreviewSub(null); }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          {previewSub && previewSub.form && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl">{previewSub.form.name}</DialogTitle>
              </DialogHeader>
              <div className="mt-1 mb-3">
                <p className="text-xs text-muted-foreground">
                  {previewSub.sub.clients
                    ? `${previewSub.sub.clients.first_name} ${previewSub.sub.clients.last_name}`
                    : "Anonymous"}{" "}
                  · Submitted {format(new Date(previewSub.sub.created_at), "MMMM d, yyyy 'at' h:mm a")}
                </p>
              </div>
              <div className="space-y-3">
                {(previewSub.form.fields || []).map((field) => (
                  <div key={field.id} className="border border-border rounded-sm p-3">
                    <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">{field.label}</p>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{previewSub.sub.data?.[field.id] || <span className="text-muted-foreground italic">—</span>}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" size="sm" onClick={() => handlePrint(previewSub.sub, previewSub.form)} className="gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPreviewSub(null)} className="ml-auto">Close</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TripFormsSection;
