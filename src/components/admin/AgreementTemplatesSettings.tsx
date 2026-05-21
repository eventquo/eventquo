import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Loader2, Pencil, FileText, ArrowLeft, Save } from "lucide-react";
import { toast } from "sonner";
import RichTextEditor from "./RichTextEditor";
import PartnerBadge from "@/components/partner/PartnerBadge";
import PartnerInfoCard from "@/components/partner/PartnerInfoCard";
import { usePartnerInfoForTemplates } from "@/hooks/usePartnerTemplates";
import PartnerPublishMenu from "@/components/partner/PartnerPublishMenu";

interface Template {
  id: string;
  name: string;
  body: string;
  created_at: string;
  updated_at: string;
  partner_id?: string | null;
  org_id?: string | null;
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
  { token: "{{payment_terms}}", label: "Payment Terms" },
  { token: "{{deposit_percent}}", label: "Deposit %" },
  { token: "{{deposit_amount}}", label: "Deposit Amount" },
  { token: "{{balance_amount}}", label: "Balance Amount" },
  { token: "{{balance_due_days}}", label: "Balance Due Days" },
  { token: "{{invoice_total}}", label: "Invoice Total" },
  { token: "{{invoice_table}}", label: "Invoice Table" },
];

const AgreementTemplatesSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchTemplates = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("agreement_templates" as any).select("*").or(`org_id.eq.${orgId},partner_id.not.is.null`).order("created_at", { ascending: false }) as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTemplates(); }, [orgId]);

  const openCreate = () => {
    setName("");
    setBody("");
    setEditingId(null);
    setShowEditor(true);
  };

  const openEdit = (t: Template) => {
    setName(t.name);
    setBody(t.body);
    setEditingId(t.id);
    setShowEditor(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    if (editingId) {
      const { error } = await (supabase.from("agreement_templates" as any) as any).update({
        name: name.trim(),
        body,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update template"); setSaving(false); return; }
      toast.success("Template updated");
    } else {
      const { error } = await (supabase.from("agreement_templates" as any) as any).insert({
        name: name.trim(),
        body,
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
    await (supabase.from("agreement_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  if (loading || orgLoading) return <p className="text-sm text-muted-foreground">Loading templates…</p>;

  if (showEditor) {
    return (
      <div className="fixed inset-0 z-50 bg-background flex flex-col">
        {/* Top bar */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-background shrink-0 flex-wrap">
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowEditor(false)} className="gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          <div className="h-5 w-px bg-border" />
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Template name *"
            className="max-w-[260px] h-8 text-sm font-medium"
          />
          <div className="flex-1" />
          <Button type="button" size="sm" onClick={handleSave} disabled={saving || !name.trim()} className="gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {editingId ? "Save Changes" : "Create Template"}
          </Button>
        </div>

        {/* Editor */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <RichTextEditor
            content={body}
            onChange={setBody}
            placeholder="Start typing your agreement contract here…"
            tokens={AVAILABLE_TOKENS}
            showManualInput
          />
        </div>
      </div>
    );
  }

  const partnerInfos = usePartnerInfoForTemplates(templates.map((t) => t.partner_id));
  const partnerById = new Map(partnerInfos.map((p) => [p.id, p]));
  const sortedTemplates = [...templates].sort((a, b) => (a.partner_id ? -1 : 1) - (b.partner_id ? -1 : 1));
  const isPartnerTemplate = (t: Template) => !!t.partner_id;

  return (
    <div className={partnerInfos.length ? "grid gap-6 lg:grid-cols-[1fr_320px]" : ""}>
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
          {sortedTemplates.map((t) => {
            const partner = t.partner_id ? partnerById.get(t.partner_id) : null;
            return (
            <div
              key={t.id}
              className="border rounded-sm p-4 flex items-start justify-between gap-3"
              style={partner
                ? { borderColor: `${partner.badge_color}55`, background: `linear-gradient(135deg, ${partner.badge_color}10, transparent)` }
                : undefined}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-sans font-medium text-foreground">{t.name}</h4>
                  {partner && <PartnerBadge label={partner.badge_label} color={partner.badge_color} />}
                </div>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2"
                   dangerouslySetInnerHTML={{ __html: t.body || "No content" }}
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Updated {new Date(t.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <PartnerPublishMenu
                  table="agreement_templates"
                  rowId={t.id}
                  partnerId={t.partner_id}
                  visibleToAll={(t as any).visible_to_all}
                  onChanged={fetchTemplates}
                />
                <button onClick={() => openEdit(t)} className="p-1.5 text-muted-foreground hover:text-foreground transition-colors" title={isPartnerTemplate(t) ? "View" : "Edit"}>
                  <Pencil className="w-4 h-4" />
                </button>
                {!isPartnerTemplate(t) && (
                  <button onClick={() => handleDelete(t.id)} className="p-1.5 text-muted-foreground hover:text-destructive transition-colors" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
      {partnerInfos.length > 0 && (
        <div className="hidden lg:block">
          <PartnerInfoCard partners={partnerInfos} />
        </div>
      )}
    </div>
  );
};

export default AgreementTemplatesSettings;
