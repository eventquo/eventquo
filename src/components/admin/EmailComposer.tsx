import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Send, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface EmailComposerProps {
  clientId?: string;
  tripId?: string;
  defaultTo?: string;
  threadId?: string;
  replyToMessageId?: string;
  onSent?: () => void;
}

const EmailComposer = ({
  clientId,
  tripId,
  defaultTo = "",
  threadId,
  replyToMessageId,
  onSent,
}: EmailComposerProps) => {
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [showCc, setShowCc] = useState(false);

  const handleSend = async () => {
    if (!to.trim() || !subject.trim() || !body.trim()) {
      toast.error("Please fill in To, Subject, and Body");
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

      toast.success("Email sent successfully!");
      setTo(defaultTo);
      setCc("");
      setSubject("");
      setPreviewText("");
      setBody("");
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
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your message..."
            rows={6}
            className="text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end">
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
  );
};

export default EmailComposer;
