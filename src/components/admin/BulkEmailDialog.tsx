import { useState, useEffect } from "react";
import { Mail, Send, Loader2, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
} from "@/components/ui/responsive-dialog";

interface MsgTemplate {
  id: string;
  name: string;
  body: string;
}

interface BulkEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Selected contact emails */
  selectedEmails: string[];
  /** Selected contact IDs (for logging notes) */
  selectedIds: string[];
  /** Current user ID for note attribution */
  userId: string;
  /** Callback after notes are logged */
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

  useEffect(() => {
    if (open) {
      setSubject("");
      setBody("");
      setShowTemplates(false);
      // Fetch templates
      (async () => {
        const { data } = await (supabase.from("message_templates" as any).select("id, name, body").order("name") as any);
        setTemplates((data as MsgTemplate[]) || []);
      })();
    }
  }, [open]);

  const emails = selectedEmails.filter(Boolean);

  /** Strip HTML to plain text for mailto */
  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const handleSend = async () => {
    if (!body.trim()) return;
    setSending(true);

    // mailto only supports plain text
    const plainBody = htmlToPlain(body);
    const mailto = `mailto:?bcc=${emails.map(e => encodeURIComponent(e)).join(",")}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody)}`;
    window.open(mailto, "_blank");

    // Log rich HTML as note on every selected contact
    const noteContent = `${subject ? `Subject: ${subject}\n\n` : ""}${htmlToPlain(body)}`;
    const inserts = selectedIds.map(clientId => ({
      client_id: clientId,
      user_id: userId,
      content: noteContent.trim(),
      comm_type: "email" as const,
      subject: subject.trim() || null,
    }));

    // Insert in batches of 50
    for (let i = 0; i < inserts.length; i += 50) {
      const batch = inserts.slice(i, i + 50);
      await supabase.from("client_comments").insert(batch as any);
    }

    setSending(false);
    onOpenChange(false);
    toast.success(`Email opened & logged as note on ${selectedIds.length} contacts`);
    onComplete?.();
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setBody(tpl.body);
    setShowTemplates(false);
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

          {/* Template selector */}
          {templates.length > 0 && (
            <div className="shrink-0">
              <button
                onClick={() => setShowTemplates(!showTemplates)}
                className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors"
              >
                <FileText className="w-3 h-3" />
                {showTemplates ? "Hide templates" : "Use a template"}
              </button>
              {showTemplates && (
                <div className="mt-2 max-h-32 overflow-y-auto space-y-0.5 border border-border rounded-lg p-1.5">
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
              )}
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
              <div className="text-xs text-muted-foreground leading-relaxed">
                <span className="font-medium text-foreground">Heads up:</span> This will open your default email client with the message pre-filled. A copy will also be saved as a note on each selected contact's timeline.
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
