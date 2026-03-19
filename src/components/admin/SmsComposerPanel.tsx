import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Send, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { motion } from "framer-motion";

interface SmsComposerPanelProps {
  defaultTo?: string;
  clientId?: string;
  tripId?: string;
  onClose?: () => void;
  onSent?: () => void;
}

const SmsComposerPanel = ({ defaultTo = "", clientId, tripId, onClose, onSent }: SmsComposerPanelProps) => {
  const [to, setTo] = useState(defaultTo);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!to.trim() || !body.trim()) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-sms", {
        body: { to: to.trim(), body: body.trim(), client_id: clientId, trip_id: tripId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Message sent!");
      setBody("");
      onSent?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to send SMS");
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 300 }}
      className="bg-card border border-border rounded-lg p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Send SMS</h3>
        {onClose && (
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div>
        <Label htmlFor="sms-to" className="text-xs font-medium">To</Label>
        <Input
          id="sms-to"
          placeholder="+1 (555) 123-4567"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="font-mono text-sm mt-1"
        />
      </div>

      <div>
        <Label htmlFor="sms-body" className="text-xs font-medium">Message</Label>
        <Textarea
          id="sms-body"
          placeholder="Type your message…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          className="mt-1 text-sm"
        />
        <p className="text-[11px] text-muted-foreground mt-1 text-right">{body.length}/1600</p>
      </div>

      <Button onClick={handleSend} disabled={!to.trim() || !body.trim() || sending} className="w-full">
        {sending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending…</> : <><Send className="w-4 h-4 mr-2" /> Send Message</>}
      </Button>
    </motion.div>
  );
};

export default SmsComposerPanel;
