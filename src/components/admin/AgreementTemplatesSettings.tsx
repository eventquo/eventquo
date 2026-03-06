import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Plus, Trash2, Loader2, Pencil, FileText } from "lucide-react";
import { toast } from "sonner";
import RichTextEditor from "./RichTextEditor";

interface Template {
  id: string;
  name: string;
  body: string;
  created_at: string;
  updated_at: string;
}

const AVAILABLE_TOKENS = [
  { token: "{{client_first_name}}", label: "Client First Name" },
  { token: "{{client_last_name}}", label: "Client Last Name" },
  { token: "{{client_email}}", label: "Client Email" },
  { token: "{{client_phone}}", label: "Client Phone" },
  { token: "{{event_name}}", label: "Event Name" },
  { token: "{{event_destination}}", label: "Event Destination" },
  { token: "{{event_start_date}}", label: "Event Start Date" },
  { token: "{{event_end_date}}", label: "Event End Date" },
  { token: "{{company_name}}", label: "Company Name" },
  { token: "{{today_date}}", label: "Today's Date" },
];

const AgreementTemplatesSettings = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", body: "" });
  const [saving, setSaving] = useState(false);

  const fetchTemplates = async () => {
    const { data } = await (supabase.from("agreement_templates" as any).select("*").order("created_at", { ascending: false }) as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchTemplates(); }, []);

  const openCreate = () => {
    setForm({ name: "", body: "" });
    setEditingId(null);
    setShowEditor(true);
  };

  const openEdit = (t: Template) => {
    setForm({ name: t.name, body: t.body });
    setEditingId(t.id);
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    if (editingId) {
      const { error } = await (supabase.from("agreement_templates" as any) as any).update({
        name: form.name.trim(),
        body: form.body,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update template"); setSaving(false); return; }
      toast.success("Template updated");
    } else {
      const { error } = await (supabase.from("agreement_templates" as any) as any).insert({
        name: form.name.trim(),
        body: form.body,
      });
      if (error) { toast.error("Failed to create template"); setSaving(false); return; }
      toast.success("Template created");
    }
    setSaving(false);
    setShowEditor(false);
    fetchTemplates();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    await (supabase.from("agreement_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  const insertToken = (token: string) => {
    // Insert token as inline text at current cursor position by appending to body
    setForm((prev) => ({ ...prev, body: prev.body + token }));
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading templates…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-lg font-serif font-semibold text-foreground">Agreement Templates</h2>
          <p className="text-sm text-muted-foreground">Create reusable contract templates with tokens for client and event details.</p>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-2">
          <Plus className="w-4 h-4" /> New Template
        </Button>
      </div>

      {templates.length === 0 ? (
        <div className="border border-dashed border-border rounded-sm p-8 text-center mt-4">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No templates yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="space-y-3 mt-4">
          {templates.map((t) => (
            <div key={t.id} className="bg-muted/30 border border-border rounded-sm p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h4 className="font-sans font-medium text-foreground">{t.name}</h4>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2"
                   dangerouslySetInnerHTML={{ __html: t.body || "No content" }}
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Updated {new Date(t.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => openEdit(t)} className="p-1.5 text-muted-foreground hover:text-foreground transition-colors" title="Edit">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => handleDelete(t.id)} className="p-1.5 text-muted-foreground hover:text-destructive transition-colors" title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Editor Dialog — full screen feel */}
      <Dialog open={showEditor} onOpenChange={setShowEditor}>
        <DialogContent className="sm:max-w-5xl max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingId ? "Edit Template" : "New Template"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 mt-2">
            <Input
              placeholder="Template name *"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="text-base"
            />

            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1.5 block">Insert Tokens</label>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {AVAILABLE_TOKENS.map((t) => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => insertToken(t.token)}
                    className="text-[11px] font-mono px-2 py-1 rounded-sm bg-muted border border-border text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
                    title={`Insert ${t.label}`}
                  >
                    {t.token}
                  </button>
                ))}
              </div>
            </div>

            <RichTextEditor
              content={form.body}
              onChange={(html) => setForm((prev) => ({ ...prev, body: html }))}
              placeholder="Start typing your agreement contract here…"
            />

            <div className="flex items-center gap-3 pt-2">
              <Button type="submit" disabled={saving} className="flex-1">
                {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                {editingId ? "Save Changes" : "Create Template"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowEditor(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AgreementTemplatesSettings;
