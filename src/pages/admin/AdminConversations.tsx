import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  MessageSquare, Mail, LifeBuoy, MessageCircle, Smartphone,
  Loader2, Search, Send, Trash2, ArrowLeft, MoreHorizontal,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useIsMobile } from "@/hooks/use-mobile";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";
import EmailInbox from "@/components/admin/EmailInbox";
import EmailThreadView from "@/components/admin/EmailThreadView";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/* ── Types ── */
type Channel = "all" | "email" | "chat" | "support" | "sms";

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

/* ── Channel config ── */
const CHANNEL_CONFIG: Record<string, { icon: typeof Mail; label: string; color: string; bg: string }> = {
  email: { icon: Mail, label: "Email", color: "text-blue-600", bg: "bg-blue-100" },
  chat: { icon: MessageCircle, label: "Chat", color: "text-emerald-600", bg: "bg-emerald-100" },
  support: { icon: LifeBuoy, label: "Support", color: "text-violet-600", bg: "bg-violet-100" },
  sms: { icon: Smartphone, label: "SMS", color: "text-amber-600", bg: "bg-amber-100" },
};

/* ── Chat Detail (reusable for client chat conversations) ── */
const ChatDetail = ({
  clientId,
  clientName,
  clientEmail,
  onBack,
}: {
  clientId: string;
  clientName: string;
  clientEmail?: string;
  onBack: () => void;
}) => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: `client-chat-${clientId}`,
    userId: user?.id,
    userName: "Planner",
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

    // Mark as read
    const now = new Date().toISOString();
    supabase
      .from("chat_messages")
      .update({ read: true, read_at: now } as any)
      .eq("client_id", clientId)
      .eq("sender_role", "client")
      .eq("read", false)
      .then();

    const channel = supabase
      .channel(`conv-chat-${clientId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "chat_messages",
        filter: `client_id=eq.${clientId}`,
      }, (payload) => {
        if (payload.eventType === "INSERT") {
          setMessages(prev => [...prev, payload.new]);
          if ((payload.new as any).sender_role === "client") {
            supabase.from("chat_messages")
              .update({ read: true, read_at: new Date().toISOString() } as any)
              .eq("id", (payload.new as any).id).then();
          }
        } else if (payload.eventType === "UPDATE") {
          setMessages(prev => prev.map(m => m.id === (payload.new as any).id ? { ...m, ...payload.new } : m));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [clientId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text) return;
    setSending(true);
    setInput("");
    stopTyping();
    await supabase.from("chat_messages").insert({
      client_id: clientId,
      content: text,
      sender_role: "admin",
    });
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        {isMobile && (
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">{clientName}</p>
          {clientEmail && <p className="text-xs text-muted-foreground truncate">{clientEmail}</p>}
        </div>
        <Badge variant="outline" className="text-emerald-600 border-emerald-200 bg-emerald-50 text-[10px]">
          <MessageCircle className="w-3 h-3 mr-1" /> Chat
        </Badge>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : (
          messages.map((msg: any) => (
            <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={cn(
                "max-w-[75%] px-3 py-2 rounded-xl text-sm",
                msg.sender_role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
              )}>
                {msg.content}
                <div className={cn("flex items-center gap-0.5 mt-1", msg.sender_role === "admin" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground")}>
                  <span className="text-[10px]">
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {msg.sender_role === "admin" && <ReadReceipt sent read={msg.read} readAt={msg.read_at} />}
                </div>
              </div>
            </div>
          ))
        )}
        <TypingIndicator typingUsers={typingUsers} />
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => { setInput(e.target.value); if (e.target.value.trim()) sendTyping(); }}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Type a reply…"
            className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={sendMessage}
            disabled={sending || !input.trim()}
            className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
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
    channelName: `support-${orgId}`,
    userId: user?.id,
    userName: "You",
  });

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from("support_messages")
        .select("id, content, sender_role, created_at, read, read_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: true });
      setMessages(data || []);
      setLoading(false);
    };
    fetch();

    const now = new Date().toISOString();
    supabase.from("support_messages")
      .update({ read: true, read_at: now } as any)
      .eq("org_id", orgId)
      .eq("sender_role", "super_admin")
      .eq("read", false)
      .then();

    const channel = supabase
      .channel(`conv-support-${orgId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "support_messages",
        filter: `org_id=eq.${orgId}`,
      }, (payload) => {
        if (payload.eventType === "INSERT") {
          setMessages(prev => [...prev, payload.new]);
          if ((payload.new as any).sender_role === "super_admin") {
            supabase.from("support_messages")
              .update({ read: true, read_at: new Date().toISOString() } as any)
              .eq("id", (payload.new as any).id).then();
          }
        } else if (payload.eventType === "UPDATE") {
          setMessages(prev => prev.map(m => m.id === (payload.new as any).id ? { ...m, ...payload.new } : m));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orgId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !user) return;
    setSending(true);
    setInput("");
    stopTyping();
    await supabase.from("support_messages").insert({
      org_id: orgId,
      sender_id: user.id,
      sender_role: "admin",
      content: text,
    });
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        {isMobile && (
          <button onClick={onBack} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">Platform Support</p>
          <p className="text-xs text-muted-foreground">Chat with the EventQuo team</p>
        </div>
        <Badge variant="outline" className="text-violet-600 border-violet-200 bg-violet-50 text-[10px]">
          <LifeBuoy className="w-3 h-3 mr-1" /> Support
        </Badge>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <LifeBuoy className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">No messages yet. Send a message to get help.</p>
          </div>
        ) : (
          messages.map((msg: any) => (
            <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={cn(
                "max-w-[75%] px-3 py-2 rounded-xl text-sm",
                msg.sender_role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
              )}>
                {msg.content}
                <div className={cn("flex items-center gap-0.5 mt-1", msg.sender_role === "admin" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground")}>
                  <span className="text-[10px]">
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {msg.sender_role === "admin" && <ReadReceipt sent read={msg.read} readAt={msg.read_at} />}
                </div>
              </div>
            </div>
          ))
        )}
        <TypingIndicator typingUsers={typingUsers} />
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => { setInput(e.target.value); if (e.target.value.trim()) sendTyping(); }}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Type a message…"
            className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={sendMessage}
            disabled={sending || !input.trim()}
            className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Main Conversations Page ── */
const AdminConversations = () => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const { hasConnectedInbox } = useConnectedInbox();
  const [activeChannel, setActiveChannel] = useState<Channel>("all");
  const [conversations, setConversations] = useState<UnifiedConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedConvo, setSelectedConvo] = useState<UnifiedConversation | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [directionFilter, setDirectionFilter] = useState<"received" | "sent">("received");

  // Get org ID
  useEffect(() => {
    if (!user) return;
    supabase.rpc("get_user_org_id").then(({ data }) => { if (data) setOrgId(data); });
  }, [user]);

  // Fetch all conversations
  const fetchConversations = useCallback(async () => {
    if (!orgId) return;
    const convos: UnifiedConversation[] = [];

    // 1. Chat conversations
    const { data: chatMsgs } = await supabase
      .from("chat_messages")
      .select("client_id, content, created_at, read, sender_role")
      .order("created_at", { ascending: false });

    if (chatMsgs && chatMsgs.length > 0) {
      const clientIds = [...new Set(chatMsgs.map(m => m.client_id))];
      const { data: clients } = await supabase
        .from("clients")
        .select("id, first_name, last_name, email")
        .in("id", clientIds);
      const clientMap = new Map((clients || []).map(c => [c.id, c]));

      for (const cid of clientIds) {
        const msgs = chatMsgs.filter(m => m.client_id === cid);
        const client = clientMap.get(cid);
        if (!client) continue;
        convos.push({
          id: `chat-${cid}`,
          channel: "chat",
          contactName: `${client.first_name} ${client.last_name || ""}`.trim(),
          contactEmail: client.email || undefined,
          lastMessage: msgs[0]?.content || "",
          lastAt: msgs[0]?.created_at || "",
          unreadCount: msgs.filter(m => !m.read && m.sender_role === "client").length,
          meta: { clientId: cid },
        });
      }
    }

    // 2. Email conversations (group by thread or contact)
    if (hasConnectedInbox) {
      const { data: emails } = await supabase
        .from("emails")
        .select("id, subject, sender, recipient, direction, created_at, is_read, thread_id, client_id")
        .order("created_at", { ascending: false })
        .limit(200);

      if (emails && emails.length > 0) {
        // Group by thread_id, fallback to individual emails
        const threadMap = new Map<string, typeof emails>();
        for (const e of emails) {
          const key = e.thread_id || e.id;
          if (!threadMap.has(key)) threadMap.set(key, []);
          threadMap.get(key)!.push(e);
        }

        for (const [threadKey, threadEmails] of threadMap) {
          const latest = threadEmails[0];
          const contact = latest.direction === "inbound" ? latest.sender : latest.recipient;
          const unread = threadEmails.filter(e => e.direction === "inbound" && !e.is_read).length;
          const hasInbound = threadEmails.some(e => e.direction === "inbound");
          const latestDirection = latest.direction;
          convos.push({
            id: `email-${threadKey}`,
            channel: "email",
            contactName: contact,
            contactEmail: contact,
            lastMessage: latest.subject || "(no subject)",
            lastAt: latest.created_at,
            unreadCount: unread,
            meta: { threadId: threadKey, emailId: latest.id, direction: latestDirection, hasInbound },
          });
        }
      }
    }

    // 3. Support conversation
    const { data: supportMsgs } = await supabase
      .from("support_messages")
      .select("id, content, created_at, read, sender_role")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (supportMsgs && supportMsgs.length > 0) {
      const unreadSupport = await supabase
        .from("support_messages")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("sender_role", "super_admin")
        .eq("read", false);

      convos.push({
        id: "support",
        channel: "support",
        contactName: "Platform Support",
        lastMessage: supportMsgs[0].content,
        lastAt: supportMsgs[0].created_at,
        unreadCount: unreadSupport.count ?? 0,
        meta: { orgId },
      });
    } else {
      // Always show support even if no messages
      convos.push({
        id: "support",
        channel: "support",
        contactName: "Platform Support",
        lastMessage: "Chat with the EventQuo team",
        lastAt: "",
        unreadCount: 0,
        meta: { orgId },
      });
    }

    convos.sort((a, b) => {
      if (!a.lastAt) return 1;
      if (!b.lastAt) return -1;
      return new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime();
    });

    setConversations(convos);
    setLoading(false);
  }, [orgId, hasConnectedInbox]);

  useEffect(() => {
    if (!orgId) return;
    fetchConversations();

    // Real-time subscriptions
    const ch1 = supabase.channel("conv-rt-chat")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchConversations())
      .subscribe();
    const ch2 = supabase.channel("conv-rt-support")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, () => fetchConversations())
      .subscribe();
    const ch3 = supabase.channel("conv-rt-email")
      .on("postgres_changes", { event: "*", schema: "public", table: "emails" }, () => fetchConversations())
      .subscribe();

    return () => {
      supabase.removeChannel(ch1);
      supabase.removeChannel(ch2);
      supabase.removeChannel(ch3);
    };
  }, [orgId, fetchConversations]);

  // Filter conversations
  const q = search.toLowerCase().trim();
  const filtered = useMemo(() => {
    let list = conversations;
    if (activeChannel !== "all") {
      list = list.filter(c => c.channel === activeChannel);
    }
    if (directionFilter === "received") {
      list = list.filter(c => {
        if (c.channel === "email") return c.meta?.hasInbound || c.meta?.direction === "inbound";
        return true;
      });
    } else if (directionFilter === "sent") {
      list = list.filter(c => {
        if (c.channel === "email") return c.meta?.direction === "outbound" && !c.meta?.hasInbound;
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

  // Count per channel
  const counts = useMemo(() => {
    const c = { all: 0, email: 0, chat: 0, support: 0, sms: 0 };
    for (const conv of conversations) {
      c[conv.channel] += conv.unreadCount;
      c.all += conv.unreadCount;
    }
    return c;
  }, [conversations]);

  const handleSelectConvo = (convo: UnifiedConversation) => {
    setSelectedConvo(convo);
  };

  const handleDeleteConvo = async (convo: UnifiedConversation, e: React.MouseEvent) => {
    e.stopPropagation();
    if (convo.channel === "email") {
      // Delete all emails in this thread
      const threadId = convo.meta?.threadId || convo.id;
      if (convo.meta?.threadId) {
        await supabase.from("emails").delete().eq("thread_id", threadId);
      } else {
        await supabase.from("emails").delete().eq("id", convo.id);
      }
    } else if (convo.channel === "chat") {
      await supabase.from("chat_messages").delete().eq("client_id", convo.id);
    } else if (convo.channel === "support") {
      await (supabase.from("support_messages" as any) as any).delete().eq("id", convo.id);
    }
    setConversations(prev => prev.filter(c => c.id !== convo.id));
    if (selectedConvo?.id === convo.id) setSelectedConvo(null);
    toast.success("Conversation deleted");
  };

  const handleBack = () => setSelectedConvo(null);

  const showList = !isMobile || !selectedConvo;
  const showDetail = !isMobile || !!selectedConvo;

  const channelTabs: { key: Channel; label: string; icon: typeof MessageSquare }[] = [
    { key: "all", label: "All", icon: MessageSquare },
    { key: "email", label: "Email", icon: Mail },
    { key: "chat", label: "Chat", icon: MessageCircle },
    { key: "support", label: "Support", icon: LifeBuoy },
    { key: "sms", label: "SMS", icon: Smartphone },
  ];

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

  // For email channel, show the full EmailInbox component
  if (activeChannel === "email" && !selectedConvo) {
    return (
      <UpgradeGate minTier="package_two" featureName="Conversations">
        <div className="h-full min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8 -mb-20 sm:-mb-6 lg:-mb-8">
          {/* Channel tabs */}
          <div className="px-3 sm:px-6 lg:px-8 pt-3 pb-2 border-b bg-card">
            <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted p-0.5 overflow-x-auto">
              {channelTabs.map(tab => {
                const Icon = tab.icon;
                const count = counts[tab.key];
                return (
                  <button
                    key={tab.key}
                    onClick={() => { setActiveChannel(tab.key); setSelectedConvo(null); }}
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors",
                      activeChannel === tab.key
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                    {count > 0 && (
                      <span className={cn(
                        "min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center",
                        activeChannel === tab.key
                          ? "bg-primary text-primary-foreground"
                          : "bg-destructive text-destructive-foreground"
                      )}>
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            <EmailInbox />
          </div>
        </div>
      </UpgradeGate>
    );
  }

  return (
    <UpgradeGate minTier="package_two" featureName="Conversations">
      <div className="h-full min-h-0 flex flex-col overflow-hidden bg-card -mx-3 sm:-mx-6 lg:-mx-8 -mb-20 sm:-mb-6 lg:-mb-8">
        {/* Channel tabs */}
        <div className="px-3 sm:px-6 lg:px-8 pt-3 pb-2 border-b bg-card shrink-0">
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-muted p-0.5 overflow-x-auto">
            {channelTabs.map(tab => {
              const Icon = tab.icon;
              const count = counts[tab.key];
              return (
                <button
                  key={tab.key}
                  onClick={() => { setActiveChannel(tab.key); setSelectedConvo(null); }}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors",
                    activeChannel === tab.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                  {count > 0 && (
                    <span className={cn(
                      "min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center",
                      activeChannel === tab.key
                        ? "bg-primary text-primary-foreground"
                        : "bg-destructive text-destructive-foreground"
                    )}>
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SMS placeholder */}
        {activeChannel === "sms" && (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Smartphone className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm font-medium text-muted-foreground">SMS Coming Soon</p>
              <p className="text-xs text-muted-foreground/70 mt-1">SMS messaging will be available in a future update.</p>
            </div>
          </div>
        )}

        {/* Conversation split view */}
        {activeChannel !== "sms" && (
          <div className="flex-1 flex min-h-0">
            {/* Left: Conversation list */}
            {showList && (
              <div className={cn("flex flex-col border-r bg-card", isMobile ? "w-full" : "w-80 shrink-0")}>
                {/* Search */}
                <div className="px-3 py-2.5 border-b space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search conversations…"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="pl-8 h-8 text-sm"
                      />
                    </div>
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                      <span className="font-semibold text-foreground">{filtered.length}</span> of {conversations.length}
                    </span>
                  </div>
                  <div className="inline-flex items-center rounded-full border border-border bg-muted p-0.5">
                    {(["received", "sent"] as const).map(dir => (
                      <button
                        key={dir}
                        onClick={() => setDirectionFilter(dir)}
                        className={cn(
                          "px-3 py-1 rounded-full text-[11px] font-medium transition-colors",
                          directionFilter === dir
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {dir === "received" ? "Received" : "Sent"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* List */}
                <div className="flex-1 overflow-y-auto">
                  {loading ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                    </div>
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
                      return (
                        <div
                          key={convo.id}
                          className={cn(
                            "relative group w-full text-left px-3 py-3 border-b hover:bg-muted/50 transition-colors cursor-pointer",
                            isActive && "bg-muted"
                          )}
                          onClick={() => handleSelectConvo(convo)}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className={cn("mt-0.5 flex items-center justify-center w-8 h-8 rounded-full shrink-0", cfg.bg)}>
                              <Icon className={cn("w-4 h-4", cfg.color)} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className={cn(
                                  "text-sm truncate",
                                  convo.unreadCount > 0 ? "font-semibold text-foreground" : "font-medium text-foreground"
                                )}>
                                  {convo.contactName}
                                </p>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={(e) => handleDeleteConvo(convo, e)}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                                    title="Delete conversation"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                    {formatTime(convo.lastAt)}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <Badge variant="outline" className={cn("text-[9px] px-1 py-0 h-4 shrink-0", cfg.color, "border-current/20")}>
                                  {cfg.label}
                                </Badge>
                                <p className="text-xs text-muted-foreground truncate">{convo.lastMessage}</p>
                              </div>
                              {convo.unreadCount > 0 && (
                                <div className="flex justify-end mt-1">
                                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                                    {convo.unreadCount}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Right: Detail */}
            {showDetail && (
              <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-card">
                {!selectedConvo ? (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="text-center">
                      <MessageSquare className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">Select a conversation to view messages</p>
                    </div>
                  </div>
                ) : selectedConvo.channel === "chat" ? (
                  <ChatDetail
                    clientId={selectedConvo.meta?.clientId}
                    clientName={selectedConvo.contactName}
                    clientEmail={selectedConvo.contactEmail}
                    onBack={handleBack}
                  />
                ) : selectedConvo.channel === "support" ? (
                  <SupportDetail
                    orgId={selectedConvo.meta?.orgId}
                    onBack={handleBack}
                  />
                ) : selectedConvo.channel === "email" ? (
                  <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {/* Back button for mobile */}
                    {isMobile && (
                      <div className="flex items-center gap-2 px-3 py-2 border-b shrink-0">
                        <button onClick={handleBack} className="p-1 hover:bg-muted rounded-md">
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <p className="text-sm font-medium truncate">{selectedConvo.contactName}</p>
                      </div>
                    )}
                    <div className="flex-1 overflow-y-auto p-4">
                      <EmailThreadView
                        contactEmail={selectedConvo.contactEmail}
                        embedded
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center">
                    <p className="text-sm text-muted-foreground">Coming soon</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </UpgradeGate>
  );
};

export default AdminConversations;
