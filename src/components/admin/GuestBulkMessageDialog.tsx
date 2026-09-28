import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Recipient { name: string; email: string | null; phone: string | null; }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: "email" | "message";
  recipients: Recipient[];
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const GuestBulkMessageDialog = ({ open, onOpenChange, mode, recipients }: Props) => {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => { if (open) { setSubject(""); setBody(""); setProgress(0); setSending(false); } }, [open]);

  const targets = recipients.filter(r => (mode === "email" ? r.email?.trim() : r.phone?.trim()));
  const skipped = recipients.length - targets.length;

  const personalize = (text: string, name: string) =>
    text.replace(/\{\{\s*first_name\s*\}\}/gi, name.split(" ")[0] || "").replace(/\{\{\s*name\s*\}\}/gi, name);

  const send = async () => {
    if (!body.trim() || (mode === "email" && !subject.trim())) { toast.error("Please fill in everything"); return; }
    setSending(true);
    let ok = 0, fail = 0;
    for (let i = 0; i < targets.length; i++) {
      const r = targets[i];
      const text = personalize(body.trim(), r.name);
      try {
        const { data, error } = mode === "email"
          ? await supabase.functions.invoke("send-email", {
              body: { to: [r.email!.trim()], subject: personalize(subject.trim(), r.name), body: escapeHtml(text).split("\n").map(l => `<p>${l || "&nbsp;"}</p>`).join("") },
            })
          : await supabase.functions.invoke("send-sms", { body: { to: r.phone!.trim(), body: text } });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        ok++;
      } catch (e) {
        console.error("Guest send failed", r, e);
        fail++;
      }
      setProgress(i + 1);
    }
    setSending(false);
    if (fail === 0) toast.success(`Sent to ${ok} guest${ok === 1 ? "" : "s"}`);
    else toast.warning(`Sent ${ok}, failed ${fail}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "email" ? "Email Guests" : "Message Guests"}</DialogTitle>
          <DialogDescription>
            Sending to {targets.length} guest{targets.length === 1 ? "" : "s"}
            {skipped > 0 && ` · ${skipped} skipped (no ${mode === "email" ? "email" : "phone number"})`}. Use {"{{first_name}}"} to personalize.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {mode === "email" && (
            <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" />
          )}
          <Textarea value={body} onChange={e => setBody(e.target.value)} rows={8} placeholder={mode === "email" ? "Write your email…" : "Write your message…"} />
          {sending && <p className="text-xs text-muted-foreground">Sending {progress} of {targets.length}…</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>Cancel</Button>
          <Button onClick={send} disabled={sending || targets.length === 0} className="gap-2">
            {sending && <Loader2 className="w-4 h-4 animate-spin" />} Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GuestBulkMessageDialog;
