import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Loader2, Pencil, Mail } from "lucide-react";
import { toast } from "sonner";
import EmailBuilder from "./email-builder/EmailBuilder";
import { EmailTemplateData } from "./email-builder/types";

interface Template {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  channel: string;
  builder_data: EmailTemplateData | null;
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
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchTemplates = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("message_templates" as any).select("*").eq("org_id", orgId).order("name") as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTemplates(); }, [orgId]);

  const openCreate = () => {
    setEditingId(null);
    setEditingTemplate(null);
    setShowBuilder(true);
  };

  const openEdit = (t: Template) => {
    setEditingId(t.id);
    setEditingTemplate(t);
    setShowBuilder(true);
  };

  const handleSave = async (data: { name: string; subject: string; body: string; builderData: EmailTemplateData }) => {
    setSaving(true);
    if (editingId) {
      const { error } = await (supabase.from("message_templates" as any) as any).update({
        name: data.name,
        subject: data.subject || null,
        body: data.body,
        builder_data: data.builderData,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update template"); setSaving(false); return; }
      toast.success("Template updated");
    } else {
      const { error } = await (supabase.from("message_templates" as any) as any).insert({
        name: data.name,
        subject: data.subject || null,
        body: data.body,
        builder_data: data.builderData,
        channel: "email",
        org_id: orgId,
      });
      if (error) { toast.error("Failed to create template"); setSaving(false); return; }
      toast.success("Template created");
    }
    setSaving(false);
    setShowBuilder(false);
    fetchTemplates();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    await (supabase.from("message_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  if (loading || orgLoading) return <p className="text-sm text-muted-foreground">Loading templates…</p>;

  if (showBuilder) {
    return (
      <EmailBuilder
        initialData={editingTemplate?.builder_data || null}
        templateName={editingTemplate?.name || ""}
        templateSubject={editingTemplate?.subject || ""}
        onSave={handleSave}
        onClose={() => setShowBuilder(false)}
        saving={saving}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-lg font-serif font-semibold text-foreground">Email Templates</h2>
          <p className="text-sm text-muted-foreground">Build branded email templates with the drag-and-drop builder.</p>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-2">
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
                <div className="flex items-center gap-2">
                  <h4 className="font-sans font-medium text-foreground">{t.name}</h4>
                  {t.builder_data && (
                    <span className="text-[10px] font-medium bg-primary/10 text-primary px-1.5 py-0.5 rounded">Builder</span>
                  )}
                </div>
                {t.subject && <p className="text-xs text-muted-foreground mt-0.5">Subject: {t.subject}</p>}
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
    </div>
  );
};

export default EmailTemplatesSettings;
