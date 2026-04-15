import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { FileText, Search, Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { renderToHtml } from "@/components/admin/email-builder/renderToHtml";
import type { EmailTemplateData } from "@/components/admin/email-builder/types";
import { useNavigate } from "react-router-dom";

interface EmailTemplate {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  builder_data: EmailTemplateData | null;
  channel: string;
}

interface EmailTemplatePickerProps {
  onSelect: (template: EmailTemplate) => void;
}

const TemplateThumbnail = ({ template }: { template: EmailTemplate }) => {
  const html = useMemo(() => {
    if (!template.builder_data) return "";
    return renderToHtml(template.builder_data);
  }, [template.builder_data]);

  if (html) {
    const scale = 180 / 600;
    return (
      <div className="w-full h-[120px] rounded-md overflow-hidden border border-border bg-muted/20 relative">
        <iframe
          srcDoc={html}
          title={template.name}
          className="origin-top-left pointer-events-none"
          style={{ width: 600, height: 400, transform: `scale(${scale})`, transformOrigin: "top left" }}
          sandbox="allow-same-origin"
          tabIndex={-1}
        />
        <div className="absolute inset-0 bg-transparent" />
      </div>
    );
  }

  return (
    <div className="w-full h-[120px] rounded-md border border-border bg-muted/10 flex items-center justify-center">
      <FileText className="w-8 h-8 text-muted-foreground/30" />
    </div>
  );
};

const EmailTemplatePicker = ({ onSelect }: EmailTemplatePickerProps) => {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open || !orgId) return;
    const fetch = async () => {
      setLoading(true);
      const { data } = await supabase
        .from("message_templates")
        .select("id, name, subject, body, builder_data, channel")
        .eq("org_id", orgId)
        .eq("channel", "email")
        .order("updated_at", { ascending: false });
      setTemplates((data as unknown as EmailTemplate[]) || []);
      setLoading(false);
    };
    fetch();
  }, [open, orgId]);

  const filtered = useMemo(() => {
    if (!search.trim()) return templates;
    const q = search.toLowerCase();
    return templates.filter(
      (t) => t.name.toLowerCase().includes(q) || (t.subject || "").toLowerCase().includes(q)
    );
  }, [templates, search]);

  const handleSelect = (template: EmailTemplate) => {
    onSelect(template);
    setOpen(false);
    setSearch("");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-accent/10 text-accent-foreground hover:bg-accent/20 border border-border transition-all"
        title="Use a template"
      >
        <FileText className="h-3.5 w-3.5" />
        Templates
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Select Email Template</DialogTitle>
          </DialogHeader>

          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates..."
                className="h-8 text-sm pl-8"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => navigate("/admin/settings?tab=email_templates")}
            >
              <ExternalLink className="h-3 w-3" />
              Create New
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto min-h-0">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading templates…
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm">
                  {templates.length === 0
                    ? "No email templates yet. Create one in Settings → Message Templates."
                    : "No templates match your search."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filtered.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelect(t)}
                    className="text-left rounded-lg border border-border bg-card hover:border-primary/50 hover:shadow-sm transition-all p-2 group"
                  >
                    <TemplateThumbnail template={t} />
                    <p className="text-xs font-medium text-foreground mt-2 truncate group-hover:text-primary transition-colors">
                      {t.name}
                    </p>
                    {t.subject && (
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {t.subject}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EmailTemplatePicker;
