import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Send, Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import RichTextEditor from "@/components/admin/RichTextEditor";
import EmailTagApply, { applyTagToContacts } from "@/components/admin/EmailTagApply";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import AiEmailWriterDialog from "@/components/admin/AiEmailWriterDialog";
import EmailTemplatePicker from "@/components/admin/EmailTemplatePicker";
import { renderToHtml } from "@/components/admin/email-builder/renderToHtml";

interface EmailComposerProps {
  clientId?: string;
  tripId?: string;
  defaultTo?: string;
  defaultSubject?: string;
  defaultBody?: string;
  threadId?: string;
  replyToMessageId?: string;
  onSent?: () => void;
}

const EmailComposer = ({
  clientId,
  tripId,
  defaultTo = "",
  defaultSubject = "",
  defaultBody = "",
  threadId,
  replyToMessageId,
  onSent,
}: EmailComposerProps) => {
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [previewText, setPreviewText] = useState("");
  const [body, setBody] = useState(defaultBody);
  const [sending, setSending] = useState(false);
  const [showCc, setShowCc] = useState(false);
  const [applyTagId, setApplyTagId] = useState<string | null>(null);
  const [showAiWriter, setShowAiWriter] = useState(false);

  const handleSend = async () => {
    const missing = [!to.trim() && "To", !subject.trim() && "Subject", !body.replace(/<[^>]*>/g, "").trim() && "Body"].filter(Boolean);
    if (missing.length) {
      toast.error(`Please fill in: ${missing.join(", ")}`);
      return;
    }

    try {
      setSending(true);
      const { data, error } = await supabase.functions.invoke("send-email", {
        body: {
          to: to.split(",").map((e) => e.trim()).filter(Boolean),
          cc: cc ? cc.split(",").map((e) => e.trim()).filter(Boolean) : undefined,
          subject,
          preview_text: previewText || undefined,
          body,
          client_id: clientId || undefined,
          trip_id: tripId || undefined,
          thread_id: threadId || undefined,
          reply_to_message_id: replyToMessageId || undefined,
        },
      });

      if (error) throw error;
      if (data?.error) {
        if (data.error.includes("unsubscribed")) {
          toast.error("This contact has unsubscribed from emails");
        } else {
          throw new Error(data.error);
        }
        return;
      }

      // Apply tag to contact after successful send
      if (applyTagId && clientId) {
        await applyTagToContacts(applyTagId, [clientId]);
      }

      toast.success(`Email sent successfully!${applyTagId ? " + tag applied" : ""}`);
      setTo(defaultTo);
      setCc("");
      setSubject("");
      setPreviewText("");
      setBody("");
      setApplyTagId(null);
      onSent?.();
    } catch (err) {
      console.error("Send email error:", err);
      toast.error("Failed to send email. Make sure you have a connected inbox.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Compose Email</h3>
        {!showCc && (
          <button
            onClick={() => setShowCc(true)}
            className="text-xs text-primary hover:underline"
          >
            + Cc
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div>
          <Label className="text-xs text-muted-foreground">To</Label>
          <Input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="recipient@email.com"
            className="h-8 text-sm"
          />
        </div>

        {showCc && (
          <div>
            <Label className="text-xs text-muted-foreground">Cc</Label>
            <Input
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="cc@email.com"
              className="h-8 text-sm"
            />
          </div>
        )}

        <div>
          <Label className="text-xs text-muted-foreground">Subject</Label>
          <Input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Email subject"
            className="h-8 text-sm"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Preview Text</Label>
          <Input
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            placeholder="Text shown in inbox before opening…"
            className="h-8 text-sm"
          />
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">Body</Label>
          <RichTextEditor
            content={body}
            onChange={setBody}
            placeholder="Write your message..."
            compact
            tokens={clientId ? EMAIL_TOKENS : undefined}
          />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <EmailTagApply selectedTagId={applyTagId} onTagChange={setApplyTagId} />
        <div className="flex items-center gap-2">
          <EmailTemplatePicker
            onSelect={(template) => {
              if (template.subject) setSubject(template.subject);
              if (template.builder_data) {
                setBody(renderToHtml(template.builder_data));
              } else {
                setBody(template.body);
              }
              toast.success(`Template "${template.name}" applied`);
            }}
          />
          {clientId && (
            <button
              onClick={() => setShowAiWriter(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-gradient-to-r from-purple-600/10 to-blue-600/10 text-purple-600 hover:from-purple-600/20 hover:to-blue-600/20 border border-purple-300/40 transition-all"
              title="AI Email Writer (1 Quo)"
            >
              <Wand2 className="h-3.5 w-3.5" />
              AI Write
            </button>
          )}
          <Button onClick={handleSend} disabled={sending} size="sm" className="gap-2">
            {sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Send
          </Button>
        </div>
      </div>

      {clientId && (
        <AiEmailWriterDialog
          open={showAiWriter}
          onOpenChange={setShowAiWriter}
          clientId={clientId}
          onGenerated={(aiSubject, aiBody) => {
            setSubject(aiSubject);
            setBody(aiBody);
          }}
        />
      )}
    </div>
  );
};

export default EmailComposer;
