import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  MessageSquare, Mail, LifeBuoy, MessageCircle, Smartphone, Phone,
  Loader2, Search, Send, Trash2, ArrowLeft, Plus, X, Image, Paperclip,
  Voicemail, Play, Pause, PhoneIncoming, Lock, PhoneForwarded, BarChart3, ExternalLink,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import { useUnreadCounts } from "@/hooks/useUnreadCounts";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";
import EmailInbox from "@/components/admin/EmailInbox";
import EmailThreadView from "@/components/admin/EmailThreadView";
import DialerPanel from "@/components/admin/DialerPanel";
import EmailActivityLog from "@/components/admin/EmailActivityLog";
import SwipeToDelete from "@/components/admin/SwipeToDelete";
import SmsComposerPanel from "@/components/admin/SmsComposerPanel";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";

/* ── Helpers ── */
import { fetchTwilioMediaBlobUrl } from "@/lib/twilioMedia";

function TwilioMediaImage({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let revoke: string | null = null;
    let cancelled = false;
    fetchTwilioMediaBlobUrl(url).then((blob) => {
      if (!cancelled && blob) {
        setSrc(blob);
        revoke = blob.startsWith("blob:") ? blob : null;
      }
    });
    return () => {
      cancelled = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [url]);
  if (!src) return <div className="w-[200px] h-[120px] rounded-lg bg-muted animate-pulse" />;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer">
      <img src={src} alt="MMS" className="max-w-[200px] max-h-[200px] rounded-lg object-cover" />
    </a>
  );
}

/* ── Types ── */
type Channel = "all" | "email" | "chat" | "support" | "sms" | "dialer";

interface UnifiedConversation {
  id: string;
  channel: "email" | "chat" | "support" | "sms";
  contactName: string;
  contactEmail?: string;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
  meta?: Record<string, any>;
}

interface NewItem {
  id: string;
  channel: "email" | "chat" | "support" | "sms" | "voicemail";
  title: string;
  preview: string;
  at: string;
  count: number;
  meta?: Record<string, any>;
}

/* ── Channel config ── */
const CHANNEL_CONFIG: Record<string, { icon: typeof Mail; label: string; bg: string; fg: string }> = {
  email: { icon: Mail, label: "Email", bg: "#7F91A120", fg: "#4A5A6A" },
  chat: { icon: MessageCircle, label: "Chat", bg: "#F0C87020", fg: "#8B6914" },
  support: { icon: LifeBuoy, label: "Support", bg: "#E0D5E220", fg: "#5C4866" },
  sms: { icon: Smartphone, label: "SMS", bg: "#A9C3A920", fg: "#3A6B3A" },
  voicemail: { icon: Voicemail, label: "Voicemail", bg: "#8C70DC20", fg: "#6F4FC9" },
};

/* ── Chat Detail ── */
const ContactLink = ({ clientId }: { clientId?: string }) => {
  const navigate = useNavigate();
  if (!clientId) return null;
  return (
    <button onClick={() => navigate(`/admin/clients/${clientId}`)} title="View Contact" className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
      <ExternalLink className="w-4 h-4" />
    </button>
  );
};

const ChatDetail = ({
  clientId, clientName, clientEmail, onBack,
}: {
  clientId: string; clientName: string; clientEmail?: string; onBack: () => void;
}) => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: `client-chat-${clientId}`, userId: user?.id, userName: "Planner",
  });

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at, read, read_at")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true });
      setMessages(data || []);
      setLoading(false);
    };
    fetch();
    const now = new Date().toISOString();
    supabase.from("chat_messages").update({ read: true, read_at: now } as any)
      .eq("client_id", clientId).eq("sender_role", "client").eq("read", false).then();

    const channel = supabase
      .channel(`conv-chat-${clientId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `client_id=eq.${clientId}` }, (payload) => {
        if (payload.eventType === "INSERT") {
          setMessages(prev => [...prev, payload.new]);
          if ((payload.new as any).sender_role === "client") {
            supabase.from("chat_messages").update({ read: true, read_at: new Date().toISOString() } as any).eq("id", (payload.new as any).id).then();
          }
        } else if (payload.eventType === "UPDATE") {
          setMessages(prev => prev.map(m => m.id === (payload.new as any).id ? { ...m, ...payload.new } : m));
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [clientId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text) return;
    setSending(true); setInput(""); stopTyping();
    await supabase.from("chat_messages").insert({ client_id: clientId, content: text, sender_role: "admin" });
    // Notify guest via email
    fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}` },
        body: JSON.stringify({ action: "notify_guest", client_id: clientId, content: text }),
      }
    ).catch(() => {});
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        {isMobile && <button onClick={onBack} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">{clientName}</p>
          {clientEmail && <p className="text-xs text-muted-foreground truncate">{clientEmail}</p>}
        </div>
        <ContactLink clientId={clientId} />
        <Badge variant="outline" className="text-emerald-600 border-emerald-200 bg-emerald-50 text-[10px]"><MessageCircle className="w-3 h-3 mr-1" /> Chat</Badge>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> : (
          messages.map((msg: any) => (
            <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={cn("max-w-[75%] px-3 py-2 rounded-xl text-sm", msg.sender_role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                {msg.content}
                <div className={cn("flex items-center gap-0.5 mt-1", msg.sender_role === "admin" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground")}>
                  <span className="text-[10px]">{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  {msg.sender_role === "admin" && <ReadReceipt sent read={msg.read} readAt={msg.read_at} />}
                </div>
              </div>
            </div>
          ))
        )}
        <TypingIndicator typingUsers={typingUsers} />
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
        <div className="flex gap-2">
          <input type="text" value={input}
            onChange={e => { setInput(e.target.value); if (e.target.value.trim()) sendTyping(); }}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Type a reply…"
            className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button onClick={sendMessage} disabled={sending || !input.trim()} className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Support Detail ── */
const SupportDetail = ({ orgId, onBack }: { orgId: string; onBack: () => void }) => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: `support-${orgId}`, userId: user?.id, userName: "You",
  });

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from("support_messages")
        .select("id, content, sender_role, created_at, read, read_at")
        .eq("org_id", orgId).order("created_at", { ascending: true });
      setMessages(data || []);
      setLoading(false);
    };
    fetch();
    const now = new Date().toISOString();
    supabase.from("support_messages").update({ read: true, read_at: now } as any)
      .eq("org_id", orgId).eq("sender_role", "super_admin").eq("read", false).then();

    const channel = supabase
      .channel(`conv-support-${orgId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages", filter: `org_id=eq.${orgId}` }, (payload) => {
        if (payload.eventType === "INSERT") {
          setMessages(prev => [...prev, payload.new]);
          if ((payload.new as any).sender_role === "super_admin") {
            supabase.from("support_messages").update({ read: true, read_at: new Date().toISOString() } as any).eq("id", (payload.new as any).id).then();
          }
        } else if (payload.eventType === "UPDATE") {
          setMessages(prev => prev.map(m => m.id === (payload.new as any).id ? { ...m, ...payload.new } : m));
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orgId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !user) return;
    setSending(true); setInput(""); stopTyping();
    await supabase.from("support_messages").insert({ org_id: orgId, sender_id: user.id, sender_role: "admin", content: text });
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        {isMobile && <button onClick={onBack} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">Platform Support</p>
          <p className="text-xs text-muted-foreground">Chat with the EventQuo team</p>
        </div>
        <Badge variant="outline" className="text-violet-600 border-violet-200 bg-violet-50 text-[10px]"><LifeBuoy className="w-3 h-3 mr-1" /> Support</Badge>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <LifeBuoy className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">No messages yet. Send a message to get help.</p>
          </div>
        ) : (
          messages.map((msg: any) => (
            <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={cn("max-w-[75%] px-3 py-2 rounded-xl text-sm", msg.sender_role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                {msg.content}
                <div className={cn("flex items-center gap-0.5 mt-1", msg.sender_role === "admin" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground")}>
                  <span className="text-[10px]">{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                  {msg.sender_role === "admin" && <ReadReceipt sent read={msg.read} readAt={msg.read_at} />}
                </div>
              </div>
            </div>
          ))
        )}
        <TypingIndicator typingUsers={typingUsers} />
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
        <div className="flex gap-2">
          <input type="text" value={input}
            onChange={e => { setInput(e.target.value); if (e.target.value.trim()) sendTyping(); }}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Type a message…"
            className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button onClick={sendMessage} disabled={sending || !input.trim()} className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── SMS Detail (chat-bubble style) ── */
const SmsDetail = ({
  phoneNumber, onBack, onRefresh, clientId,
}: {
  phoneNumber: string; onBack: () => void; onRefresh?: () => void; clientId?: string;
}) => {
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchMessages = useCallback(async () => {
    const { data } = await (supabase.from("sms_log" as any) as any)
      .select("id, to_number, from_number, body, status, direction, is_read, created_at, media_urls")
      .or(`to_number.eq.${phoneNumber},from_number.eq.${phoneNumber}`)
      .order("created_at", { ascending: true });
    setMessages(data || []);
    setLoading(false);
    const unreadIds = (data || []).filter((m: any) => m.direction === "inbound" && !m.is_read).map((m: any) => m.id);
    if (unreadIds.length > 0) {
      await (supabase.from("sms_log" as any) as any).update({ is_read: true }).in("id", unreadIds);
      onRefresh?.();
    }
  }, [phoneNumber, onRefresh]);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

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
        const { data: urlData } = supabase.storage.from("comm-attachments").getPublicUrl(path);
        newUrls.push(urlData.publicUrl);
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
    const text = body.trim();
    if (!text && mediaUrls.length === 0) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-sms", {
        body: { to: phoneNumber, body: text, media_urls: mediaUrls.length > 0 ? mediaUrls : undefined },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setBody("");
      setMediaUrls([]);
      toast.success(mediaUrls.length > 0 ? "MMS sent!" : "SMS sent!");
      fetchMessages();
      onRefresh?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to send SMS");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        {isMobile && <button onClick={onBack} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground font-mono">{phoneNumber}</p>
          <p className="text-xs text-muted-foreground">{messages.length} messages</p>
        </div>
        <ContactLink clientId={clientId} />
        <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50 text-[10px]"><Smartphone className="w-3 h-3 mr-1" /> SMS</Badge>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Smartphone className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">No messages yet. Send an SMS to start.</p>
          </div>
        ) : (
          messages.map((msg: any) => {
            const isOutbound = msg.direction !== "inbound";
            const msgMedia: string[] = msg.media_urls || [];
            return (
              <div key={msg.id} className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}>
                <div className={cn("max-w-[75%] px-3 py-2 rounded-xl text-sm", isOutbound ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                  {msgMedia.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-1">
                      {msgMedia.map((url: string, i: number) => (
                        <TwilioMediaImage key={i} url={url} />
                      ))}
                    </div>
                  )}
                  {msg.body && <span>{msg.body}</span>}
                  <div className={cn("flex items-center gap-1 mt-1", isOutbound ? "text-primary-foreground/60 justify-end" : "text-muted-foreground")}>
                    <span className="text-[10px]">{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    {isOutbound && (
                      <span className={cn("text-[9px] font-medium", msg.status === "delivered" ? "text-green-300" : msg.status === "failed" ? "text-red-300" : "")}>
                        {msg.status === "delivered" ? "✓✓" : msg.status === "failed" ? "✗" : "✓"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
        {mediaUrls.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {mediaUrls.map((url, i) => (
              <div key={i} className="relative group">
                <img src={url} alt="attachment" className="w-16 h-16 rounded-lg object-cover border" />
                <button onClick={() => setMediaUrls(prev => prev.filter((_, idx) => idx !== i))} className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input type="hidden" ref={fileInputRef as any} />
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleFileUpload}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-2 py-2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
            title="Attach image"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Image className="w-4 h-4" />}
          </button>
          <input type="text" value={body}
            onChange={e => setBody(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder={mediaUrls.length > 0 ? "Add a caption…" : "Type an SMS…"}
            className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button onClick={handleSend} disabled={sending || (!body.trim() && mediaUrls.length === 0)} className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Dialer Tab Content (call log + voicemail + floating dialer) ── */
const DialerTabContent = ({ accentColor, defaultNumber, autoOpen, initialView }: { accentColor?: string; defaultNumber?: string; autoOpen?: boolean; initialView?: "calls" | "voicemails" }) => {
  const { user } = useAuth();
  const [callLog, setCallLog] = useState<any[]>([]);
  const [voicemails, setVoicemails] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialer, setShowDialer] = useState(!!autoOpen);
  const [activeView, setActiveView] = useState<"calls" | "voicemails">(initialView || "calls");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [contactMap, setContactMap] = useState<Map<string, string>>(new Map());
  const [demoSeen, setDemoSeen] = useState(true);

  // Demo voicemails show only on the user's very first visit (saved per user, not per browser tab)
  useEffect(() => {
    if (!user) return;
    setDemoSeen(localStorage.getItem(`eventquo-vm-demo-seen-${user.id}`) === "1");
  }, [user?.id]);

  // Normalize phone to digits-only for matching
  const normalizePhone = (p: string) => p.replace(/[^\d+]/g, "").replace(/^\+?1/, "");

  // Build contact phone→name map
  useEffect(() => {
    supabase.from("clients").select("id, first_name, last_name, phone").not("phone", "is", null).limit(10000).then(({ data }) => {
      const map = new Map<string, string>();
      for (const c of (data || [])) {
        if (c.phone) {
          map.set(normalizePhone(c.phone), `${c.first_name} ${c.last_name || ""}`.trim());
        }
      }
      setContactMap(map);
    });
  }, []);

  const getContactName = (phone: string) => {
    if (!phone) return null;
    return contactMap.get(normalizePhone(phone)) || null;
  };

  useEffect(() => {
    const fetch = async () => {
      const [callRes, vmRes] = await Promise.all([
        (supabase.from("call_log" as any) as any)
          .select("id, to_number, from_number, status, duration, direction, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        (supabase.from("voicemails" as any) as any)
          .select("id, from_number, recording_url, recording_duration, is_read, created_at, client_id")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      setCallLog(callRes.data || []);
      setVoicemails(vmRes.data || []);
      setLoading(false);
    };
    fetch();
  }, []);

  const refreshLog = async () => {
    const [callRes, vmRes] = await Promise.all([
      (supabase.from("call_log" as any) as any)
        .select("id, to_number, from_number, status, duration, direction, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      (supabase.from("voicemails" as any) as any)
        .select("id, from_number, recording_url, recording_duration, is_read, created_at, client_id")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    setCallLog(callRes.data || []);
    setVoicemails(vmRes.data || []);
  };

  const playVoicemail = async (vm: any) => {
    if (playingId === vm.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const blobUrl = await fetchTwilioMediaBlobUrl(vm.recording_url);
    if (!blobUrl) {
      toast.error("Failed to load voicemail");
      return;
    }
    const audio = new Audio(blobUrl);
    audio.play();
    audio.onended = () => { setPlayingId(null); URL.revokeObjectURL(blobUrl); };
    audioRef.current = audio;
    setPlayingId(vm.id);

    // Mark as read
    if (!vm.is_read) {
      (supabase.from("voicemails" as any) as any).update({ is_read: true }).eq("id", vm.id).then(() => {
        setVoicemails(prev => prev.map(v => v.id === vm.id ? { ...v, is_read: true } : v));
      });
    }
  };

  const deleteCall = async (id: string) => {
    if (!window.confirm("Delete this call record?")) return;
    await (supabase.from("call_log" as any) as any).delete().eq("id", id);
    setCallLog(prev => prev.filter(c => c.id !== id));
    toast.success("Call deleted");
  };

  const deleteVoicemail = async (id: string) => {
    if (!window.confirm("Delete this voicemail?")) return;
    // Also delete associated contact note
    await (supabase.from("client_comments") as any).delete().eq("subject", `voicemail:${id}`);
    await (supabase.from("voicemails" as any) as any).delete().eq("id", id);
    setVoicemails(prev => prev.filter(v => v.id !== id));
    toast.success("Voicemail deleted");
  };
  const unreadVmCount = voicemails.filter(v => !v.is_read).length;

  const showDemoVoicemails = !loading && !!user && !demoSeen && voicemails.length === 0;

  // Remember the demo has been shown so it never appears again for this user
  useEffect(() => {
    if (showDemoVoicemails && user) {
      localStorage.setItem(`eventquo-vm-demo-seen-${user.id}`, "1");
    }
  }, [showDemoVoicemails, user?.id]);

  // Demo voicemails when empty (first visit only)
  const demoVoicemails = showDemoVoicemails ? [
    { id: "demo-1", from_number: "+1 (555) 123-4567", recording_duration: 32, is_read: false, created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), recording_url: null, isDemo: true },
    { id: "demo-2", from_number: "+1 (555) 987-6543", recording_duration: 18, is_read: true, created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), recording_url: null, isDemo: true },
  ] : [];
  const displayVoicemails = voicemails.length > 0 ? voicemails : demoVoicemails;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
      <div className="px-4 py-3 border-b flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex bg-muted rounded-lg p-0.5">
            <button
              onClick={() => setActiveView("calls")}
              className={cn("px-3 py-1 text-xs font-medium rounded-md transition-colors",
                activeView === "calls" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Calls
            </button>
            <button
              onClick={() => setActiveView("voicemails")}
              className={cn("px-3 py-1 text-xs font-medium rounded-md transition-colors relative",
                activeView === "voicemails" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              Voicemail
              {unreadVmCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadVmCount}
                </span>
              )}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => setShowDialer(true)}
            style={accentColor ? { backgroundColor: accentColor, borderColor: accentColor, color: "#fff" } : undefined}>
            <Phone className="w-4 h-4 mr-1.5" /> New Call
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : activeView === "calls" ? (
          callLog.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Phone className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">No call history yet</p>
              <p className="text-xs mt-1 opacity-60">Click "New Call" to make your first call.</p>
            </div>
          ) : (
            <div className="divide-y">
              {callLog.map((call: any) => {
                const isInbound = call.direction === "inbound";
                const displayNumber = isInbound ? call.from_number : call.to_number;
                const contactName = getContactName(displayNumber);
                return (
                  <div key={call.id} className="px-4 py-3 hover:bg-muted/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn("w-8 h-8 rounded-full flex items-center justify-center",
                          isInbound ? "bg-blue-500/10" : "bg-green-500/10"
                        )}>
                          {isInbound ? (
                            <PhoneIncoming className="w-4 h-4 text-blue-600" />
                          ) : (
                            <Phone className="w-4 h-4 text-green-600" />
                          )}
                        </div>
                        <div>
                          {contactName ? (
                            <span className="text-sm font-medium text-foreground">{contactName}</span>
                          ) : (
                            <span className="font-mono text-sm text-foreground">{displayNumber}</span>
                          )}
                          {contactName && <p className="text-[11px] text-muted-foreground font-mono">{displayNumber}</p>}
                          <p className="text-[11px] text-muted-foreground">
                            {isInbound ? "Incoming" : "Outgoing"}
                            {call.duration > 0 && ` · ${call.duration}s`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "text-[10px] font-bold tracking-widest uppercase px-1.5 py-0.5 rounded",
                          call.status === "completed" ? "bg-green-500/10 text-green-600"
                            : call.status === "voicemail" ? "bg-amber-500/10 text-amber-600"
                            : call.status === "failed" || call.status === "no-answer" ? "bg-destructive/10 text-destructive"
                            : "bg-muted text-muted-foreground"
                        )}>{call.status}</span>
                        <span className="text-[11px] text-muted-foreground">{format(new Date(call.created_at), "MMM d, h:mm a")}</span>
                        <button onClick={() => deleteCall(call.id)} className="text-muted-foreground hover:text-destructive transition-colors ml-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Voicemail View */
          displayVoicemails.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Voicemail className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">No voicemails yet</p>
            </div>
          ) : (
            <div className="divide-y">
              {showDemoVoicemails && (
                <div className="px-4 py-2 bg-accent/5 border-b">
                  <p className="text-[11px] text-muted-foreground italic">
                    ✨ Demo voicemails — configure your Twilio webhook to start receiving real voicemails
                  </p>
                </div>
              )}
              {displayVoicemails.map((vm: any) => (
                <div key={vm.id} className={cn("px-4 py-3 hover:bg-muted/50 transition-colors",
                  !vm.is_read && "bg-primary/5"
                )}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => !vm.isDemo && playVoicemail(vm)}
                        disabled={vm.isDemo}
                        className={cn(
                          "w-9 h-9 rounded-full flex items-center justify-center transition-colors",
                          playingId === vm.id
                            ? "bg-primary text-primary-foreground"
                            : vm.isDemo
                              ? "bg-muted text-muted-foreground cursor-not-allowed"
                              : "bg-primary/10 text-primary hover:bg-primary/20"
                        )}
                      >
                        {playingId === vm.id ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                      </button>
                      <div>
                        <div className="flex items-center gap-2">
                          {(() => {
                            const vmContact = getContactName(vm.from_number);
                            return vmContact
                              ? <span className="text-sm font-medium text-foreground">{vmContact}</span>
                              : <span className="font-mono text-sm text-foreground">{vm.from_number}</span>;
                          })()}
                          {!vm.is_read && <span className="w-2 h-2 rounded-full bg-primary" />}
                        </div>
                        {getContactName(vm.from_number) && (
                          <p className="text-[11px] text-muted-foreground font-mono">{vm.from_number}</p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          {vm.recording_duration}s · {format(new Date(vm.created_at), "MMM d, h:mm a")}
                        </p>
                      </div>
                    </div>
                    {!vm.isDemo && (
                      <button onClick={() => deleteVoicemail(vm.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Floating Dialer Popup */}
      <AnimatePresence>
        {showDialer && (
          <motion.div
            initial={{ y: 100, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 100, opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", damping: 22, stiffness: 300 }}
            className="absolute bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:w-72 z-50 shadow-xl rounded-xl overflow-hidden"
          >
            <DialerPanel
              defaultTo={defaultNumber}
              onClose={() => setShowDialer(false)}
              onCalled={() => { setShowDialer(false); refreshLog(); }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ── SMS Compose View (contact search + send) ── */
const SmsComposeView = ({ onClose, onSent }: { onClose: () => void; onSent: () => void }) => {
  const [contactQuery, setContactQuery] = useState("");
  const [contacts, setContacts] = useState<{ id: string; first_name: string; last_name: string | null; phone: string | null }[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [selectedPhone, setSelectedPhone] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string | undefined>();
  const [selectedName, setSelectedName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!contactQuery.trim()) { setContacts([]); return; }
    const timer = setTimeout(async () => {
      setLoadingContacts(true);
      const { data } = await supabase
        .from("clients")
        .select("id, first_name, last_name, phone")
        .or(`first_name.ilike.%${contactQuery}%,last_name.ilike.%${contactQuery}%,phone.ilike.%${contactQuery}%`)
        .not("phone", "is", null)
        .limit(10);
      setContacts(data || []);
      setLoadingContacts(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [contactQuery]);

  const handleSend = async () => {
    if (!selectedPhone.trim() || !body.trim()) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-sms", {
        body: { to: selectedPhone.trim(), body: body.trim(), client_id: selectedClientId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("SMS sent!");
      onSent();
    } catch (e: any) {
      toast.error(e.message || "Failed to send SMS");
    } finally {
      setSending(false);
    }
  };

  const getInitials = (c: { first_name: string; last_name: string | null }) =>
    `${c.first_name?.[0] || ""}${c.last_name?.[0] || ""}`.toUpperCase();

  return (
    <div className="flex flex-col bg-card border border-border rounded-xl">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">New SMS</h3>
        <button onClick={onClose} className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        {/* To field */}
        {selectedPhone ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted/30">
            <Smartphone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{selectedName}</p>
              <p className="text-[11px] text-muted-foreground">{selectedPhone}</p>
            </div>
            <button onClick={() => { setSelectedPhone(""); setSelectedClientId(undefined); setSelectedName(""); }} className="text-muted-foreground hover:text-foreground">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Search contacts or type number…"
                value={contactQuery}
                onChange={e => setContactQuery(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            {contactQuery.trim() && /[\d+]/.test(contactQuery) && (
              <button
                onClick={() => { setSelectedPhone(contactQuery.trim()); setSelectedName(contactQuery.trim()); setContactQuery(""); setContacts([]); }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors text-left"
              >
                <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-sm text-foreground">Send to {contactQuery.trim()}</span>
              </button>
            )}

            {loadingContacts && (
              <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
            )}
            {contacts.length > 0 && (
              <div className="rounded-lg border border-border/50 overflow-hidden max-h-36 overflow-y-auto">
                {contacts.map(c => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedPhone(c.phone || "");
                      setSelectedClientId(c.id);
                      setSelectedName(`${c.first_name} ${c.last_name || ""}`.trim());
                      setContactQuery("");
                      setContacts([]);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-muted/50 transition-colors border-b border-border/20 last:border-b-0"
                  >
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold shrink-0">
                      {getInitials(c)}
                    </div>
                    <div className="text-left min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{c.first_name} {c.last_name}</p>
                      <p className="text-[10px] text-muted-foreground">{c.phone}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Message */}
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder="Type your message…"
          rows={3}
          className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-background text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-ring"
        />
        <div className="flex items-center justify-between">
          <p className="text-[10px] text-muted-foreground">{body.length}/1600</p>
          <Button size="sm" onClick={handleSend} disabled={!selectedPhone.trim() || !body.trim() || sending} className="gap-1.5">
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Send
          </Button>
        </div>
      </div>
    </div>
  );
};

/* ── Main Conversations Page ── */
const AdminConversations = () => {
  const { user, role } = useAuth();
  const isMobile = useIsMobile();
  const { hasConnectedInbox } = useConnectedInbox();
  const location = useLocation();
  const [activeChannel, setActiveChannel] = useState<Channel>("all");
  const [conversations, setConversations] = useState<UnifiedConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedConvo, setSelectedConvo] = useState<UnifiedConversation | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [directionFilter, setDirectionFilter] = useState<"received" | "sent">("received");
  const [showSmsCompose, setShowSmsCompose] = useState(false);
  const [showDialerOverlay, setShowDialerOverlay] = useState(false);
  const [showEmailActivity, setShowEmailActivity] = useState(false);
  const [dialerDefaultNumber, setDialerDefaultNumber] = useState("");
  const [smsDefaultNumber, setSmsDefaultNumber] = useState("");
  const [hasTwilio, setHasTwilio] = useState<boolean | null>(null);
  const [dialerInitialView, setDialerInitialView] = useState<"calls" | "voicemails">("calls");
  const [initialEmailId, setInitialEmailId] = useState<string | null>(null);

  const [newItems, setNewItems] = useState<NewItem[]>([]);
  const [newLoading, setNewLoading] = useState(true);
  const { counts: unreadCounts } = useUnreadCounts();
  const [forwardEnabled, setForwardEnabled] = useState(false);
  const [forwardPhone, setForwardPhone] = useState("");
  const [togglingForward, setTogglingForward] = useState(false);
  const navigate = useNavigate();

  // Handle navigation state from tel:/sms: link interception
  useEffect(() => {
    const state = location.state as any;
    if (!state) return;
    if (state.openDialer) {
      setActiveChannel("dialer");
      setDialerDefaultNumber(state.dialerNumber || "");
      setShowDialerOverlay(true);
    } else if (state.openSms) {
      setActiveChannel("sms");
      setSmsDefaultNumber(state.smsNumber || "");
      setShowSmsCompose(true);
    }
    // Clear state so it doesn't re-trigger
    window.history.replaceState({}, "");
  }, [location.state]);

  useEffect(() => {
    if (!user) return;
    supabase.rpc("get_user_org_id").then(({ data }) => { if (data) setOrgId(data); });
  }, [user]);

  // Check if Twilio is connected (super admins bypass)
  useEffect(() => {
    if (!orgId) return;
    // Always fetch Twilio connection status to get forwarding settings
    supabase.functions.invoke("manage-twilio-connection", {
      body: { action: "check" },
    }).then(({ data }) => {
      const connected = !!data?.connected;
      // Super admins bypass the lock gate but still need connection data
      setHasTwilio(role === "super_admin" ? true : connected);
      if (data?.connected) {
        setForwardEnabled(data.forward_enabled ?? false);
        setForwardPhone(data.forward_phone || "");
      }
    }).catch(() => setHasTwilio(role === "super_admin" ? true : false));
  }, [orgId, role]);

  const toggleForwarding = async (enabled: boolean) => {
    setTogglingForward(true);
    setForwardEnabled(enabled);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "update_voice_settings", forward_enabled: enabled },
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast.success(enabled ? "Call forwarding enabled" : "Call forwarding disabled");
    } catch {
      setForwardEnabled(!enabled);
      toast.error("Failed to update forwarding");
    } finally {
      setTogglingForward(false);
    }
  };

  const fetchConversations = useCallback(async () => {
    if (!orgId) return;
    const convos: UnifiedConversation[] = [];

    // Chat conversations
    const { data: chatMsgs, error: chatErr } = await supabase
      .from("chat_messages")
      .select("client_id, content, created_at, read, sender_role")
      .order("created_at", { ascending: false });

    if (chatErr) console.error("[fetchConversations] chat error:", chatErr);
    if (chatMsgs && chatMsgs.length > 0) {
      const clientIds = [...new Set(chatMsgs.map(m => m.client_id))];
      const { data: clients } = await supabase.from("clients").select("id, first_name, last_name, email").in("id", clientIds);
      const clientMap = new Map((clients || []).map(c => [c.id, c]));
      for (const cid of clientIds) {
        const msgs = chatMsgs.filter(m => m.client_id === cid);
        const client = clientMap.get(cid);
        if (!client) continue;
        convos.push({
          id: `chat-${cid}`, channel: "chat",
          contactName: `${client.first_name} ${client.last_name || ""}`.trim(),
          contactEmail: client.email || undefined,
          lastMessage: msgs[0]?.content || "", lastAt: msgs[0]?.created_at || "",
          unreadCount: msgs.filter(m => !m.read && m.sender_role === "client").length,
          meta: { clientId: cid },
        });
      }
    }

    // Email conversations
    if (hasConnectedInbox) {
      const { data: emails, error: emailErr } = await supabase.from("emails")
        .select("id, subject, sender, recipient, direction, created_at, is_read, is_archived, thread_id, client_id")
        .not("is_trashed", "is", "true")
        .not("is_draft", "is", "true")
        .order("created_at", { ascending: false }).limit(200);

      if (emailErr) console.error("[fetchConversations] email error:", emailErr);
      if (emails && emails.length > 0) {
        const threadMap = new Map<string, typeof emails>();
        for (const e of emails) {
          const key = e.thread_id || e.id;
          if (!threadMap.has(key)) threadMap.set(key, []);
          threadMap.get(key)!.push(e);
        }
        for (const [threadKey, threadEmails] of threadMap) {
          const latest = threadEmails[0];
          const contact = latest.direction === "inbound" ? latest.sender : latest.recipient;
          // Only count unread for Inbox-eligible messages (inbound and not archived),
          // so the channel badge mirrors the Gmail/Inbox view, not All Mail.
          const unread = threadEmails.filter(e => e.direction === "inbound" && !e.is_read && !(e as any).is_archived).length;
          const hasInbound = threadEmails.some(e => e.direction === "inbound");
          const emailClientId = threadEmails.find(e => e.client_id)?.client_id;
          convos.push({
            id: `email-${threadKey}`, channel: "email", contactName: contact, contactEmail: contact,
            lastMessage: latest.subject || "(no subject)", lastAt: latest.created_at, unreadCount: unread,
            meta: { threadId: threadKey, emailId: latest.id, direction: latest.direction, hasInbound, clientId: emailClientId },
          });
        }
      }
    }

    // SMS conversations (grouped by phone number)
    const { data: smsMessages, error: smsErr } = await (supabase.from("sms_log" as any) as any)
      .select("id, to_number, from_number, body, status, direction, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (smsErr) console.error("[fetchConversations] sms error:", smsErr);
    if (smsMessages && smsMessages.length > 0) {
      const phoneMap = new Map<string, typeof smsMessages>();
      for (const sms of smsMessages) {
        const phone = sms.direction === "inbound" ? sms.from_number : sms.to_number;
        if (!phone) continue;
        if (!phoneMap.has(phone)) phoneMap.set(phone, []);
        phoneMap.get(phone)!.push(sms);
      }
      // Build phone→name map for SMS contacts
      const allPhones = [...phoneMap.keys()];
      const { data: smsClients } = await supabase.from("clients").select("id, first_name, last_name, phone").not("phone", "is", null).limit(10000);
      const smsPhoneMap = new Map<string, { name: string; id: string }>();
      const normalizeP = (p: string) => p.replace(/[^\d+]/g, "").replace(/^\+?1/, "");
      for (const c of (smsClients || [])) {
        if (c.phone) smsPhoneMap.set(normalizeP(c.phone), { name: `${c.first_name} ${c.last_name || ""}`.trim(), id: c.id });
      }

      for (const [phone, msgs] of phoneMap) {
        const latest = msgs[0];
        const unread = msgs.filter((m: any) => m.direction === "inbound" && !m.is_read).length;
        const matched = smsPhoneMap.get(normalizeP(phone));
        convos.push({
          id: `sms-${phone}`, channel: "sms",
          contactName: matched?.name || phone,
          lastMessage: latest.body || "(no content)",
          lastAt: latest.created_at,
          unreadCount: unread,
          meta: { phoneNumber: phone, clientId: matched?.id },
        });
      }
    }

    const { data: supportMsgs } = await supabase.from("support_messages")
      .select("id, content, created_at, read, sender_role")
      .eq("org_id", orgId).order("created_at", { ascending: false }).limit(1);

    if (supportMsgs && supportMsgs.length > 0) {
      const unreadSupport = await supabase.from("support_messages")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId).eq("sender_role", "super_admin").eq("read", false);
      convos.push({
        id: "support", channel: "support", contactName: "Platform Support",
        lastMessage: supportMsgs[0].content, lastAt: supportMsgs[0].created_at,
        unreadCount: unreadSupport.count ?? 0, meta: { orgId },
      });
    } else {
      convos.push({
        id: "support", channel: "support", contactName: "Platform Support",
        lastMessage: "Chat with the EventQuo team", lastAt: "", unreadCount: 0, meta: { orgId },
      });
    }

    convos.sort((a, b) => {
      if (!a.lastAt) return 1; if (!b.lastAt) return -1;
      return new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime();
    });
    console.log("[fetchConversations] total convos:", convos.length, "channels:", convos.map(c => c.channel));
    setConversations(convos);
    setLoading(false);
  }, [orgId, hasConnectedInbox]);

  useEffect(() => {
    if (!orgId) return;
    fetchConversations();
    const ch1 = supabase.channel("conv-rt-chat").on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchConversations()).subscribe();
    const ch2 = supabase.channel("conv-rt-support").on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, () => fetchConversations()).subscribe();
    const ch3 = supabase.channel("conv-rt-email").on("postgres_changes", { event: "*", schema: "public", table: "emails" }, () => fetchConversations()).subscribe();
    const ch4 = supabase.channel("conv-rt-sms").on("postgres_changes", { event: "*", schema: "public", table: "sms_log" }, () => fetchConversations()).subscribe();
    return () => { supabase.removeChannel(ch1); supabase.removeChannel(ch2); supabase.removeChannel(ch3); supabase.removeChannel(ch4); };
  }, [orgId, fetchConversations]);

  const q = search.toLowerCase().trim();
  const filtered = useMemo(() => {
    let list = conversations;
    if (activeChannel !== "dialer" && activeChannel !== "all") {
      list = list.filter(c => c.channel === activeChannel);
    }

    if (directionFilter === "received") {
      list = list.filter(c => {
        if (c.channel === "email") return c.meta?.hasInbound || c.meta?.direction === "inbound";
        if (c.channel === "sms") return true; // show all SMS threads in received
        return true;
      });
    } else if (directionFilter === "sent") {
      list = list.filter(c => {
        if (c.channel === "email") return c.meta?.direction === "outbound" && !c.meta?.hasInbound;
        if (c.channel === "sms") return true; // show all SMS threads in sent
        return false;
      });
    }
    if (q) {
      list = list.filter(c =>
        c.contactName.toLowerCase().includes(q) ||
        (c.contactEmail && c.contactEmail.toLowerCase().includes(q)) ||
        c.lastMessage.toLowerCase().includes(q)
      );
    }
    return list;
  }, [conversations, activeChannel, q, directionFilter]);

  const counts = useMemo(() => ({
    all: unreadCounts.total,
    email: unreadCounts.email,
    chat: unreadCounts.chat,
    support: unreadCounts.support,
    sms: unreadCounts.sms,
    dialer: unreadCounts.voicemail,
  }), [unreadCounts]);

  /* ── "New" tab: unread items across every channel ── */
  const fetchNewItems = useCallback(async () => {
    if (!orgId) return;
    const items: NewItem[] = [];

    const [emailRes, smsRes, chatRes, supportRes, vmRes] = await Promise.all([
      supabase.from("emails")
        .select("id, subject, sender, body, created_at, thread_id, client_id")
        .eq("direction", "inbound").eq("is_read", false)
        .not("is_archived", "is", true).not("is_trashed", "is", true).not("is_draft", "is", true)
        .order("created_at", { ascending: false }).limit(100),
      (supabase.from("sms_log" as any) as any)
        .select("id, from_number, body, created_at, client_id")
        .eq("org_id", orgId).eq("direction", "inbound").eq("is_read", false)
        .order("created_at", { ascending: false }).limit(100),
      supabase.from("chat_messages")
        .select("id, client_id, content, created_at")
        .eq("read", false).eq("sender_role", "client")
        .order("created_at", { ascending: false }).limit(100),
      supabase.from("support_messages")
        .select("id, content, created_at")
        .eq("org_id", orgId).eq("read", false).eq("sender_role", "super_admin")
        .order("created_at", { ascending: false }).limit(50),
      (supabase.from("voicemails" as any) as any)
        .select("id, from_number, created_at, recording_duration")
        .eq("org_id", orgId).eq("is_read", false)
        .order("created_at", { ascending: false }).limit(50),
    ]);

    // Email — grouped per thread
    const emailThreads = new Map<string, any[]>();
    for (const e of (emailRes.data || [])) {
      const key = e.thread_id || e.id;
      if (!emailThreads.has(key)) emailThreads.set(key, []);
      emailThreads.get(key)!.push(e);
    }
    for (const [key, msgs] of emailThreads) {
      const latest = msgs[0];
      items.push({
        id: `email-${key}`, channel: "email",
        title: latest.sender || "Unknown sender",
        preview: latest.subject || (latest.body ? String(latest.body).replace(/<[^>]*>/g, "").slice(0, 120) : "(no subject)"),
        at: latest.created_at, count: msgs.length,
        meta: { threadId: key, emailId: latest.id, clientId: latest.client_id },
      });
    }

    // SMS — grouped per phone number
    const smsGroups = new Map<string, any[]>();
    for (const m of (smsRes.data || [])) {
      const phone = m.from_number;
      if (!phone) continue;
      if (!smsGroups.has(phone)) smsGroups.set(phone, []);
      smsGroups.get(phone)!.push(m);
    }
    // Chat — grouped per client
    const chatGroups = new Map<string, any[]>();
    for (const m of (chatRes.data || [])) {
      if (!m.client_id) continue;
      if (!chatGroups.has(m.client_id)) chatGroups.set(m.client_id, []);
      chatGroups.get(m.client_id)!.push(m);
    }

    const normalizeP = (p: string) => p.replace(/[^\d+]/g, "").replace(/^\+?1/, "");
    const phoneNameMap = new Map<string, { name: string; id: string }>();
    const chatNameMap = new Map<string, { name: string; email?: string }>();
    if (smsGroups.size > 0 || chatGroups.size > 0) {
      const { data: clientRows } = await supabase
        .from("clients").select("id, first_name, last_name, email, phone").limit(10000);
      for (const c of (clientRows || [])) {
        const name = `${c.first_name || ""} ${c.last_name || ""}`.trim() || "Client";
        if (c.phone) phoneNameMap.set(normalizeP(c.phone), { name, id: c.id });
        chatNameMap.set(c.id, { name, email: c.email || undefined });
      }
    }

    for (const [phone, msgs] of smsGroups) {
      const matched = phoneNameMap.get(normalizeP(phone));
      items.push({
        id: `sms-${phone}`, channel: "sms",
        title: matched?.name || phone,
        preview: msgs[0].body || "(no content)",
        at: msgs[0].created_at, count: msgs.length,
        meta: { phoneNumber: phone, clientId: matched?.id || msgs[0].client_id },
      });
    }

    for (const [clientId, msgs] of chatGroups) {
      const info = chatNameMap.get(clientId);
      items.push({
        id: `chat-${clientId}`, channel: "chat",
        title: info?.name || "Client",
        preview: msgs[0].content || "",
        at: msgs[0].created_at, count: msgs.length,
        meta: { clientId, contactEmail: info?.email },
      });
    }

    const supportMsgs = supportRes.data || [];
    if (supportMsgs.length > 0) {
      items.push({
        id: "support", channel: "support",
        title: "Platform Support",
        preview: supportMsgs[0].content || "",
        at: supportMsgs[0].created_at, count: supportMsgs.length,
        meta: { orgId },
      });
    }

    for (const vm of (vmRes.data || [])) {
      const matched = phoneNameMap.get(normalizeP(vm.from_number || ""));
      items.push({
        id: `vm-${vm.id}`, channel: "voicemail",
        title: matched?.name || vm.from_number || "Unknown caller",
        preview: vm.recording_duration ? `New voicemail · ${vm.recording_duration}s` : "New voicemail",
        at: vm.created_at, count: 1,
        meta: { voicemailId: vm.id },
      });
    }

    items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    setNewItems(items);
    setNewLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (!orgId || activeChannel !== "all") return;
    setNewLoading(true);
    fetchNewItems();
  }, [orgId, activeChannel, fetchNewItems, unreadCounts.total]);

  const openNewItem = (item: NewItem) => {
    if (item.channel === "voicemail") {
      setDialerInitialView("voicemails");
      setSelectedConvo(null);
      setActiveChannel("dialer");
      return;
    }
    if (item.channel === "email") {
      setSelectedConvo(null);
      setInitialEmailId(item.meta?.emailId || null);
      setShowEmailActivity(false);
      setActiveChannel("email");
      return;
    }

    const convo: UnifiedConversation = {
      id: item.id,
      channel: item.channel,
      contactName: item.title,
      contactEmail: item.meta?.contactEmail,
      lastMessage: item.preview,
      lastAt: item.at,
      unreadCount: item.count,
      meta: item.meta,
    };
    setActiveChannel(item.channel);
    setSelectedConvo(convo);
  };

  const handleSelectConvo = (convo: UnifiedConversation) => setSelectedConvo(convo);

  const executeDelete = async (convo: UnifiedConversation) => {
    if (convo.channel === "email") {
      const threadId = convo.meta?.threadId;
      const emailId = convo.meta?.emailId;
      if (threadId) await supabase.from("emails").delete().eq("thread_id", threadId);
      else if (emailId) await supabase.from("emails").delete().eq("id", emailId);
    } else if (convo.channel === "chat") {
      const clientId = convo.meta?.clientId;
      if (clientId) await supabase.from("chat_messages").delete().eq("client_id", clientId);
    } else if (convo.channel === "sms") {
      const phoneNumber = convo.meta?.phoneNumber;
      if (phoneNumber) {
        await (supabase.from("sms_log" as any) as any).delete().or(`to_number.eq.${phoneNumber},from_number.eq.${phoneNumber}`);
      }
    } else if (convo.channel === "support") {
      if (orgId) await supabase.from("support_messages").delete().eq("org_id", orgId);
    }
    setConversations(prev => prev.filter(c => c.id !== convo.id));
    if (selectedConvo?.id === convo.id) setSelectedConvo(null);
    toast.success("Conversation deleted");
  };

  const handleDeleteConvo = async (convo: UnifiedConversation, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Delete this conversation?")) return;
    await executeDelete(convo);
  };

  const handleBack = () => setSelectedConvo(null);
  const showList = !isMobile || !selectedConvo;
  const showDetail = !isMobile || !!selectedConvo;

  const channelTabs: { key: Channel; label: string; icon: typeof MessageSquare; gradient?: string; activeColor?: string }[] = [
    { key: "all", label: "New", icon: MessageSquare },
    { key: "email", label: "Email", icon: Mail, gradient: "linear-gradient(135deg, #94a8bb 0%, #5d7388 100%)", activeColor: "#7F91A1" },
    { key: "dialer", label: "Dialer", icon: Phone, gradient: "linear-gradient(135deg, #a98bee 0%, #6f4fc9 100%)", activeColor: "#8C70DC" },
    { key: "sms", label: "SMS", icon: Smartphone, gradient: "linear-gradient(135deg, #bcd6bc 0%, #7ea87e 100%)", activeColor: "#A9C3A9" },
    { key: "chat", label: "Web Chat", icon: MessageCircle, gradient: "linear-gradient(135deg, #f0e2e6 0%, #c9a8b1 100%)", activeColor: "#E2D5D8" },
    { key: "support", label: "Support", icon: LifeBuoy, gradient: "linear-gradient(135deg, #efe2f1 0%, #b896bd 100%)", activeColor: "#E0D5E2" },
  ];

  const activeColor = channelTabs.find(t => t.key === activeChannel)?.activeColor;

  const renderTabBar = () => (
    <div
      className="flex items-center gap-0.5 sm:gap-1 rounded-full border border-border/60 bg-muted/70 p-1 overflow-x-auto scrollbar-hide w-full sm:w-auto justify-around sm:justify-start backdrop-blur-sm"
      style={{ scrollbarWidth: "none", msOverflowStyle: "none", WebkitOverflowScrolling: "touch" }}
    >
      {channelTabs.map(tab => {
        const Icon = tab.icon;
        const count = counts[tab.key];
        const isActive = activeChannel === tab.key;
        const activeStyle = isActive
          ? tab.gradient
            ? { backgroundImage: tab.gradient, color: "#fff" }
            : { backgroundColor: "hsl(var(--background))", color: "hsl(var(--foreground))" }
          : undefined;
        return (
          <button
            key={tab.key}
            onClick={() => { setActiveChannel(tab.key); setSelectedConvo(null); setShowSmsCompose(false); }}
            style={activeStyle}
            title={tab.label}
            className={cn(
              "relative flex items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-all shrink-0",
              "h-9 sm:h-8 px-3 sm:px-3.5 text-xs sm:text-[13px]",
              isActive ? "shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-background/50"
            )}
          >
            <Icon className="w-[15px] h-[15px]" />
            <span className="hidden sm:inline">{tab.label}</span>
            {count > 0 && (
              <span
                className={cn(
                  "min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center",
                  isMobile && !isActive ? "absolute -top-0.5 -right-0.5" : "",
                  isActive ? "bg-white/25 text-white" : "bg-destructive text-destructive-foreground"
                )}
              >
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderMobileTabBar = () => (
    <div className="grid grid-cols-6 gap-1 px-2">
      {channelTabs.map(tab => {
        const Icon = tab.icon;
        const count = counts[tab.key];
        const isActive = activeChannel === tab.key;
        const accent = tab.activeColor || "hsl(var(--primary))";
        return (
          <button
            key={tab.key}
            onClick={() => { setActiveChannel(tab.key); setSelectedConvo(null); setShowSmsCompose(false); }}
            className="relative flex flex-col items-center justify-start gap-1 py-1.5 transition-colors"
          >
            <div
              className={cn(
                "relative flex items-center justify-center w-11 h-11 rounded-2xl transition-all",
                isActive ? "text-white shadow-md scale-105" : "bg-muted/60 text-muted-foreground"
              )}
              style={isActive ? (tab.gradient ? { backgroundImage: tab.gradient } : { backgroundColor: accent }) : undefined}
            >
              <Icon className="w-[18px] h-[18px]" />
              {count > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center bg-destructive text-destructive-foreground border-2 border-background">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </div>
            <span
              className={cn(
                "text-[10px] font-medium leading-tight text-center truncate w-full",
                isActive ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );


  const formatTime = (ts: string) => {
    if (!ts) return "";
    const d = new Date(ts);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Shared page header + tab bar — single row
  const renderPageHeader = (extra?: React.ReactNode) => (
    <div className="border-b bg-background shrink-0">
      <div className="flex items-center gap-3 px-4 sm:px-6 lg:px-8 py-3 sm:py-0 sm:h-16">
        <h1 className="text-lg sm:text-base font-semibold text-foreground shrink-0">Conversations</h1>
        <div className="hidden sm:block shrink-0">{renderTabBar()}</div>
        <div className="flex-1 min-w-2" />
        {extra && <div className="shrink-0">{extra}</div>}
      </div>
      <div className="sm:hidden pb-2 pt-1">
        {renderMobileTabBar()}
      </div>
    </div>
  );

  // "New" tab → unread items across all channels; tapping jumps to that channel
  if (activeChannel === "all") {
    return (
      <UpgradeGate minTier="package_two" featureName="Conversations">
        <div className="conversations-full-bleed h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8">
          {renderPageHeader()}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {newLoading ? (
              <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : newItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                <MessageSquare className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm font-medium text-foreground">You're all caught up</p>
                <p className="text-xs mt-1">New email, SMS, chat, support and voicemail will appear here.</p>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto w-full px-2 sm:px-4 py-3">
                {newItems.map(item => {
                  const cfg = CHANNEL_CONFIG[item.channel];
                  const Icon = cfg.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => openNewItem(item)}
                      className="w-full text-left flex items-start gap-3 px-3 py-3 rounded-xl hover:bg-muted/60 transition-colors"
                    >
                      <div className="mt-0.5 flex items-center justify-center w-9 h-9 rounded-full shrink-0" style={{ backgroundColor: cfg.bg }}>
                        <Icon className="w-4 h-4" style={{ color: cfg.fg }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-foreground truncate">{item.title}</p>
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">{formatTime(item.at)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 shrink-0 border-current/20" style={{ color: cfg.fg }}>{cfg.label}</Badge>
                          <p className="text-xs text-muted-foreground truncate">{item.preview}</p>
                        </div>
                      </div>
                      {item.count > 1 && (
                        <span className="mt-1 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center shrink-0">
                          {item.count > 99 ? "99+" : item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </UpgradeGate>
    );
  }

  // Email tab → full EmailInbox or Activity Log
  if (activeChannel === "email" && !selectedConvo) {
    const emailHeaderExtra = (
      <Button
        variant={showEmailActivity ? "default" : "outline"}
        size="sm"
        className="gap-1.5 text-xs"
        onClick={() => setShowEmailActivity(!showEmailActivity)}
      >
        <BarChart3 className="w-3.5 h-3.5" />
        Activity Log
      </Button>
    );
    return (
      <UpgradeGate minTier="package_two" featureName="Conversations">
        <div className="conversations-full-bleed h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8">
          {renderPageHeader(emailHeaderExtra)}
          <div className="flex-1 min-h-0 overflow-hidden">
            {showEmailActivity ? <EmailActivityLog /> : <EmailInbox accentColor={activeColor} initialEmailId={initialEmailId} onInitialEmailConsumed={() => setInitialEmailId(null)} />}
          </div>
        </div>
      </UpgradeGate>
    );
  }

  // Twilio lock gate for Dialer & SMS
  const TwilioLockGate = ({ children }: { children: React.ReactNode }) => {
    if (hasTwilio === null) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      );
    }
    if (!hasTwilio) {
      return (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center max-w-sm space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center mx-auto">
              <Lock className="w-8 h-8 text-muted-foreground" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-foreground">Twilio Not Connected</h3>
              <p className="text-sm text-muted-foreground">
                You need to connect your Twilio account before you can use calling and SMS features.
              </p>
            </div>
            <Button
              onClick={() => navigate("/admin/settings", { state: { scrollTo: "twilio" } })}
              className="gap-2"
            >
              <Phone className="w-4 h-4" />
              Go to Twilio Settings
            </Button>
          </div>
        </div>
      );
    }
    return <>{children}</>;
  };

  // Dialer tab → DialerTabContent
  if (activeChannel === "dialer") {
    const dialerHeaderExtra = (
      <div className="flex items-center gap-2 text-xs">
        <PhoneForwarded className={cn("w-3.5 h-3.5", forwardEnabled ? "text-green-600" : "text-muted-foreground")} />
        <span className={cn("font-medium hidden sm:inline", forwardEnabled ? "text-foreground" : "text-muted-foreground")}>
          {forwardEnabled && forwardPhone ? `Fwd: ${forwardPhone}` : "Forwarding"}
        </span>
        <Switch
          checked={forwardEnabled}
          onCheckedChange={toggleForwarding}
          disabled={togglingForward}
        />
      </div>
    );
    return (
      <UpgradeGate minTier="package_two" featureName="Conversations">
        <div className="conversations-full-bleed h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8">
          {renderPageHeader(dialerHeaderExtra)}
          <TwilioLockGate>
            <DialerTabContent accentColor={activeColor} defaultNumber={dialerDefaultNumber} autoOpen={showDialerOverlay} initialView={dialerInitialView} />
          </TwilioLockGate>
        </div>
      </UpgradeGate>
    );
  }

  // SMS tab with no Twilio → show lock gate
  if (activeChannel === "sms" && hasTwilio === false) {
    return (
      <UpgradeGate minTier="package_two" featureName="Conversations">
        <div className="conversations-full-bleed h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8">
          {renderPageHeader()}
          <TwilioLockGate><></></TwilioLockGate>
        </div>
      </UpgradeGate>
    );
  }

  return (
    <UpgradeGate minTier="package_two" featureName="Conversations">
      <div className="conversations-full-bleed h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8">
        {renderPageHeader()}
        {/* Conversation split view */}
        <div className="flex-1 flex min-h-0">
          {showList && (
            <div className={cn("flex flex-col border-r bg-card", isMobile ? "w-full" : "w-80 shrink-0")}>
               <div className="px-4 py-3 sm:px-3 sm:py-2.5 border-b space-y-2.5 sm:space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <Input placeholder="Search conversations…" value={search} onChange={e => setSearch(e.target.value)} className="pl-8 h-8 text-[16px] sm:text-sm" />
                  </div>
                  {activeChannel === "sms" && (
                    <Button size="sm" variant="outline" className="h-8 shrink-0 gap-1.5 text-xs"
                      style={activeColor ? { borderColor: activeColor, color: activeColor } : undefined}
                      onClick={() => setShowSmsCompose(true)}>
                      <Plus className="w-3.5 h-3.5" /> SMS
                    </Button>
                  )}
                  <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                    <span className="font-semibold text-foreground">{filtered.length}</span> of {conversations.length}
                  </span>
                </div>
                <div className="inline-flex items-center rounded-full border border-border bg-muted p-0.5">
                  {(["received", "sent"] as const).map(dir => {
                    const isActiveDir = directionFilter === dir;
                    return (
                      <button key={dir} onClick={() => setDirectionFilter(dir)}
                        style={isActiveDir && activeColor ? { backgroundColor: activeColor, color: "#fff" } : undefined}
                        className={cn("px-3 py-1 rounded-full text-[11px] font-medium transition-colors",
                          isActiveDir && !activeColor ? "bg-background text-foreground shadow-sm" : "",
                          isActiveDir && activeColor ? "shadow-sm" : "",
                          !isActiveDir ? "text-muted-foreground hover:text-foreground" : ""
                        )}>{dir === "received" ? "Received" : "Sent"}</button>
                    );
                  })}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                {loading ? (
                  <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                ) : filtered.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                    <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
                    <p className="text-sm">{q ? "No matching conversations" : "No conversations yet"}</p>
                  </div>
                ) : (
                  filtered.map(convo => {
                    const cfg = CHANNEL_CONFIG[convo.channel];
                    const Icon = cfg.icon;
                    const isActive = selectedConvo?.id === convo.id;

                    const convoContent = (
                      <div
                        className={cn("relative group w-full text-left px-4 py-4 sm:px-3 sm:py-3 border-b hover:bg-muted/50 transition-colors cursor-pointer", isActive && "bg-muted")}
                        onClick={() => handleSelectConvo(convo)}>
                        <div className="flex items-start gap-3 sm:gap-2.5">
                          <div className="mt-0.5 flex items-center justify-center w-10 h-10 sm:w-8 sm:h-8 rounded-full shrink-0" style={{ backgroundColor: cfg.bg }}>
                            <Icon className="w-4 h-4" style={{ color: cfg.fg }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className={cn("text-sm truncate", convo.unreadCount > 0 ? "font-semibold text-foreground" : "font-medium text-foreground")}>{convo.contactName}</p>
                              <div className="flex items-center gap-1 shrink-0">
                                {!isMobile && (
                                  <button onClick={(e) => handleDeleteConvo(convo, e)}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive" title="Delete conversation">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">{formatTime(convo.lastAt)}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 shrink-0 border-current/20" style={{ color: cfg.fg }}>{cfg.label}</Badge>
                              <p className="text-xs text-muted-foreground truncate">{convo.lastMessage}</p>
                            </div>
                            {convo.unreadCount > 0 && (
                              <div className="flex justify-end mt-1">
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">{convo.unreadCount}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );

                    return isMobile ? (
                      <SwipeToDelete key={convo.id} onDelete={() => executeDelete(convo)}>
                        {convoContent}
                      </SwipeToDelete>
                    ) : (
                      <div key={convo.id}>{convoContent}</div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {showDetail && (
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-card relative pb-16 lg:pb-0">
              {!selectedConvo ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <MessageSquare className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">Select a conversation to view messages</p>
                  </div>
                </div>
              ) : selectedConvo.channel === "chat" ? (
                <ChatDetail clientId={selectedConvo.meta?.clientId} clientName={selectedConvo.contactName} clientEmail={selectedConvo.contactEmail} onBack={handleBack} />
              ) : selectedConvo.channel === "support" ? (
                <SupportDetail orgId={selectedConvo.meta?.orgId} onBack={handleBack} />
              ) : selectedConvo.channel === "email" ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  <div className="flex items-center gap-2 px-3 py-2 border-b shrink-0">
                    {isMobile && <button onClick={handleBack} className="p-1 hover:bg-muted rounded-md"><ArrowLeft className="w-4 h-4" /></button>}
                    <p className="text-sm font-medium truncate flex-1">{selectedConvo.contactName}</p>
                    <ContactLink clientId={selectedConvo.meta?.clientId} />
                  </div>
                  <div className="flex-1 overflow-y-auto p-4">
                    <EmailThreadView contactEmail={selectedConvo.contactEmail} embedded />
                  </div>
                </div>
              ) : selectedConvo.channel === "sms" ? (
                <SmsDetail phoneNumber={selectedConvo.meta?.phoneNumber} onBack={handleBack} onRefresh={fetchConversations} clientId={selectedConvo.meta?.clientId} />
              ) : (
                <div className="flex-1 flex items-center justify-center"><p className="text-sm text-muted-foreground">Coming soon</p></div>
              )}
            </div>
          )}

          {/* Floating SMS Compose Popup - outside detail panel so it works on mobile */}
          <AnimatePresence>
            {showSmsCompose && (
              <motion.div
                initial={{ y: 100, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 100, opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", damping: 22, stiffness: 300 }}
                className="fixed bottom-4 left-3 right-3 sm:absolute sm:bottom-4 sm:left-auto sm:right-4 sm:w-80 z-50 shadow-xl rounded-xl overflow-hidden"
              >
                <SmsComposeView
                  onClose={() => setShowSmsCompose(false)}
                  onSent={() => { setShowSmsCompose(false); fetchConversations(); }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </UpgradeGate>
  );
};

export default AdminConversations;
