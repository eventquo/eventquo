import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Select as UISelect, SelectContent as UISelectContent, SelectItem as UISelectItem, SelectTrigger as UISelectTrigger, SelectValue as UISelectValue } from "@/components/ui/select";
import { ArrowLeft, Plus, Trash2, GripVertical, Save, Loader2, Code, Copy, Check, Eye, Link2, CalendarDays } from "lucide-react";
import { toast } from "sonner";

interface FormField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  placeholder: string;
}

interface FormData {
  id: string;
  name: string;
  description: string | null;
  fields: FormField[];
  submit_button_text: string;
  success_message: string;
  brand_color: string;
  is_active: boolean;
  trip_id: string | null;
}

interface TripOption {
  id: string;
  name: string;
  client_name: string;
}

const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
  { value: "textarea", label: "Text Area" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
];

const AdminFormDetail = () => {
  const { formId } = useParams();
  const [form, setForm] = useState<FormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEmbed, setShowEmbed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [trips, setTrips] = useState<TripOption[]>([]);

  // Submission stats
  const [submissionCount, setSubmissionCount] = useState(0);

  const fetchForm = async () => {
    const [{ data }, { count }, { data: tripsData }] = await Promise.all([
      (supabase.from("forms" as any) as any).select("*").eq("id", formId).single(),
      (supabase.from("form_submissions" as any) as any).select("id", { count: "exact", head: true }).eq("form_id", formId),
      supabase.from("trips").select("id, name, clients(first_name, last_name)").order("created_at", { ascending: false }),
    ]);
    if (data) {
      setForm({
        ...data,
        fields: Array.isArray(data.fields) ? data.fields : [],
      } as FormData);
    }
    setSubmissionCount(count || 0);
    setTrips(
      ((tripsData as any[]) || []).map((t: any) => ({
        id: t.id,
        name: t.name,
        client_name: t.clients ? `${t.clients.first_name} ${t.clients.last_name}` : "",
      }))
    );
    setLoading(false);
  };

  useEffect(() => { fetchForm(); }, [formId]);

  const save = async () => {
    if (!form) return;
    setSaving(true);
    await (supabase.from("forms" as any) as any).update({
      name: form.name,
      description: form.description,
      fields: form.fields,
      submit_button_text: form.submit_button_text,
      success_message: form.success_message,
      brand_color: form.brand_color,
      is_active: form.is_active,
      trip_id: form.trip_id,
    }).eq("id", form.id);
    setSaving(false);
    toast.success("Form saved");
  };

  const addField = () => {
    if (!form) return;
    setForm({
      ...form,
      fields: [...form.fields, {
        id: crypto.randomUUID(),
        label: "New Field",
        type: "text",
        required: false,
        placeholder: "",
      }],
    });
  };

  const updateField = (id: string, updates: Partial<FormField>) => {
    if (!form) return;
    setForm({
      ...form,
      fields: form.fields.map(f => f.id === id ? { ...f, ...updates } : f),
    });
  };

  const removeField = (id: string) => {
    if (!form) return;
    setForm({ ...form, fields: form.fields.filter(f => f.id !== id) });
  };

  const moveField = (index: number, direction: -1 | 1) => {
    if (!form) return;
    const newFields = [...form.fields];
    const target = index + direction;
    if (target < 0 || target >= newFields.length) return;
    [newFields[index], newFields[target]] = [newFields[target], newFields[index]];
    setForm({ ...form, fields: newFields });
  };

  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
  const formUrl = form ? `https://${projectId}.supabase.co/functions/v1/submit-form?form_id=${form.id}` : "";
  const embedCode = form ? `<iframe src="${formUrl}&embed=1" style="width:100%;min-height:500px;border:none;" title="${form.name}"></iframe>` : "";

  const copyEmbed = () => {
    navigator.clipboard.writeText(embedCode);
    setCopied(true);
    toast.success("Embed code copied");
    setTimeout(() => setCopied(false), 2000);
  };

  const copyLink = () => {
    navigator.clipboard.writeText(formUrl);
    setLinkCopied(true);
    toast.success("Form link copied");
    setTimeout(() => setLinkCopied(false), 2000);
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  if (!form) return <p className="text-muted-foreground">Form not found.</p>;

  const inputClass = "w-full px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <div className="max-w-3xl">
      <Link to="/admin/forms" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Forms
      </Link>

      <div className="flex items-center justify-between mb-6 gap-4">
        <div className="flex-1">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="text-2xl font-serif font-bold text-foreground bg-transparent border-none outline-none w-full"
            placeholder="Form Name"
          />
          <input
            value={form.description || ""}
            onChange={(e) => setForm({ ...form, description: e.target.value || null })}
            className="text-sm text-muted-foreground bg-transparent border-none outline-none w-full mt-1"
            placeholder="Optional description..."
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">{submissionCount} submissions</span>
          <Button variant="outline" size="sm" onClick={() => setShowPreview(!showPreview)} className="gap-2">
            <Eye className="w-4 h-4" /> Preview
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setShowLink(!showLink); setShowEmbed(false); }} className="gap-2">
            <Link2 className="w-4 h-4" /> Link
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setShowEmbed(!showEmbed); setShowLink(false); }} className="gap-2">
            <Code className="w-4 h-4" /> Embed
          </Button>
          <Button size="sm" onClick={save} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </Button>
        </div>
      </div>

      {/* Shareable Link */}
      {showLink && (
        <div className="bg-muted/50 border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-foreground">Shareable Link</h3>
            <Button variant="outline" size="sm" onClick={copyLink} className="gap-2">
              {linkCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {linkCopied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="flex items-center gap-2 bg-background border border-border rounded-lg p-3">
            <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
            <code className="text-xs text-muted-foreground font-mono break-all">{formUrl}</code>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Share this link directly — anyone can fill out the form.</p>
        </div>
      )}

      {/* Embed Code */}
      {showEmbed && (
        <div className="bg-muted/50 border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-foreground">Embed Code</h3>
            <Button variant="outline" size="sm" onClick={copyEmbed} className="gap-2">
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <pre className="text-xs text-muted-foreground bg-background border border-border rounded-lg p-3 overflow-x-auto font-mono">
            {embedCode}
          </pre>
          <p className="text-xs text-muted-foreground mt-2">Paste this into any HTML page to embed your form.</p>
        </div>
      )}

      {/* Settings Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Submit Button Text</label>
          <input value={form.submit_button_text} onChange={(e) => setForm({ ...form, submit_button_text: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Brand Color</label>
          <div className="flex gap-2">
            <input type="color" value={form.brand_color} onChange={(e) => setForm({ ...form, brand_color: e.target.value })} className="w-10 h-9 rounded border border-border cursor-pointer p-0.5" />
            <input value={form.brand_color} onChange={(e) => setForm({ ...form, brand_color: e.target.value })} className={`${inputClass} font-mono`} />
          </div>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Active</label>
          <div className="flex items-center gap-2 mt-1">
            <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
            <span className="text-sm text-muted-foreground">{form.is_active ? "Live" : "Disabled"}</span>
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs text-muted-foreground mb-1">Success Message</label>
        <input value={form.success_message} onChange={(e) => setForm({ ...form, success_message: e.target.value })} className={inputClass} />
      </div>

      {/* Attach to Event */}
      <div className="mt-4 p-4 bg-muted/30 border border-border rounded-xl">
        <label className="block text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5" /> Attach to Event
        </label>
        <p className="text-[11px] text-muted-foreground mb-2">Link this form to an event so it appears in the client's portal.</p>
        <select
          value={form.trip_id || ""}
          onChange={(e) => setForm({ ...form, trip_id: e.target.value || null })}
          className={inputClass}
        >
          <option value="">None (standalone form)</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>{t.name}{t.client_name ? ` — ${t.client_name}` : ""}</option>
          ))}
        </select>
      </div>

      {/* Fields */}
      <div className="mt-8 mb-4 flex items-center justify-between">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground">Fields</h2>
        <Button variant="outline" size="sm" onClick={addField} className="gap-2">
          <Plus className="w-4 h-4" /> Add Field
        </Button>
      </div>

      <div className="space-y-3">
        {form.fields.map((field, index) => (
          <div key={field.id} className="group bg-card border border-border rounded-xl p-4 hover:border-accent/30 transition-all">
            <div className="flex items-start gap-3">
              <div className="flex flex-col gap-1 shrink-0 mt-1">
                <button onClick={() => moveField(index, -1)} disabled={index === 0} className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5">
                  <GripVertical className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-muted-foreground mb-1">Label</label>
                  <input value={field.label} onChange={(e) => updateField(field.id, { label: e.target.value })} className={inputClass} />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-1">Type</label>
                  <Select value={field.type} onValueChange={(v) => updateField(field.id, { type: v })}>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FIELD_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-1">Placeholder</label>
                  <input value={field.placeholder} onChange={(e) => updateField(field.id, { placeholder: e.target.value })} className={inputClass} />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 mt-5">
                <div className="flex items-center gap-1">
                  <Switch checked={field.required} onCheckedChange={(v) => updateField(field.id, { required: v })} />
                  <span className="text-[10px] text-muted-foreground">Req</span>
                </div>
                <button onClick={() => removeField(field.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Live Preview */}
      {showPreview && (
        <div className="mt-8 border border-border rounded-xl p-6 bg-background">
          <h3 className="text-sm font-semibold text-foreground mb-4">Live Preview</h3>
          <div className="max-w-md mx-auto space-y-4">
            {form.fields.map((field) => (
              <div key={field.id}>
                <label className="block text-sm font-medium text-foreground mb-1">
                  {field.label} {field.required && <span className="text-destructive">*</span>}
                </label>
                {field.type === "textarea" ? (
                  <textarea placeholder={field.placeholder} className={`${inputClass} min-h-[80px]`} readOnly />
                ) : (
                  <input type={field.type} placeholder={field.placeholder} className={inputClass} readOnly />
                )}
              </div>
            ))}
            <button
              type="button"
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: form.brand_color }}
            >
              {form.submit_button_text}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminFormDetail;
