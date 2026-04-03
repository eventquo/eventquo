import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { ClipboardList, Plus, Trash2, Loader2, Eye, Check, Printer, Users, Download, CalendarIcon, Clock } from "lucide-react";
import { toast } from "sonner";
import { format, isPast, isToday, addDays } from "date-fns";
import { cn } from "@/lib/utils";
import { useOrgId } from "@/hooks/useOrgId";
import FormComparisonView from "@/components/admin/FormComparisonView";
import { getInputFields } from "@/lib/form-types";
import { parseSchema } from "@/components/FormRenderer";

interface FormField {
  id: string;
  label: string;
  type: string;
}

interface TripForm {
  id: string;
  form_id: string;
  due_date: string | null;
  forms: {
    id: string;
    name: string;
    description: string | null;
    is_active: boolean;
    fields: any;
    required_respondents: string;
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
  const { orgId } = useOrgId();
  const [tripForms, setTripForms] = useState<TripForm[]>([]);
  const [availableForms, setAvailableForms] = useState<AvailableForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState("");
  const [adding, setAdding] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [comparisonForm, setComparisonForm] = useState<TripForm | null>(null);
  const [totalClients, setTotalClients] = useState(1);

  const fetchData = async () => {
    if (!orgId) return;
    const [{ data: tf }, { data: allForms }] = await Promise.all([
      (supabase.from("trip_forms" as any) as any)
        .select("id, form_id, due_date, forms:form_id(id, name, description, is_active, fields, required_respondents)")
        .eq("trip_id", tripId),
      (supabase.from("forms" as any) as any)
        .select("id, name")
        .eq("is_active", true)
        .eq("form_type", "internal")
        .eq("org_id", orgId)
        .order("name"),
    ]);
    const tripFormsList = (tf as TripForm[]) || [];
    setTripForms(tripFormsList);
    const linkedIds = new Set(tripFormsList.map((t) => t.form_id));
    setAvailableForms(((allForms as AvailableForm[]) || []).filter((f) => !linkedIds.has(f.id)));

    // Fetch submissions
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

    // Count total clients on this event
    const [{ data: trip }, { data: tripClients }] = await Promise.all([
      supabase.from("trips").select("client_id").eq("id", tripId).single(),
      (supabase.from("trip_clients" as any) as any).select("client_id").eq("trip_id", tripId),
    ]);
    const clientSet = new Set<string>();
    if (trip?.client_id) clientSet.add(trip.client_id);
    ((tripClients || []) as any[]).forEach((tc: any) => clientSet.add(tc.client_id));
    setTotalClients(Math.max(clientSet.size, 1));
  };

  useEffect(() => { fetchData(); }, [tripId, orgId]);

  const addForm = async () => {
    if (!selectedFormId) return;
    setAdding(true);
    await (supabase.from("trip_forms" as any) as any).insert({
      trip_id: tripId,
      form_id: selectedFormId,
      due_date: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
    });
    setSelectedFormId("");
    setDueDate(undefined);
    setAdding(false);
    fetchData();
    toast.success("Form linked to event");
  };

  const updateDueDate = async (tfId: string, newDate: Date | undefined) => {
    await (supabase.from("trip_forms" as any) as any)
      .update({ due_date: newDate ? format(newDate, "yyyy-MM-dd") : null })
      .eq("id", tfId);
    fetchData();
    toast.success(newDate ? "Due date updated" : "Due date removed");
  };

  const removeForm = async (id: string) => {
    await (supabase.from("trip_forms" as any) as any).delete().eq("id", id);
    fetchData();
    toast.success("Form unlinked");
  };

  // Build submission map
  const subsByForm = new Map<string, Submission[]>();
  submissions.forEach((s) => {
    const arr = subsByForm.get(s.form_id) || [];
    arr.push(s);
    subsByForm.set(s.form_id, arr);
  });

  const getStatusBadge = (form: TripForm["forms"], formSubs: Submission[]) => {
    if (!form) return null;
    // Check if any field requires all respondents
    const schema = form.fields;
    const allRows = schema?.steps
      ? (schema.steps as any[]).flatMap((s: any) => s.rows || [])
      : (schema?.rows || []);
    const hasAllField = allRows.some((r: any) => (r.fields || []).some((f: any) => f.required_respondents === "all"));
    const required = hasAllField ? "all" : ((form.required_respondents || "one") as string);
    const subCount = formSubs.length;

    if (required === "all") {
      if (subCount >= totalClients) {
        return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-300 text-[10px] gap-1"><Check className="w-3 h-3" /> {subCount}/{totalClients}</Badge>;
      } else if (subCount > 0) {
        return <Badge variant="outline" className="text-amber-600 border-amber-300 text-[10px]">{subCount}/{totalClients}</Badge>;
      }
      return <Badge variant="outline" className="text-muted-foreground text-[10px]">0/{totalClients}</Badge>;
    }

    // "one" mode
    if (subCount > 0) {
      return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-300 text-[10px] gap-1"><Check className="w-3 h-3" /> Completed</Badge>;
    }
    return <Badge variant="outline" className="text-muted-foreground text-[10px]">Pending</Badge>;
  };

  const handleDownloadPdf = (form: TripForm["forms"], formSubs: Submission[]) => {
    if (!form) return;
    const schema = parseSchema(form.fields);
    const inputFields = getInputFields(schema);
    
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const questionsHtml = inputFields.map((field) => {
      const answersHtml = formSubs.map((sub) => {
        const name = sub.clients ? `${sub.clients.first_name} ${sub.clients.last_name}` : "Anonymous";
        const answer = sub.data?.[field.id] || "—";
        return `<div style="display:flex;gap:12px;margin-bottom:8px;">
          <div style="width:140px;font-weight:600;color:#666;font-size:12px;flex-shrink:0;">${name}</div>
          <div style="flex:1;font-size:14px;color:#222;">${answer}</div>
        </div>`;
      }).join("");
      
      return `<div style="border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin-bottom:12px;">
        <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#999;margin-bottom:10px;">${field.label}</p>
        ${formSubs.length > 0 ? answersHtml : '<p style="font-size:13px;color:#999;font-style:italic;">No responses</p>'}
      </div>`;
    }).join("");

    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${form.name} — Summary</title>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px;color:#333;max-width:800px;margin:0 auto;}
h1{font-size:22px;margin-bottom:4px;}p.sub{font-size:13px;color:#666;margin-bottom:24px;}
.footer{margin-top:24px;font-size:11px;color:#999;}</style></head>
<body><h1>${form.name}</h1>
<p class="sub">${formSubs.length} response(s) · Generated ${format(new Date(), "MMMM d, yyyy")}</p>
${questionsHtml}
<p class="footer">Generated from EventQuo</p></body></html>`);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 300);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <ClipboardList className="w-4 h-4 text-accent" />
          </span>
          Forms
        </h2>
        <Button size="sm" onClick={() => setShowAttach(prev => !prev)} className="gap-2">
          <Plus className="w-4 h-4" /> Attach Form
        </Button>
      </div>

      {showAttach && (
        availableForms.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <Select value={selectedFormId} onValueChange={setSelectedFormId}>
              <SelectTrigger className="flex-1 min-w-[160px] h-9 text-sm"><SelectValue placeholder="Select a form to attach…" /></SelectTrigger>
              <SelectContent>
                {availableForms.map((f) => (<SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>))}
              </SelectContent>
            </Select>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("gap-1.5 h-9 text-xs", !dueDate && "text-muted-foreground")}>
                  <CalendarIcon className="w-3.5 h-3.5" />
                  {dueDate ? format(dueDate, "MMM d, yyyy") : "Due date (optional)"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dueDate}
                  onSelect={setDueDate}
                  disabled={(date) => isPast(date) && !isToday(date)}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
                {dueDate && (
                  <div className="px-3 pb-3">
                    <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => setDueDate(undefined)}>Clear date</Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
            <Button size="sm" onClick={addForm} disabled={!selectedFormId || adding} className="gap-1.5 h-9">
              {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Attach
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground mb-4">All forms are already attached.</p>
        )
      )}

      {tripForms.length === 0 ? (
        <p className="text-sm text-muted-foreground">No forms attached to this event yet.</p>
      ) : (
        <div className="space-y-3">
          {tripForms.map((tf) => {
            const form = tf.forms;
            if (!form) return null;
            const formSubs = subsByForm.get(form.id) || [];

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
                      {tf.due_date && (() => {
                        const due = new Date(tf.due_date + "T00:00:00");
                        const overdue = isPast(due) && !isToday(due) && formSubs.length === 0;
                        const soon = !overdue && due <= addDays(new Date(), 3) && formSubs.length === 0;
                        return (
                          <Popover>
                            <PopoverTrigger asChild>
                              <button className={cn(
                                "flex items-center gap-1 text-[10px] mt-0.5",
                                overdue ? "text-destructive" : soon ? "text-amber-600" : "text-muted-foreground"
                              )}>
                                <Clock className="w-3 h-3" />
                                Due {format(due, "MMM d, yyyy")}
                                {overdue && " · Overdue"}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                mode="single"
                                selected={due}
                                onSelect={(d) => updateDueDate(tf.id, d)}
                                initialFocus
                                className={cn("p-3 pointer-events-auto")}
                              />
                              <div className="px-3 pb-3">
                                <Button variant="ghost" size="sm" className="w-full text-xs" onClick={() => updateDueDate(tf.id, undefined)}>Remove due date</Button>
                              </div>
                            </PopoverContent>
                          </Popover>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(form.required_respondents || "one") === "all" && (
                      <Users className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                    {getStatusBadge(form, formSubs)}
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1 h-7 text-xs"
                      onClick={() => setComparisonForm(tf)}
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </Button>
                    <button onClick={() => removeForm(tf.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Quick submission summary */}
                {formSubs.length > 0 && (
                  <div className="mt-3 border-t border-border pt-3 flex flex-wrap gap-2">
                    {formSubs.map((sub) => {
                      const name = sub.clients ? `${sub.clients.first_name} ${sub.clients.last_name}`.trim() : "Anonymous";
                      return (
                        <span key={sub.id} className="text-[10px] px-2 py-1 rounded-md bg-accent/5 text-muted-foreground">
                          {name} · {format(new Date(sub.created_at), "MMM d")}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Comparison View Dialog */}
      <Dialog open={!!comparisonForm} onOpenChange={(open) => { if (!open) setComparisonForm(null); }}>
        <DialogContent className="sm:max-w-3xl w-[95vw] h-[95vh] flex flex-col overflow-hidden">
          {comparisonForm && comparisonForm.forms && (
            <FormComparisonView
              formName={comparisonForm.forms.name}
              rawFields={comparisonForm.forms.fields}
              submissions={subsByForm.get(comparisonForm.forms.id) || []}
              requiredRespondents={(comparisonForm.forms.required_respondents || "one") as "one" | "all"}
              totalClients={totalClients}
              onDownloadPdf={() => handleDownloadPdf(comparisonForm.forms, subsByForm.get(comparisonForm.forms!.id) || [])}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TripFormsSection;
