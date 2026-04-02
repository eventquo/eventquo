import { useState, useEffect } from "react";
import { MessageSquare, Send, Loader2, FileText, Users, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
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
  subject: string | null;
  body: string;
}

interface BulkSmsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  selectedPhones: string[];
  userId: string;
  onComplete?: () => void;
}

const BulkSmsDialog = ({
  open,
  onOpenChange,
  selectedIds,
  selectedPhones,
  userId,
  onComplete,
}: BulkSmsDialogProps) => {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [sendTotal, setSendTotal] = useState(0);
  const [templates, setTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);

  useEffect(() => {
    if (open) {
      setBody("");
      setSendProgress(0);
      setSendTotal(0);
      setSending(false);
      setShowTemplates(false);
      fetchTemplates();
    }
  }, [open]);

  const fetchTemplates = async () => {
    const { data } = await (supabase.from("message_templates") as any)
      .select("id, name, subject, body")
      .eq("channel", "sms")
      .order("name");
    if (data) setTemplates(data);
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setBody(tpl.body);
    setShowTemplates(false);
  };

  const handleSend = async () => {
    if (!body.trim() || selectedPhones.length === 0) return;
    setSending(true);

    const total = selectedPhones.length;
    setSendTotal(total);
    setSendProgress(0);

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < total; i++) {
      const phone = selectedPhones[i];
      const clientId = selectedIds[i] || undefined;

      try {
        const { data, error } = await supabase.functions.invoke("send-sms", {
          body: { to: phone, body: body.trim(), client_id: clientId },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        successCount++;
      } catch (e: any) {
        console.error(`SMS failed to ${phone}:`, e.message);
        failCount++;
      }

      setSendProgress(i + 1);
    }

    setSending(false);

    if (failCount === 0) {
      toast.success(`SMS sent to ${successCount} contacts`);
    } else {
      toast.warning(`Sent ${successCount}, failed ${failCount} of ${total}`);
    }

    // Log bulk SMS as notes on each contact
    for (let i = 0; i < selectedIds.length; i++) {
      if (selectedIds[i]) {
        await supabase.from("client_comments").insert({
          client_id: selectedIds[i],
          user_id: userId,
          content: body.trim(),
          comm_type: "text" as any,
        } as any);
      }
    }

    onComplete?.();
    onOpenChange(false);
  };

  const withPhoneCount = selectedPhones.length;
  const withoutPhoneCount = selectedIds.length - withPhoneCount;

  return (
    <ResponsiveDialog open={open} onOpenChange={(v) => !sending && onOpenChange(v)}>
      <ResponsiveDialogContent className="sm:max-w-xl">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle className="flex items-center gap-2 font-serif text-xl">
            <MessageSquare className="w-5 h-5" /> Bulk SMS
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription className="sr-only">Send SMS to selected contacts</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <div className="space-y-4 py-4">
          {/* Recipient info */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border">
            <Users className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{withPhoneCount}</span> recipient{withPhoneCount !== 1 ? "s" : ""} with phone numbers
            </span>
          </div>

          {withoutPhoneCount > 0 && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="text-xs">{withoutPhoneCount} selected contact{withoutPhoneCount !== 1 ? "s" : ""} will be skipped (no phone number).</span>
            </div>
          )}

          {/* Template picker */}
          {templates.length > 0 && (
            <Popover open={showTemplates} onOpenChange={setShowTemplates}>
              <PopoverTrigger asChild>
                <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                  <FileText className="w-3 h-3" /> Use template
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-0" align="start" side="bottom" avoidCollisions={false} onWheel={(e) => e.stopPropagation()}>
                <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5 overscroll-contain">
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
            </Popover>
          )}

          {/* Message body */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Message</label>
            <Textarea
              placeholder="Write your text message…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
            />
            <p className="text-[11px] text-muted-foreground text-right">{body.length}/1600</p>
          </div>

          {/* Progress */}
          {sending && sendTotal > 0 && (
            <div className="space-y-2">
              <Progress value={(sendProgress / sendTotal) * 100} className="h-2" />
              <p className="text-xs text-muted-foreground text-center">
                Sending… {sendProgress}/{sendTotal}
              </p>
            </div>
          )}

          {/* Footer info */}
          <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
            <MessageSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <span className="font-medium text-foreground">Direct SMS:</span> Each message will be sent individually via your connected Twilio number. Messages will be logged on each contact's timeline.
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-end">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
            <Button
              size="sm"
              onClick={handleSend}
              disabled={sending || !body.trim() || withPhoneCount === 0}
              className="gap-1.5"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send {withPhoneCount} SMS
            </Button>
          </div>
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default BulkSmsDialog;
