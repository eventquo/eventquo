import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Send, Loader2, X, Image } from "lucide-react";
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
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const newUrls: string[] = [];
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `mms/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from("comm-attachments").upload(path, file);
        if (error) throw error;
        const { data: urlData, error: signErr } = await supabase.storage
          .from("comm-attachments")
          .createSignedUrl(path, 60 * 60 * 24 * 365);
        if (signErr || !urlData?.signedUrl) throw signErr || new Error("Could not create image link");
        newUrls.push(urlData.signedUrl);
      }
      setMediaUrls(prev => [...prev, ...newUrls]);
    } catch (err: any) {
      toast.error(err.message || "Failed to upload image");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSend = async () => {
    if (!to.trim() || (!body.trim() && mediaUrls.length === 0)) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-sms", {
        body: { to: to.trim(), body: body.trim(), client_id: clientId, trip_id: tripId, media_urls: mediaUrls.length > 0 ? mediaUrls : undefined },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(mediaUrls.length > 0 ? "Picture message sent!" : "Message sent!");
      setBody("");
      setMediaUrls([]);
      onSent?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to send message");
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
        <h3 className="text-sm font-semibold text-foreground">Send Message</h3>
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
        <div className="flex items-center justify-between mt-1">
          {body.length > 160 ? (
            <p className="text-[11px] text-amber-500 flex items-center gap-1">
              ⚠ {Math.ceil(body.length / 153)} segments — each segment is billed separately
            </p>
          ) : <span />}
          <p className={`text-[11px] ${body.length > 160 ? "text-amber-500" : "text-muted-foreground"} text-right`}>{body.length}/160</p>
        </div>
      </div>

      {/* Image attachments */}
      <div>
        <input type="file" ref={fileInputRef} accept="image/*" multiple className="hidden" onChange={handleFileUpload} />
        {mediaUrls.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {mediaUrls.map((url, i) => (
              <div key={i} className="relative group">
                <img src={url} alt="attachment" className="w-16 h-16 rounded-lg object-cover border border-border" />
                <button onClick={() => setMediaUrls(prev => prev.filter((_, idx) => idx !== i))} className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploading} className="text-xs">
          {uploading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Image className="w-3 h-3 mr-1" />}
          {uploading ? "Uploading…" : "Attach Image"}
        </Button>
        {mediaUrls.length > 0 && (
          <p className="text-[11px] text-muted-foreground mt-1">Picture messages may use carrier media messaging</p>
        )}
      </div>

      <Button onClick={handleSend} disabled={!to.trim() || (!body.trim() && mediaUrls.length === 0) || sending} className="w-full">
        {sending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending…</> : <><Send className="w-4 h-4 mr-2" /> {mediaUrls.length > 0 ? "Send Picture Message" : "Send Message"}</>}
      </Button>
    </motion.div>
  );
};

export default SmsComposerPanel;
