import { useState, useEffect } from "react";
import { Mail, Send, Loader2, FileText, Save, Braces } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { supabase } from "@/integrations/supabase/client";
import EmailTagApply, { applyTagToContacts } from "@/components/admin/EmailTagApply";
import { toast } from "sonner";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
} from "@/components/ui/responsive-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface MsgTemplate {
  id: string;
  name: string;
  body: string;
}

interface BulkEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedEmails: string[];
  selectedIds: string[];
  userId: string;
  onComplete?: () => void;
}

const BulkEmailDialog = ({
  open,
  onOpenChange,
  selectedEmails,
  selectedIds,
  userId,
  onComplete,
}: BulkEmailDialogProps) => {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [templates, setTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [applyTagId, setApplyTagId] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  useEffect(() => {
    if (open) {
      setSubject("");
      setBody("");
      setShowTemplates(false);
      setShowSaveTemplate(false);
      setSaveTemplateName("");
      setApplyTagId(null);
      (async () => {
        const { data } = await (supabase.from("message_templates" as any).select("id, name, body").order("name") as any);
        setTemplates((data as MsgTemplate[]) || []);
      })();
    }
  }, [open]);

  const emails = selectedEmails.filter(Boolean);

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const insertToken = (token: string) => {
    setBody((prev) => prev + token);
  };

  const handleSend = async () => {
    if (!body.trim()) return;
    setSending(true);

    const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
    await copyAndOpenMailto({ bcc: emails, subject, htmlBody: body });
    toast.success("Formatted email copied — paste into your email body");

    const noteContent = `${subject ? `Subject: ${subject}\n\n` : ""}${htmlToPlain(body)}`;
    const inserts = selectedIds.map(clientId => ({
      client_id: clientId,
      user_id: userId,
      content: noteContent.trim(),
      comm_type: "email" as const,
      subject: subject.trim() || null,
    }));

    for (let i = 0; i < inserts.length; i += 50) {
      const batch = inserts.slice(i, i + 50);
      await supabase.from("client_comments").insert(batch as any);
    }

    // Apply tag if selected
    if (applyTagId && selectedIds.length > 0) {
      await applyTagToContacts(applyTagId, selectedIds);
    }

    setSending(false);
    onOpenChange(false);
    toast.success(`Email opened & logged as note on ${selectedIds.length} contacts${applyTagId ? " + tag applied" : ""}`);
    onComplete?.();
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setBody(tpl.body);
    setShowTemplates(false);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !body.trim()) return;
    setSavingTemplate(true);
    const { error } = await (supabase.from("message_templates" as any) as any).insert({
      name: saveTemplateName.trim(),
      body: body,
      channel: "email",
    });
    setSavingTemplate(false);
    if (error) {
      toast.error("Failed to save template");
      return;
    }
    toast.success("Saved as template");
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    // Refresh templates list
    const { data } = await (supabase.from("message_templates" as any).select("id, name, body").order("name") as any);
    setTemplates((data as MsgTemplate[]) || []);
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <Mail className="w-4 h-4 text-primary" />
          <ResponsiveDialogTitle>Mass Email</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogDescription className="sr-only">
          Compose a mass email to selected contacts
        </ResponsiveDialogDescription>

        <div className="flex flex-col flex-1 min-h-0 py-4 gap-4">
          {/* Recipient count */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border shrink-0">
            <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{emails.length}</span> recipients in BCC
            </span>
          </div>

          {/* Subject */}
          <div className="space-y-1.5 shrink-0">
            <label className="text-xs font-medium text-muted-foreground">Subject</label>
            <Input
              placeholder="Email subject…"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          {/* Template & Token toolbar */}
          <div className="shrink-0 flex items-center gap-3 flex-wrap">
            {/* Templates */}
            <Popover open={showTemplates} onOpenChange={setShowTemplates}>
              <PopoverTrigger asChild>
                <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                  <FileText className="w-3 h-3" />
                  {templates.length > 0 ? "Use template" : "No templates"}
                </button>
              </PopoverTrigger>
              {templates.length > 0 && (
                <PopoverContent className="w-56 p-1.5" align="start" side="bottom">
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {templates.map(tpl => (
                      <button
                        key={tpl.id}
                        onClick={() => applyTemplate(tpl)}
                        className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors truncate text-foreground"
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              )}
            </Popover>

            {/* Token inserter */}
            <Popover>
              <PopoverTrigger asChild>
                <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                  <Braces className="w-3 h-3" />
                  Insert token
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-52 p-1.5" align="start" side="bottom">
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {EMAIL_TOKENS.map(t => (
                    <button
                      key={t.token}
                      onClick={() => insertToken(t.token)}
                      className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors text-foreground flex items-center justify-between gap-2"
                    >
                      <span>{t.label}</span>
                      <span className="text-muted-foreground font-mono text-[10px]">{t.token}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <span className="text-border">|</span>

            {/* Save as template */}
            <button
              onClick={() => setShowSaveTemplate(!showSaveTemplate)}
              disabled={!body.trim()}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Save className="w-3 h-3" />
              Save as template
            </button>

            <span className="text-border">|</span>

            <EmailTagApply selectedTagId={applyTagId} onTagChange={setApplyTagId} />
          </div>

          {/* Save template inline form */}
          {showSaveTemplate && (
            <div className="shrink-0 flex items-center gap-2">
              <Input
                placeholder="Template name…"
                value={saveTemplateName}
                onChange={(e) => setSaveTemplateName(e.target.value)}
                className="h-8 text-xs flex-1"
                autoFocus
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                disabled={!saveTemplateName.trim() || savingTemplate}
                onClick={handleSaveAsTemplate}
              >
                {savingTemplate ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                Save
              </Button>
            </div>
          )}

          {/* Body — fills remaining space */}
          <div className="flex flex-col flex-1 min-h-0 space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground shrink-0">Message</label>
            <div className="flex-1 min-h-0 [&_.border]:h-full [&_.border]:flex [&_.border]:flex-col [&_.ProseMirror]:flex-1">
              <RichTextEditor
                content={body}
                onChange={setBody}
                placeholder="Compose your email…"
                compact
              />
            </div>
          </div>

          {/* Footer — always visible */}
          <div className="shrink-0 space-y-3 pt-2 border-t border-border">
            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
              <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="text-xs text-muted-foreground leading-relaxed space-y-1.5">
                <p>
                  <span className="font-medium text-foreground">Batch mode:</span> All {emails.length} recipients will be in BCC. Faster, but tokens like {`{{first_name}}`} won't personalize—they'll appear as-is.
                </p>
                <p>
                  <span className="font-medium text-foreground">Want tokens to work?</span> Send emails individually using the single-contact email action instead. Each email will be personalized.
                </p>
              </div>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSend}
                disabled={sending || !body.trim() || emails.length === 0}
                className="gap-1.5"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Open in Email & Log Notes
              </Button>
            </div>
          </div>
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default BulkEmailDialog;
