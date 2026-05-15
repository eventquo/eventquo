import { useEffect, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogHeader, ResponsiveDialogTitle } from "@/components/ui/responsive-dialog";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ArrowLeft, Plus, Trash2, Save, Loader2, Code, Copy, Check, Eye, Link2,
  Globe, FolderOpen, ChevronDown, ChevronUp, Printer, User, Settings,
  GripVertical, Columns2, Columns3, Type, AlignLeft, Minus, EyeOff, Download, CheckCircle2,
  Layers, Users
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  FormSchema, FormRow, FormField, FormSettings, FormStep, ContactMapping,
  isLegacySchema, migrateToV2, createRow, createField, createStep,
  FIELD_TYPES, isStaticField, getInputFields, getAllFields, getAllRows, isFieldVisible,
  hasSteps, getSteps,
  FieldType, VisibilityRule, VisibilityCondition, STANDARD_CONTACT_FIELDS,
  RequiredRespondents,
} from "@/lib/form-types";
import { useCustomFields, CustomField } from "@/hooks/useCustomFields";
import FormRenderer, { isMultiStepRaw } from "@/components/FormRenderer";

interface FormData {
  id: string;
  name: string;
  description: string | null;
  fields: any;
  submit_button_text: string;
  success_message: string;
  brand_color: string;
  is_active: boolean;
  form_type: string;
  font_family: string | null;
  background_color: string | null;
  border_radius: number | null;
  button_style: string;
  input_border_radius: number | null;
  button_color: string | null;
  form_padding: number | null;
  label_style: string;
  form_width_type: string;
  form_max_width: number;
  transparent_background: boolean;
  button_icon: string | null;
  button_hover_animation: string;
  show_top_bar: boolean;
  form_border_color: string | null;
  form_border_width: number;
  required_respondents: RequiredRespondents;
  input_size: "sm" | "md" | "lg";
}

const AdminFormDetail = () => {
  const { formId } = useParams();
  const [form, setForm] = useState<FormData | null>(null);
  const [schema, setSchema] = useState<FormSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showEmbed, setShowEmbed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [dragRowIndex, setDragRowIndex] = useState<number | null>(null);
  const [dragField, setDragField] = useState<{ rowId: string; fieldIndex: number } | null>(null);

  const { fields: customFields } = useCustomFields("contact");

  const [submissionCount, setSubmissionCount] = useState(0);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [expandedSubmission, setExpandedSubmission] = useState<string | null>(null);
  const [selectedSubs, setSelectedSubs] = useState<Set<string>>(new Set());
  const [deletingSub, setDeletingSub] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const fetchForm = async () => {
    const [{ data }, { data: subs }] = await Promise.all([
      (supabase.from("forms" as any) as any).select("*").eq("id", formId).single(),
      (supabase.from("form_submissions" as any) as any)
        .select("id, data, created_at, client_id, clients:client_id(first_name, last_name, email)")
        .eq("form_id", formId)
        .order("created_at", { ascending: false }),
    ]);
    if (data) {
      const fd = {
        ...data,
        fields: data.fields,
        form_type: data.form_type || "external",
        font_family: data.font_family || null,
        background_color: data.background_color || null,
        border_radius: data.border_radius ?? null,
        button_style: data.button_style || "filled",
        input_border_radius: data.input_border_radius ?? null,
        button_color: data.button_color || null,
        form_padding: data.form_padding ?? null,
        label_style: data.label_style || "above",
        form_width_type: (data as any).form_width_type || "fixed",
        form_max_width: (data as any).form_max_width ?? 640,
        transparent_background: (data as any).transparent_background ?? false,
        button_icon: (data as any).button_icon || null,
        button_hover_animation: (data as any).button_hover_animation || "none",
        show_top_bar: (data as any).show_top_bar ?? true,
        form_border_color: (data as any).form_border_color || null,
        form_border_width: (data as any).form_border_width ?? 0,
        required_respondents: (data as any).required_respondents || "one",
        input_size: ((data as any).input_size || "md") as "sm" | "md" | "lg",
      } as FormData;
      setForm(fd);

      // Parse schema
      if (isLegacySchema(fd.fields)) {
        setSchema(migrateToV2(fd.fields));
      } else if (fd.fields?.version === 2) {
        setSchema(fd.fields as FormSchema);
      } else {
        setSchema(migrateToV2([]));
      }
    }
    setSubmissions(subs || []);
    setSubmissionCount((subs || []).length);
    setLoading(false);
  };

  useEffect(() => { fetchForm(); }, [formId]);

  const save = async () => {
    if (!form || !schema) return;
    setSaving(true);
    await (supabase.from("forms" as any) as any).update({
      name: form.name,
      description: form.description,
      fields: schema,
      submit_button_text: form.submit_button_text,
      success_message: form.success_message,
      brand_color: form.brand_color,
      is_active: form.is_active,
      form_type: form.form_type,
      font_family: form.font_family,
      background_color: form.background_color,
      border_radius: form.border_radius,
      button_style: form.button_style,
      input_border_radius: form.input_border_radius,
      button_color: form.button_color,
      form_padding: form.form_padding,
      label_style: form.label_style,
      form_width_type: form.form_width_type,
      form_max_width: form.form_max_width,
      transparent_background: form.transparent_background,
      button_icon: form.button_icon,
      button_hover_animation: form.button_hover_animation,
      show_top_bar: form.show_top_bar,
      form_border_color: form.form_border_color,
      form_border_width: form.form_border_width,
      required_respondents: form.required_respondents,
      input_size: form.input_size,
    }).eq("id", form.id);
    setSaving(false);
    toast.success("Form saved");
  };

  // ─── Step-aware helpers ───
  const useSteps = schema ? hasSteps(schema) : false;
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  /** Get the rows array to operate on (active step's rows or flat rows) */
  const getActiveRows = (): FormRow[] => {
    if (!schema) return [];
    if (useSteps && schema.steps) return schema.steps[activeStepIndex]?.rows || [];
    return schema.rows;
  };

  /** Update rows in the active context (step or flat) */
  const setActiveRows = (newRows: FormRow[]) => {
    if (!schema) return;
    if (useSteps && schema.steps) {
      const steps = [...schema.steps];
      steps[activeStepIndex] = { ...steps[activeStepIndex], rows: newRows };
      setSchema({ ...schema, steps });
    } else {
      setSchema({ ...schema, rows: newRows });
    }
  };

  /** Map over rows in active context */
  const mapActiveRows = (fn: (r: FormRow) => FormRow) => {
    setActiveRows(getActiveRows().map(fn));
  };

  // ─── Step operations ───
  const enableSteps = () => {
    if (!schema) return;
    const step: FormStep = { id: crypto.randomUUID(), title: "Step 1", rows: schema.rows };
    setSchema({ ...schema, steps: [step], rows: [] });
    setActiveStepIndex(0);
  };

  const disableSteps = () => {
    if (!schema) return;
    const allRows = schema.steps ? schema.steps.flatMap((s) => s.rows) : schema.rows;
    setSchema({ ...schema, steps: undefined, rows: allRows });
    setActiveStepIndex(0);
  };

  const addStep = () => {
    if (!schema) return;
    const steps = [...(schema.steps || [])];
    steps.push(createStep(`Step ${steps.length + 1}`));
    setSchema({ ...schema, steps });
    setActiveStepIndex(steps.length - 1);
  };

  const removeStep = (index: number) => {
    if (!schema || !schema.steps || schema.steps.length <= 1) return;
    const steps = schema.steps.filter((_, i) => i !== index);
    setSchema({ ...schema, steps });
    setActiveStepIndex(Math.min(activeStepIndex, steps.length - 1));
  };

  const updateStepTitle = (index: number, title: string) => {
    if (!schema || !schema.steps) return;
    const steps = [...schema.steps];
    steps[index] = { ...steps[index], title };
    setSchema({ ...schema, steps });
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    if (!schema || !schema.steps) return;
    const target = index + dir;
    if (target < 0 || target >= schema.steps.length) return;
    const steps = [...schema.steps];
    [steps[index], steps[target]] = [steps[target], steps[index]];
    setSchema({ ...schema, steps });
    setActiveStepIndex(target);
  };

  // ─── Row operations ───
  const addRow = (columns: number) => {
    if (!schema) return;
    const nextRow = isExternal
      ? { id: crypto.randomUUID(), columns, fields: [] as FormField[] }
      : createRow(columns);
    setActiveRows([...getActiveRows(), nextRow]);
  };

  const removeRow = (rowId: string) => {
    setActiveRows(getActiveRows().filter((r) => r.id !== rowId));
  };

  const moveRow = (index: number, dir: -1 | 1) => {
    const rows = [...getActiveRows()];
    const target = index + dir;
    if (target < 0 || target >= rows.length) return;
    [rows[index], rows[target]] = [rows[target], rows[index]];
    setActiveRows(rows);
  };

  const reorderRow = (from: number, to: number) => {
    const rows = [...getActiveRows()];
    const [moved] = rows.splice(from, 1);
    rows.splice(to, 0, moved);
    setActiveRows(rows);
  };

  const setRowColumns = (rowId: string, columns: number) => {
    mapActiveRows((r) => {
      if (r.id !== rowId) return r;
      const fields = [...r.fields];
      while (fields.length > columns) fields.pop();
      return { ...r, columns, fields };
    });
  };

  // ─── Field operations ───
  const updateField = (rowId: string, fieldIndex: number, updates: Partial<FormField>) => {
    mapActiveRows((r) => {
      if (r.id !== rowId) return r;
      const fields = [...r.fields];
      fields[fieldIndex] = { ...fields[fieldIndex], ...updates };
      return { ...r, fields };
    });
  };

  const addFieldToRow = (rowId: string, type: FieldType = "text") => {
    mapActiveRows((r) => {
      if (r.id !== rowId || r.fields.length >= r.columns) return r;
      return { ...r, fields: [...r.fields, createField(type)] };
    });
  };

  const addContactFieldToRow = (rowId: string, mapping: ContactMapping, label: string, type: FieldType, placeholder: string, options?: string[]) => {
    const field: FormField = {
      id: crypto.randomUUID(),
      label, type,
      required: mapping.key === "first_name" || mapping.key === "email",
      placeholder, contact_mapping: mapping,
      ...(options ? { options } : {}),
    };
    mapActiveRows((r) => {
      if (r.id !== rowId || r.fields.length >= r.columns) return r;
      return { ...r, fields: [...r.fields, field] };
    });
  };

  const removeFieldFromRow = (rowId: string, fieldIndex: number) => {
    mapActiveRows((r) => {
      if (r.id !== rowId) return r;
      return { ...r, fields: r.fields.filter((_, i) => i !== fieldIndex) };
    });
  };

  const moveFieldBetweenRows = (fromRowId: string, fromIndex: number, toRowId: string) => {
    if (fromRowId === toRowId) return;
    const rows = getActiveRows();
    const fromRow = rows.find((r) => r.id === fromRowId);
    const toRow = rows.find((r) => r.id === toRowId);
    if (!fromRow || !toRow) return;
    // Don't move static-only fields
    if (isStaticField(fromRow.fields[fromIndex]?.type)) return;
    if (toRow.fields.length === 1 && isStaticField(toRow.fields[0].type)) return;
    const movedField = fromRow.fields[fromIndex];
    if (!movedField) return;
    const newRows: FormRow[] = [];
    for (const r of rows) {
      if (r.id === fromRowId) {
        const remaining = r.fields.filter((_, i) => i !== fromIndex);
        if (remaining.length === 0) continue; // drop empty row
        const newCols = Math.min(r.columns, Math.max(1, remaining.length));
        newRows.push({ ...r, fields: remaining, columns: newCols });
      } else if (r.id === toRowId) {
        const newFields = [...r.fields, movedField];
        const newCols = Math.min(3, Math.max(r.columns, newFields.length));
        newRows.push({ ...r, fields: newFields, columns: newCols });
      } else {
        newRows.push(r);
      }
    }
    setActiveRows(newRows);
  };

  const addStaticRow = (type: FieldType) => {
    const row: FormRow = { id: crypto.randomUUID(), columns: 1, fields: [createField(type)] };
    setActiveRows([...getActiveRows(), row]);
  };

  const addContactFieldRow = (mapping: ContactMapping, label: string, type: FieldType, placeholder: string, options?: string[]) => {
    const field: FormField = {
      id: crypto.randomUUID(), label, type,
      required: mapping.key === "first_name" || mapping.key === "email",
      placeholder, contact_mapping: mapping,
      ...(options ? { options } : {}),
    };
    const row: FormRow = { id: crypto.randomUUID(), columns: 1, fields: [field] };
    setActiveRows([...getActiveRows(), row]);
  };

  // ─── Settings ───
  const updateSettings = (updates: Partial<FormSettings>) => {
    if (!schema) return;
    setSchema({ ...schema, settings: { ...schema.settings, ...updates } });
  };

  // ─── Helpers ───
  const allFields = schema ? getAllFields(schema) : [];
  const inputFields = schema ? getInputFields(schema) : [];
  const isExternal = form?.form_type === "external";
  const formUrl = form ? `${window.location.origin}/forms/${form.id}` : "";
  const embedFormUrl = form ? `${window.location.origin}/forms/${form.id}?embed=1` : "";
  const embedCode = form ? `<iframe id="eventquo-form-${form.id}" src="${embedFormUrl}" style="width:100%;min-height:500px;border:none;" title="${form.name}"></iframe>\n<script>window.addEventListener('message',function(e){if(e.data&&e.data.type==='eventquo:form-height'&&e.data.formId==='${form.id}'){var iframe=document.getElementById('eventquo-form-${form.id}');if(iframe){iframe.style.height=e.data.height+'px';}}});</script>` : "";

  const copyEmbed = () => { navigator.clipboard.writeText(embedCode); setCopied(true); toast.success("Embed code copied"); setTimeout(() => setCopied(false), 2000); };
  const copyLink = () => { navigator.clipboard.writeText(formUrl); setLinkCopied(true); toast.success("Form link copied"); setTimeout(() => setLinkCopied(false), 2000); };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  if (!form || !schema) return <p className="text-muted-foreground">Form not found.</p>;

  const inputClass = "w-full px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <div className="w-full">
      <AdminPageHeader
        title={form?.name || "Form"}
        backTo="/admin/forms"
        backLabel="Forms"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${isExternal ? "bg-blue-500/10 text-blue-600" : "bg-purple-500/10 text-purple-600"}`}>
              {isExternal ? "External" : "Internal"}
            </span>
          </div>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="text-2xl font-serif font-bold text-foreground bg-transparent border-none outline-none w-full" placeholder="Form Name" />
          <input value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value || null })} className="text-sm text-muted-foreground bg-transparent border-none outline-none w-full mt-1" placeholder="Optional description..." />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">{submissionCount} submissions</span>
          <Button variant="outline" size="sm" onClick={() => { setShowSettings(!showSettings); setShowLink(false); setShowEmbed(false); }} className="gap-2">
            <Settings className="w-4 h-4" /> Settings
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowPreview(!showPreview)} className="gap-2">
            <Eye className="w-4 h-4" /> Preview
          </Button>
          {isExternal && (
            <>
              <Button variant="outline" size="sm" onClick={() => { copyLink(); setShowLink(!showLink); setShowEmbed(false); setShowSettings(false); }} className="gap-2">
                <Link2 className="w-4 h-4" /> {linkCopied ? "Copied!" : "Link"}
              </Button>
              <Button variant="outline" size="sm" onClick={() => { setShowEmbed(!showEmbed); setShowLink(false); setShowSettings(false); }} className="gap-2">
                <Code className="w-4 h-4" /> Embed
              </Button>
            </>
          )}
          <Button size="sm" onClick={save} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </Button>
        </div>
          </div>

      {/* Form Settings Panel */}
      {showSettings && (
        <div className="bg-muted/50 border border-border rounded-xl mb-6 overflow-hidden divide-y divide-border">

          {/* ─── General ─── */}
          <div className="p-5 space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">General</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Submit Button Text</label>
                <input value={form.submit_button_text} onChange={(e) => setForm({ ...form, submit_button_text: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Success Message</label>
                <input value={form.success_message} onChange={(e) => setForm({ ...form, success_message: e.target.value })} className={inputClass} />
              </div>
            </div>
            <div className="flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
                <span className="text-sm text-foreground">{form.is_active ? "Active" : "Inactive"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={schema.settings.progressBar} onCheckedChange={(v) => updateSettings({ progressBar: v })} />
                <span className="text-sm text-foreground">Progress Bar</span>
              </div>
              {schema.settings.progressBar && (
                <Select value={schema.settings.progressType} onValueChange={(v: "fields" | "pages") => updateSettings({ progressType: v })}>
                  <SelectTrigger className="w-44 h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fields">Fields Completed</SelectItem>
                    <SelectItem value="pages">Multi-Page Steps</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <div className="flex items-center gap-2">
                <Switch checked={useSteps} onCheckedChange={(v) => v ? enableSteps() : disableSteps()} />
                <span className="text-sm text-foreground">Multi-Step Form</span>
              </div>
            </div>
            {!isExternal && (
              <p className="text-[10px] text-muted-foreground pt-2">
                Use the <Users className="w-3 h-3 inline" /> <strong>All</strong> toggle on individual fields to require every client on the event to answer that field separately.
              </p>
            )}
          </div>

          {/* ─── Colors ─── */}
          <div className="p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Colors</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Brand Color</label>
                <div className="flex gap-2">
                  <input type="color" value={form.brand_color} onChange={(e) => setForm({ ...form, brand_color: e.target.value })} className="w-10 h-9 rounded border border-border cursor-pointer p-0.5" />
                  <input value={form.brand_color} onChange={(e) => setForm({ ...form, brand_color: e.target.value })} className={`${inputClass} font-mono`} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Button Color</label>
                <div className="flex gap-2">
                  <input type="color" value={form.button_color || form.brand_color} onChange={(e) => setForm({ ...form, button_color: e.target.value })} className="w-10 h-9 rounded border border-border cursor-pointer p-0.5" />
                  <input value={form.button_color || ""} onChange={(e) => setForm({ ...form, button_color: e.target.value || null })} className={`${inputClass} font-mono`} placeholder="Same as brand" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Background Color</label>
                <div className="flex gap-2">
                  <input type="color" value={form.background_color || "#f0ebe4"} onChange={(e) => setForm({ ...form, background_color: e.target.value })} className="w-10 h-9 rounded border border-border cursor-pointer p-0.5" />
                  <input value={form.background_color || ""} onChange={(e) => setForm({ ...form, background_color: e.target.value || null })} className={`${inputClass} font-mono`} placeholder="#f0ebe4" />
                </div>
              </div>
            </div>
          </div>

          {/* ─── Typography & Labels ─── */}
          <div className="p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Typography & Labels</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Font Family</label>
                <Select value={form.font_family || "default"} onValueChange={(v) => setForm({ ...form, font_family: v === "default" ? null : v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Default (System)</SelectItem>
                    <SelectItem value="Inter">Inter</SelectItem>
                    <SelectItem value="Roboto">Roboto</SelectItem>
                    <SelectItem value="Open Sans">Open Sans</SelectItem>
                    <SelectItem value="Lato">Lato</SelectItem>
                    <SelectItem value="Montserrat">Montserrat</SelectItem>
                    <SelectItem value="Playfair Display">Playfair Display</SelectItem>
                    <SelectItem value="Raleway">Raleway</SelectItem>
                    <SelectItem value="Poppins">Poppins</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Label Style</label>
                <Select value={form.label_style || "above"} onValueChange={(v) => setForm({ ...form, label_style: v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="above">Above Input</SelectItem>
                    <SelectItem value="floating">Floating (Google-style)</SelectItem>
                    <SelectItem value="placeholder">Placeholder Only</SelectItem>
                    <SelectItem value="inline">Inline (Left)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* ─── Button ─── */}
          <div className="p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Button</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Style</label>
                <Select value={form.button_style || "filled"} onValueChange={(v) => setForm({ ...form, button_style: v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="filled">Filled</SelectItem>
                    <SelectItem value="outline">Outline</SelectItem>
                    <SelectItem value="rounded">Rounded (Pill)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Icon</label>
                <Select value={form.button_icon || "none"} onValueChange={(v) => setForm({ ...form, button_icon: v === "none" ? null : v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="arrow-right">Arrow Right →</SelectItem>
                    <SelectItem value="send">Send ✈</SelectItem>
                    <SelectItem value="check">Checkmark ✓</SelectItem>
                    <SelectItem value="sparkles">Sparkles ✦</SelectItem>
                    <SelectItem value="heart">Heart ♥</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Hover Effect</label>
                <Select value={form.button_hover_animation || "none"} onValueChange={(v) => setForm({ ...form, button_hover_animation: v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="scale">Scale Up</SelectItem>
                    <SelectItem value="glow">Glow</SelectItem>
                    <SelectItem value="slide">Slide Right</SelectItem>
                    <SelectItem value="lift">Lift (Shadow)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* ─── Layout & Sizing ─── */}
          <div className="p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Layout & Sizing</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Card Radius (px)</label>
                <input type="number" min={0} max={32} value={form.border_radius ?? 12} onChange={(e) => setForm({ ...form, border_radius: parseInt(e.target.value) || 0 })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Input Radius (px)</label>
                <input type="number" min={0} max={24} value={form.input_border_radius ?? 6} onChange={(e) => setForm({ ...form, input_border_radius: parseInt(e.target.value) || 0 })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Input Size</label>
                <Select value={form.input_size || "md"} onValueChange={(v) => setForm({ ...form, input_size: v as "sm" | "md" | "lg" })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sm">Small</SelectItem>
                    <SelectItem value="md">Medium (Default)</SelectItem>
                    <SelectItem value="lg">Large</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Form Padding (px)</label>
                <input type="number" min={8} max={64} value={form.form_padding ?? 36} onChange={(e) => setForm({ ...form, form_padding: parseInt(e.target.value) || 36 })} className={inputClass} />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Form Width</label>
                <Select value={form.form_width_type} onValueChange={(v) => setForm({ ...form, form_width_type: v })}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Fixed Width (px)</SelectItem>
                    <SelectItem value="full">Full Page</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.form_width_type === "fixed" && (
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Max Width (px)</label>
                  <input type="number" min={320} max={1200} value={form.form_max_width} onChange={(e) => setForm({ ...form, form_max_width: parseInt(e.target.value) || 640 })} className={inputClass} />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Border Width (px)</label>
                <input type="number" min={0} max={10} value={form.form_border_width ?? 0} onChange={(e) => setForm({ ...form, form_border_width: parseInt(e.target.value) || 0 })} className={inputClass} />
              </div>
              {(form.form_border_width ?? 0) > 0 && (
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Border Color</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.form_border_color || "#cccccc"} onChange={(e) => setForm({ ...form, form_border_color: e.target.value })} className="w-9 h-9 rounded cursor-pointer border border-border" />
                    <input type="text" value={form.form_border_color || "#cccccc"} onChange={(e) => setForm({ ...form, form_border_color: e.target.value })} className={inputClass} />
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-6 pt-2">
              <div className="flex items-center gap-2">
                <Switch checked={form.show_top_bar} onCheckedChange={(v) => setForm({ ...form, show_top_bar: v })} />
                <span className="text-sm text-foreground">Show Top Bar</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={form.transparent_background} onCheckedChange={(v) => setForm({ ...form, transparent_background: v })} />
                <div>
                  <span className="text-sm text-foreground">Transparent Background</span>
                  <p className="text-[11px] text-muted-foreground">For seamless embedding</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Shareable Link */}
      {showLink && isExternal && (
        <div className="bg-muted/50 border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-foreground">Shareable Link</h3>
            <Button variant="outline" size="sm" onClick={copyLink} className="gap-2">{linkCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}{linkCopied ? "Copied" : "Copy"}</Button>
          </div>
          <div className="flex items-center gap-2 bg-background border border-border rounded-lg p-3">
            <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
            <code className="text-xs text-muted-foreground font-mono break-all">{formUrl}</code>
          </div>
        </div>
      )}

      {/* Embed Code */}
      {showEmbed && isExternal && (
        <div className="bg-muted/50 border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-foreground">Embed Code</h3>
            <Button variant="outline" size="sm" onClick={copyEmbed} className="gap-2">{copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}{copied ? "Copied" : "Copy"}</Button>
          </div>
          <pre className="text-xs text-muted-foreground bg-background border border-border rounded-lg p-3 overflow-x-auto font-mono">{embedCode}</pre>
        </div>
      )}

      {/* Info tip */}
      <div className="p-4 bg-muted/30 border border-border rounded-xl mb-6">
        {isExternal ? (
          <p className="text-xs text-muted-foreground flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span><strong>External Form</strong> — Submissions create new contacts as leads.</span>
          </p>
        ) : (
          <p className="text-xs text-muted-foreground flex items-center gap-2">
            <FolderOpen className="w-3.5 h-3.5 text-purple-500 shrink-0" />
            <span><strong>Internal Form</strong> — Collects information from existing contacts.</span>
          </p>
        )}
      </div>

      {/* ─── Form Builder Canvas ─── */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground">Form Builder</h2>
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2"><Plus className="w-4 h-4" /> Add Row</Button>
            </PopoverTrigger>
            <PopoverContent className="w-36 p-1" align="end">
              <button onClick={() => addRow(1)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">1 Column</button>
              <button onClick={() => addRow(2)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">2 Columns</button>
              <button onClick={() => addRow(3)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">3 Columns</button>
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2"><Type className="w-4 h-4" /> Static</Button>
            </PopoverTrigger>
            <PopoverContent className="w-36 p-1" align="end">
              <button onClick={() => addStaticRow("heading")} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm flex items-center gap-2"><Type className="w-3 h-3" /> Heading</button>
              <button onClick={() => addStaticRow("paragraph")} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm flex items-center gap-2"><AlignLeft className="w-3 h-3" /> Paragraph</button>
              <button onClick={() => addStaticRow("divider")} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm flex items-center gap-2"><Minus className="w-3 h-3" /> Divider</button>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Step Tabs (when multi-step is enabled) */}
      {useSteps && schema.steps && (
        <div className="mb-4 bg-muted/30 border border-border rounded-xl p-3">
          <div className="flex items-center gap-2 mb-3">
            <Layers className="w-4 h-4 text-accent" />
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Steps</span>
            <Button variant="outline" size="sm" onClick={addStep} className="ml-auto gap-1 h-7 text-xs">
              <Plus className="w-3 h-3" /> Add Step
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {schema.steps.map((step, i) => {
              const fieldCount = step.rows.reduce((sum, r) => sum + r.fields.filter(f => !isStaticField(f.type)).length, 0);
              return (
                <button
                  key={step.id}
                  type="button"
                  className={cn(
                    "group flex items-center gap-1.5 px-3 py-2 rounded-lg border cursor-pointer transition-all text-sm",
                    activeStepIndex === i
                      ? "border-accent bg-accent/10 text-accent font-medium"
                      : "border-border bg-card text-muted-foreground hover:bg-muted/50"
                  )}
                  onClick={() => setActiveStepIndex(i)}
                >
                  <span className="text-[10px] font-mono text-muted-foreground mr-0.5">{i + 1}</span>
                  <input
                    value={step.title}
                    onChange={(e) => updateStepTitle(i, e.target.value)}
                    onClick={(e) => { e.stopPropagation(); setActiveStepIndex(i); }}
                    className="bg-transparent border-none outline-none text-sm w-24 min-w-0"
                    placeholder={`Step ${i + 1}`}
                  />
                  <span className={cn(
                    "text-[9px] font-medium px-1.5 py-0.5 rounded-full",
                    activeStepIndex === i ? "bg-accent/20 text-accent" : "bg-muted text-muted-foreground"
                  )}>
                    {fieldCount} field{fieldCount !== 1 ? "s" : ""}
                  </span>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    {i > 0 && (
                      <span onClick={(e) => { e.stopPropagation(); moveStep(i, -1); }} className="p-0.5 hover:text-foreground">
                        <ChevronUp className="w-3 h-3" />
                      </span>
                    )}
                    {i < schema.steps!.length - 1 && (
                      <span onClick={(e) => { e.stopPropagation(); moveStep(i, 1); }} className="p-0.5 hover:text-foreground">
                        <ChevronDown className="w-3 h-3" />
                      </span>
                    )}
                    {schema.steps!.length > 1 && (
                      <span onClick={(e) => { e.stopPropagation(); removeStep(i); }} className="p-0.5 hover:text-destructive">
                        <Trash2 className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(() => {
        const activeRows = getActiveRows();
        return activeRows.length === 0 ? (
          <div className="border-2 border-dashed border-border rounded-xl p-12 text-center">
            <p className="text-muted-foreground text-sm mb-2">No fields yet{useSteps ? " in this step" : ""}.</p>
            <p className="text-muted-foreground text-xs">Click "Add Row" to start building your form.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeRows.map((row, rowIndex) => {
              const isStatic = row.fields.length === 1 && isStaticField(row.fields[0].type);
              return (
                <div
                  key={row.id}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDragRowIndex(rowIndex); (e.currentTarget as HTMLElement).style.opacity = "0.5"; }}
                  onDragEnd={(e) => { setDragRowIndex(null); (e.currentTarget as HTMLElement).style.opacity = "1"; }}
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragField && dragField.rowId !== row.id) {
                      moveFieldBetweenRows(dragField.rowId, dragField.fieldIndex, row.id);
                    } else if (dragRowIndex !== null && dragRowIndex !== rowIndex) {
                      reorderRow(dragRowIndex, rowIndex);
                    }
                    setDragRowIndex(null);
                    setDragField(null);
                  }}
                  className="group/row bg-card border border-border rounded-xl hover:border-accent/30 transition-all"
                >
                  {/* Row Header */}
                  <div className="flex items-center justify-between px-4 py-2 border-b border-border/50">
                    <div className="flex items-center gap-2">
                      <div className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground p-0.5">
                        <GripVertical className="w-4 h-4" />
                      </div>
                      {isStatic ? (
                        <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{row.fields[0].type}</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-muted-foreground">{row.columns} col{row.columns > 1 ? "s" : ""}</span>
                          <div className="flex gap-0.5 ml-1">
                            {[1, 2, 3].map((c) => (
                              <button key={c} onClick={() => setRowColumns(row.id, c)} className={`w-5 h-5 rounded text-[9px] font-mono ${row.columns === c ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}>{c}</button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <button onClick={() => removeRow(row.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10 opacity-0 group-hover/row:opacity-100">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Row Content */}
                  <div className={`p-4 ${!isStatic ? `grid gap-4 grid-cols-${row.columns}` : ""}`} style={!isStatic ? { gridTemplateColumns: `repeat(${row.columns}, 1fr)` } : undefined}>
                    {row.fields.map((field, fieldIndex) => {
                      const editor = (
                        <FieldEditor
                          key={field.id}
                          field={field}
                          allFields={allFields}
                          onUpdate={(updates) => updateField(row.id, fieldIndex, updates)}
                          onRemove={row.fields.length > 1 && !isStatic ? () => removeFieldFromRow(row.id, fieldIndex) : undefined}
                          isActive={activeFieldId === field.id}
                          onActivate={() => setActiveFieldId(activeFieldId === field.id ? null : field.id)}
                          isExternalForm={isExternal}
                        />
                      );
                      if (isStatic) return editor;
                      return (
                        <div key={field.id} className="relative group/field">
                          <div
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.effectAllowed = "move";
                              setDragField({ rowId: row.id, fieldIndex });
                              const parent = (e.currentTarget as HTMLElement).parentElement;
                              if (parent) parent.style.opacity = "0.5";
                            }}
                            onDragEnd={(e) => {
                              setDragField(null);
                              const parent = (e.currentTarget as HTMLElement).parentElement;
                              if (parent) parent.style.opacity = "1";
                            }}
                            title="Drag field to another row"
                            className="absolute -left-2 top-1/2 -translate-y-1/2 z-10 cursor-grab active:cursor-grabbing bg-card border border-border rounded p-0.5 shadow-sm text-muted-foreground hover:text-accent hover:border-accent/50 opacity-0 group-hover/field:opacity-100 transition-opacity"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>
                          <div
                            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move"; }}
                            onDrop={(e) => {
                              if (dragField && (dragField.rowId !== row.id || dragField.fieldIndex !== fieldIndex)) {
                                e.preventDefault();
                                e.stopPropagation();
                                if (dragField.rowId !== row.id) {
                                  moveFieldBetweenRows(dragField.rowId, dragField.fieldIndex, row.id);
                                }
                                setDragField(null);
                              }
                            }}
                          >
                            {editor}
                          </div>
                        </div>
                      );
                    })}
                    {!isStatic && row.fields.length < row.columns && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button className="border-2 border-dashed border-border rounded-lg flex items-center justify-center py-6 hover:border-accent/50 hover:bg-accent/5 transition-colors text-muted-foreground hover:text-accent">
                            <Plus className="w-4 h-4 mr-1" /> Add Field
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-52 p-1 max-h-72 overflow-y-auto" align="start">
                          {!isExternal && (
                            <>
                              <p className="px-3 py-1.5 text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Input Fields</p>
                              {FIELD_TYPES.filter((t) => t.group === "input").map((t) => (
                                <button key={t.value} onClick={() => addFieldToRow(row.id, t.value)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">{t.label}</button>
                              ))}
                              <div className="border-t border-border my-1" />
                            </>
                          )}
                          <p className="px-3 py-1.5 text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Contact Fields</p>
                          {STANDARD_CONTACT_FIELDS.map((cf) => (
                            <button key={cf.key} onClick={() => addContactFieldToRow(row.id, { type: "standard", key: cf.key }, cf.label, cf.type, cf.placeholder)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">{cf.label}</button>
                          ))}
                          {customFields.length > 0 && (
                            <>
                              <div className="border-t border-border my-1" />
                              <p className="px-3 py-1.5 text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Custom Fields</p>
                              {customFields.map((cf) => {
                                const fieldType: FieldType = cf.field_type === "textarea" ? "textarea" : cf.field_type === "number" || cf.field_type === "currency" ? "number" : cf.field_type === "date" || cf.field_type === "datetime" ? "date" : cf.field_type === "select" || cf.field_type === "multi_select" ? "select" : "text";
                                return (
                                  <button key={cf.id} onClick={() => addContactFieldToRow(row.id, { type: "custom", key: cf.id }, cf.field_name, fieldType, "", cf.field_options)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm">{cf.field_name}</button>
                                );
                              })}
                            </>
                          )}
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* ─── Live Preview Dialog ─── */}
      <ResponsiveDialog open={showPreview} onOpenChange={setShowPreview}>
        <ResponsiveDialogContent className="sm:max-w-full sm:h-screen sm:max-h-screen sm:rounded-none sm:m-0 flex flex-col">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Form Preview</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          <div className="flex-1 overflow-y-auto px-1 py-4">
            <div className={form?.form_width_type === "full" ? "w-full" : "max-w-xl mx-auto"}>
              <FormPreview form={form} schema={schema} />
            </div>
          </div>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      {/* ─── Submissions ─── */}
      <div className="mt-8 mb-4 flex items-center justify-between">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground">Submissions ({submissionCount})</h2>
        <div className="flex items-center gap-2">
          {selectedSubs.size > 0 && (
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5"
              disabled={bulkDeleting}
              onClick={async () => {
                if (!confirm(`Delete ${selectedSubs.size} submission(s)?`)) return;
                setBulkDeleting(true);
                const ids = Array.from(selectedSubs);
                await (supabase.from("form_submissions" as any) as any).delete().in("id", ids);
                setSelectedSubs(new Set());
                setBulkDeleting(false);
                toast.success(`Deleted ${ids.length} submission(s)`);
                fetchForm();
              }}
            >
              {bulkDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete ({selectedSubs.size})
            </Button>
          )}
          {submissions.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                const toExport = selectedSubs.size > 0
                  ? submissions.filter((s) => selectedSubs.has(s.id))
                  : submissions;
                const headers = ["Submitted", "Name", "Email", ...inputFields.map((f) => f.label)];
                const csvRows = [headers.join(",")];
                for (const sub of toExport) {
                  const client = sub.clients;
                  const subData = (sub.data || {}) as Record<string, string>;
                  const row = [
                    format(new Date(sub.created_at), "yyyy-MM-dd HH:mm"),
                    client ? `${client.first_name || ""} ${client.last_name || ""}`.trim() : "Anonymous",
                    client?.email || "",
                    ...inputFields.map((f) => `"${(subData[f.id] || "").replace(/"/g, '""')}"`),
                  ];
                  csvRows.push(row.join(","));
                }
                const blob = new Blob([csvRows.join("\n")], { type: "text/csv" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${form.name}-submissions.csv`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success(`Exported ${toExport.length} submission(s)`);
              }}
            >
              <Download className="w-3.5 h-3.5" />
              Export{selectedSubs.size > 0 ? ` (${selectedSubs.size})` : ""}
            </Button>
          )}
        </div>
      </div>

      {submissions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No submissions yet.</p>
      ) : (
        <div className="border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50 border-b border-border">
                  <th className="w-10 px-3 py-3 text-left">
                    <button
                      onClick={() => {
                        if (selectedSubs.size === submissions.length) {
                          setSelectedSubs(new Set());
                        } else {
                          setSelectedSubs(new Set(submissions.map((s) => s.id)));
                        }
                      }}
                      className="text-xs text-accent hover:text-accent/80 font-semibold"
                    >
                      {selectedSubs.size === submissions.length ? "Deselect" : "Select All"}
                    </button>
                  </th>
                  <th className="px-3 py-3 text-left text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Submitted</th>
                  <th className="px-3 py-3 text-left text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Name</th>
                  <th className="px-3 py-3 text-left text-[10px] font-semibold tracking-widest uppercase text-muted-foreground">Email</th>
                  {inputFields.slice(0, 3).map((f) => (
                    <th key={f.id} className="px-3 py-3 text-left text-[10px] font-semibold tracking-widest uppercase text-muted-foreground hidden lg:table-cell">{f.label}</th>
                  ))}
                  <th className="w-10 px-3 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub) => {
                  const client = sub.clients;
                  const subData = (sub.data || {}) as Record<string, string>;
                  const isSelected = selectedSubs.has(sub.id);
                  const isExpanded = expandedSubmission === sub.id;

                  return (
                    <>
                      <tr
                        key={sub.id}
                        className={cn(
                          "border-b border-border last:border-b-0 transition-colors cursor-pointer",
                          isSelected ? "bg-accent/5" : "hover:bg-muted/30"
                        )}
                        onClick={() => setExpandedSubmission(isExpanded ? null : sub.id)}
                      >
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => {
                              const next = new Set(selectedSubs);
                              if (isSelected) next.delete(sub.id); else next.add(sub.id);
                              setSelectedSubs(next);
                            }}
                            className={cn(
                              "w-7 h-7 rounded-full flex items-center justify-center transition-colors shrink-0",
                              isSelected
                                ? "bg-accent text-accent-foreground"
                                : "bg-muted text-muted-foreground hover:bg-muted/80"
                            )}
                          >
                            {isSelected ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <User className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {format(new Date(sub.created_at), "MMM d, yyyy h:mm a")}
                        </td>
                        <td className="px-3 py-3 font-medium text-foreground whitespace-nowrap">
                          {client ? `${client.first_name || ""} ${client.last_name || ""}`.trim() : "Anonymous"}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">
                          {client?.email || "—"}
                        </td>
                        {inputFields.slice(0, 3).map((f) => (
                          <td key={f.id} className="px-3 py-3 text-muted-foreground truncate max-w-[160px] hidden lg:table-cell">
                            {subData[f.id] || "—"}
                          </td>
                        ))}
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            disabled={deletingSub === sub.id}
                            onClick={async () => {
                              if (!confirm("Delete this submission?")) return;
                              setDeletingSub(sub.id);
                              await (supabase.from("form_submissions" as any) as any).delete().eq("id", sub.id);
                              setDeletingSub(null);
                              toast.success("Submission deleted");
                              fetchForm();
                            }}
                            className="text-muted-foreground hover:text-destructive transition-colors p-1"
                          >
                            {deletingSub === sub.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${sub.id}-detail`} className="bg-muted/20">
                          <td colSpan={5 + Math.min(inputFields.length, 3)} className="px-6 py-4 border-b border-border">
                            <div className="space-y-2 mb-4">
                              {inputFields.map((field) => (
                                <div key={field.id} className="flex flex-col sm:flex-row sm:gap-4">
                                  <span className="text-[10px] font-semibold tracking-widest uppercase text-muted-foreground sm:w-1/3 shrink-0">{field.label}</span>
                                  <span className="text-sm text-foreground whitespace-pre-wrap">{subData[field.id] || "—"}</span>
                                </div>
                              ))}
                            </div>
                            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => {
                              const printWindow = window.open("", "_blank");
                              if (!printWindow) return;
                              const rows = inputFields.map((f) => `<tr><td style="padding:8px 12px;font-weight:600;border:1px solid #ddd;background:#f9f7f4;width:35%;">${f.label}</td><td style="padding:8px 12px;border:1px solid #ddd;">${subData[f.id] || "—"}</td></tr>`).join("");
                              const clientName = client ? `${client.first_name} ${client.last_name}` : "Anonymous";
                              printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${form.name} — ${clientName}</title><style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:40px;color:#333;}h1{font-size:22px;margin-bottom:4px;}p.sub{font-size:13px;color:#666;margin-bottom:20px;}table{width:100%;border-collapse:collapse;font-size:14px;}.footer{margin-top:24px;font-size:11px;color:#999;}</style></head><body><h1>${form.name}</h1><p class="sub">${clientName} · Submitted ${format(new Date(sub.created_at), "MMMM d, yyyy")}</p><table>${rows}</table><p class="footer">Printed from EventQuo Admin</p></body></html>`);
                              printWindow.document.close();
                              setTimeout(() => printWindow.print(), 300);
                            }}>
                              <Printer className="w-3.5 h-3.5" /> Print
                            </Button>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Field Editor Component ───
interface FieldEditorProps {
  field: FormField;
  allFields: FormField[];
  onUpdate: (updates: Partial<FormField>) => void;
  onRemove?: () => void;
  isActive: boolean;
  onActivate: () => void;
  isExternalForm?: boolean;
}

const FieldEditor = ({ field, allFields, onUpdate, onRemove, isActive, onActivate, isExternalForm }: FieldEditorProps) => {
  const isStatic = isStaticField(field.type);
  const inputClass = "w-full px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent";
  const hasVisibility = field.visibility && field.visibility.conditions.length > 0;
  const isMapped = !!field.contact_mapping;

  if (field.type === "divider") {
    return (
      <div className="flex items-center gap-3 py-2">
        <hr className="flex-1 border-border" />
        <span className="text-[10px] text-muted-foreground">Divider</span>
        <hr className="flex-1 border-border" />
      </div>
    );
  }

  if (field.type === "heading") {
    return (
      <div>
        <input value={field.label} onChange={(e) => onUpdate({ label: e.target.value })} className="text-lg font-serif font-semibold text-foreground bg-transparent border-none outline-none w-full" placeholder="Section Heading" />
      </div>
    );
  }

  if (field.type === "paragraph") {
    return (
      <div>
        <textarea value={field.label} onChange={(e) => onUpdate({ label: e.target.value })} className="text-sm text-muted-foreground bg-transparent border-none outline-none w-full resize-none min-h-[40px]" placeholder="Add descriptive text…" />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <input value={field.label} onChange={(e) => onUpdate({ label: e.target.value })} className={`${inputClass} font-medium`} placeholder="Field Label" />
            {field.contact_mapping && (
              <span className="shrink-0 text-[9px] font-medium px-1.5 py-0.5 rounded bg-accent/10 text-accent border border-accent/20">
                → {field.contact_mapping.type === "standard" ? field.contact_mapping.key : "custom field"}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isMapped ? (
              <span className="h-8 px-2 flex items-center text-xs text-muted-foreground bg-muted rounded-sm border border-border capitalize">{field.type}</span>
            ) : (
              <Select value={field.type} onValueChange={(v: FieldType) => onUpdate({ type: v })}>
                <SelectTrigger className="h-8 text-xs w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FIELD_TYPES.filter((t) => t.group === "input").map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <input value={field.placeholder} onChange={(e) => onUpdate({ placeholder: e.target.value })} className="flex-1 px-2 py-1 border border-border rounded-sm text-xs bg-background text-muted-foreground" placeholder="Placeholder text" />
            <div className="flex items-center gap-1">
              <Switch checked={field.required} onCheckedChange={(v) => onUpdate({ required: v })} />
              <span className="text-[10px] text-muted-foreground">Req</span>
            </div>
            {!isExternalForm && (
              <div className="flex items-center gap-1">
                <Switch checked={(field.required_respondents || "one") === "all"} onCheckedChange={(v) => onUpdate({ required_respondents: v ? "all" : "one" })} />
                <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Users className="w-3 h-3" /> All</span>
              </div>
            )}
          </div>
          {field.type === "select" && (
            <div>
              <label className="text-[10px] text-muted-foreground">Options (one per line)</label>
              <textarea value={(field.options || []).join("\n")} onChange={(e) => onUpdate({ options: e.target.value.split("\n") })} className="w-full px-2 py-1 border border-border rounded-sm text-xs bg-background text-foreground min-h-[48px] resize-y" placeholder={"Option 1\nOption 2\nOption 3"} />
            </div>
          )}
          {field.type === "repeater" && (
            <div className="flex items-center gap-2">
              <label className="text-[10px] text-muted-foreground">Max entries</label>
              <input
                type="number"
                min={1}
                max={50}
                value={field.max_items ?? 5}
                onChange={(e) => onUpdate({ max_items: Math.max(1, Math.min(50, Number(e.target.value) || 5)) })}
                className="w-16 px-2 py-1 border border-border rounded-sm text-xs bg-background text-foreground"
              />
              <span className="text-[10px] text-muted-foreground">Respondents can add up to this many entries.</span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 shrink-0 mt-1">
          <button onClick={onActivate} className={`p-1 rounded transition-colors ${hasVisibility ? "text-accent bg-accent/10" : "text-muted-foreground/40 hover:text-muted-foreground"}`} title="Visibility rules">
            <EyeOff className="w-3.5 h-3.5" />
          </button>
          {onRemove && (
            <button onClick={onRemove} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded hover:bg-destructive/10">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Visibility Rules (expanded) */}
      {isActive && (
        <VisibilityEditor field={field} allFields={allFields} onUpdate={onUpdate} />
      )}
    </div>
  );
};

// ─── Visibility Rules Editor ───
const OPERATORS = [
  { value: "equals", label: "Equals" },
  { value: "not_equals", label: "Not Equals" },
  { value: "is_empty", label: "Is Empty" },
  { value: "is_not_empty", label: "Is Not Empty" },
  { value: "contains", label: "Contains" },
] as const;

const VisibilityEditor = ({ field, allFields, onUpdate }: { field: FormField; allFields: FormField[]; onUpdate: (u: Partial<FormField>) => void }) => {
  const rule: VisibilityRule = field.visibility || { logic: "and", action: "show", conditions: [] };
  const otherFields = allFields.filter((f) => f.id !== field.id && !isStaticField(f.type));

  const setRule = (updates: Partial<VisibilityRule>) => {
    onUpdate({ visibility: { ...rule, ...updates } });
  };

  const addCondition = () => {
    const firstField = otherFields[0];
    if (!firstField) return;
    setRule({ conditions: [...rule.conditions, { fieldId: firstField.id, operator: "equals", value: "" }] });
  };

  const updateCondition = (i: number, updates: Partial<VisibilityCondition>) => {
    const conditions = [...rule.conditions];
    conditions[i] = { ...conditions[i], ...updates };
    setRule({ conditions });
  };

  const removeCondition = (i: number) => {
    setRule({ conditions: rule.conditions.filter((_, idx) => idx !== i) });
  };

  const needsValue = (op: string) => op === "equals" || op === "not_equals" || op === "contains";

  return (
    <div className="border border-accent/20 bg-accent/5 rounded-lg p-3 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-foreground">Visibility Rules</span>
        <Select value={rule.action} onValueChange={(v: "show" | "hide") => setRule({ action: v })}>
          <SelectTrigger className="h-7 text-xs w-20"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="show">Show</SelectItem>
            <SelectItem value="hide">Hide</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">this field when</span>
        {rule.conditions.length > 1 && (
          <Select value={rule.logic} onValueChange={(v: "and" | "or") => setRule({ logic: v })}>
            <SelectTrigger className="h-7 text-xs w-16"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="and">ALL</SelectItem>
              <SelectItem value="or">ANY</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {rule.conditions.map((cond, i) => (
        <div key={i} className="flex items-center gap-2 flex-wrap">
          <Select value={cond.fieldId} onValueChange={(v) => updateCondition(i, { fieldId: v })}>
            <SelectTrigger className="h-7 text-xs w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              {otherFields.map((f) => <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={cond.operator} onValueChange={(v: any) => updateCondition(i, { operator: v })}>
            <SelectTrigger className="h-7 text-xs w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPERATORS.map((op) => <SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {needsValue(cond.operator) && (
            <input value={cond.value || ""} onChange={(e) => updateCondition(i, { value: e.target.value })} className="px-2 py-1 border border-border rounded-sm text-xs w-32 bg-background" placeholder="Value" />
          )}
          <button onClick={() => removeCondition(i)} className="text-muted-foreground hover:text-destructive p-0.5">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}

      <Button variant="outline" size="sm" onClick={addCondition} disabled={otherFields.length === 0} className="gap-1 text-xs h-7">
        <Plus className="w-3 h-3" /> Add Condition
      </Button>
    </div>
  );
};

// ─── Button Icon SVG helper ───
const BUTTON_ICONS: Record<string, string> = {
  "arrow-right": `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  send: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>`,
  check: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  sparkles: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>`,
  heart: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
};

const HOVER_CSS: Record<string, string> = {
  none: "",
  scale: "transition: transform 0.2s, opacity 0.2s; &:hover { transform: scale(1.03); }",
  glow: "transition: box-shadow 0.3s, opacity 0.2s;",
  slide: "transition: transform 0.2s, opacity 0.2s; &:hover { transform: translateX(4px); }",
  lift: "transition: transform 0.2s, box-shadow 0.3s, opacity 0.2s;",
};

const getHoverStyle = (animation: string, buttonColor: string): React.CSSProperties => {
  const base: React.CSSProperties = { transition: "transform 0.2s, box-shadow 0.3s, opacity 0.2s" };
  return base;
};

const getHoverClassName = (animation: string): string => {
  switch (animation) {
    case "scale": return "hover:scale-[1.03]";
    case "glow": return "hover:shadow-[0_0_20px_rgba(0,0,0,0.2)]";
    case "slide": return "hover:translate-x-1";
    case "lift": return "hover:-translate-y-0.5 hover:shadow-lg";
    default: return "";
  }
};

// ─── Form Preview ───
const FormPreview = ({ form, schema }: { form: FormData; schema: FormSchema }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const multiStep = isMultiStepRaw(schema);

  const brandColor = form.brand_color || "#c9a96e";
  const radius = form.border_radius ?? 12;
  const buttonStyle = form.button_style || "filled";
  const buttonColor = form.button_color || brandColor;
  const inputRadius = form.input_border_radius ?? 6;
  const padding = form.form_padding ?? 36;
  const labelStyle = form.label_style || "above";
  const fontFamily = form.font_family || undefined;
  const bgColor = form.transparent_background ? "transparent" : (form.background_color || "#f0ebe4");
  const maxWidth = form.form_width_type === "full" ? "100%" : form.form_max_width;
  const iconSvg = form.button_icon ? BUTTON_ICONS[form.button_icon] : null;
  const hoverClass = getHoverClassName(form.button_hover_animation || "none");

  const buttonBaseStyle: React.CSSProperties = {
    width: "100%", padding: 12, fontSize: 14, fontWeight: 600,
    cursor: "pointer", transition: "transform 0.2s, box-shadow 0.3s, opacity 0.2s", marginTop: 16, fontFamily,
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
  };
  const buttonStyles: Record<string, React.CSSProperties> = {
    filled: { ...buttonBaseStyle, background: buttonColor, color: "#fff", border: "none", borderRadius: radius / 1.5 },
    outline: { ...buttonBaseStyle, background: "transparent", color: buttonColor, border: `2px solid ${buttonColor}`, borderRadius: radius / 1.5 },
    rounded: { ...buttonBaseStyle, background: buttonColor, color: "#fff", border: "none", borderRadius: 999 },
  };

  return (
    <div style={{ background: bgColor, borderRadius: radius, overflow: "hidden", fontFamily, maxWidth, margin: "0 auto", border: (form.form_border_width ?? 0) > 0 ? `${form.form_border_width}px solid ${form.form_border_color || "#cccccc"}` : undefined }}>
      {form.show_top_bar && <div style={{ width: "100%", height: 12, background: brandColor, borderRadius: `${radius}px ${radius}px 0 0` }} />}
      <div style={{ background: "#fff", padding, fontFamily, borderRadius: form.show_top_bar ? undefined : radius }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#1a2238", marginBottom: 6, fontFamily }}>{form.name}</h2>
        {form.description && <p style={{ fontSize: 14, color: "#555", marginBottom: 20, lineHeight: 1.5, fontFamily }}>{form.description}</p>}
        {!form.description && <div style={{ marginBottom: 16 }} />}
        <FormRenderer
          rawFields={{ ...schema }}
          values={values}
          onChange={setValues}
          brandColor={brandColor}
          labelStyle={labelStyle as any}
          inputBorderRadius={inputRadius}
          inputSize={(form.input_size || "md") as any}
          submitButton={multiStep ? (
            <button type="button" className={`${hoverClass} transition-transform`} style={buttonStyles[buttonStyle] || buttonStyles.filled}>
              {form.submit_button_text}
              {iconSvg && <span dangerouslySetInnerHTML={{ __html: iconSvg }} />}
            </button>
          ) : undefined}
        />
        {!multiStep && (
          <button type="button" className={`${hoverClass} transition-transform`} style={buttonStyles[buttonStyle] || buttonStyles.filled}>
            {form.submit_button_text}
            {iconSvg && <span dangerouslySetInnerHTML={{ __html: iconSvg }} />}
          </button>
        )}
      </div>
    </div>
  );
};

export default AdminFormDetail;
