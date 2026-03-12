import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { Plus, Trash2, Loader2, Pencil, Mail } from "lucide-react";
import { toast } from "sonner";
import RichTextEditor from "./RichTextEditor";

interface Template {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  channel: string;
  created_at: string;
  updated_at: string;
}

export const EMAIL_TOKENS = [
  { token: "{{first_name}}", label: "First Name" },
  { token: "{{last_name}}", label: "Last Name" },
  { token: "{{email}}", label: "Email" },
  { token: "{{phone}}", label: "Phone" },
  { token: "{{company_name}}", label: "Company Name" },
  { token: "{{today_date}}", label: "Today's Date" },
];

const EmailTemplatesSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", subject: "", body: "" });
  const [saving, setSaving] = useState(false);

  const fetchTemplates = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("message_templates" as any).select("*").eq("org_id", orgId).order("name") as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTemplates(); }, [orgId]);

  const openCreate = (initialBody?: string) => {
    setForm({ name: "", subject: "", body: initialBody || "" });
    setEditingId(null);
    setShowEditor(true);
  };

  const openEdit = (t: Template) => {
    setForm({ name: t.name, subject: t.subject || "", body: t.body });
    setEditingId(t.id);
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    if (editingId) {
      const { error } = await (supabase.from("message_templates" as any) as any).update({
        name: form.name.trim(),
        subject: form.subject.trim() || null,
        body: form.body,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update template"); setSaving(false); return; }
      toast.success("Template updated");
    } else {
      const { error } = await (supabase.from("message_templates" as any) as any).insert({
        name: form.name.trim(),
        subject: form.subject.trim() || null,
        body: form.body,
        channel: "email",
        org_id: orgId,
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
    await (supabase.from("message_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  const insertToken = (token: string) => {
    setForm((prev) => ({ ...prev, body: prev.body + token }));
  };

  if (loading || orgLoading) return <p className="text-sm text-muted-foreground">Loading templates…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-lg font-serif font-semibold text-foreground">Email Templates</h2>
          <p className="text-sm text-muted-foreground">Create reusable email templates with dynamic tokens like {"{{first_name}}"}.</p>
        </div>
        <Button size="sm" onClick={() => openCreate()} className="gap-2">
          <Plus className="w-4 h-4" /> New Template
        </Button>
      </div>

      {templates.length === 0 ? (
        <div className="border border-dashed border-border rounded-sm p-8 text-center mt-4">
          <Mail className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No email templates yet. Create one to get started.</p>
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

      <Sheet open={showEditor} onOpenChange={setShowEditor}>
        <SheetContent side="right" className="w-full sm:max-w-4xl p-0 flex flex-col">
          <SheetHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <SheetTitle className="font-serif text-xl">{editingId ? "Edit Template" : "New Template"}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
            <div className="px-6 pt-4 shrink-0 space-y-3">
              <Input
                placeholder="Template name *"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="text-base"
              />
              <Input
                placeholder="Default subject line (optional)"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="text-sm"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
              <RichTextEditor
                content={form.body}
                onChange={(html) => setForm((prev) => ({ ...prev, body: html }))}
                placeholder="Start typing your email template…"
                tokens={EMAIL_TOKENS}
                onInsertToken={insertToken}
              />
            </div>

            <div className="flex items-center gap-3 px-6 py-4 border-t border-border shrink-0 bg-muted/30">
              <Button type="submit" disabled={saving} className="flex-1">
                {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                {editingId ? "Save Changes" : "Create Template"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowEditor(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default EmailTemplatesSettings;
