import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "react-router-dom";
import { Send, Loader2, Headphones, ArrowLeft, MessageSquareText, Trash2, Plus, Search } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";

/* ── Types ── */
interface SupportMessage {
  id: string;
  org_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  read: boolean;
  read_at: string | null;
  created_at: string;
}

interface OrgConversation {
  orgId: string;
  orgName: string;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
}

interface ChatClient {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface ChatMessage {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  read: boolean;
  read_at: string | null;
}

interface ChatConversation {
  client: ChatClient;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
}

/* ── Support Chat (existing planner support) ── */
const SupportTab = ({ initialOrgId }: { initialOrgId?: string | null }) => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [conversations, setConversations] = useState<OrgConversation[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: selectedOrgId ? `support-${selectedOrgId}` : "",
    userId: user?.id,
    userName: "Support",
  });

  // New conversation state
  const [newConvoOpen, setNewConvoOpen] = useState(false);
  const [allOrgs, setAllOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgSearch, setOrgSearch] = useState("");
  const [pickedOrgId, setPickedOrgId] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [sendingNew, setSendingNew] = useState(false);
  const selectedInitialOrg = useRef<string | null>(null);

  const openNewConvo = async () => {
    setNewConvoOpen(true);
    setOrgSearch("");
    setPickedOrgId(null);
    setNewMessage("");
    const { data } = await supabase
      .from("organizations")
      .select("id, name")
      .order("name");
    setAllOrgs(data || []);
  };

  const startConversation = async () => {
    if (!pickedOrgId || !newMessage.trim() || !user) return;
    setSendingNew(true);
    await supabase.from("support_messages").insert({
      org_id: pickedOrgId,
      sender_id: user.id,
      sender_role: "super_admin",
      content: newMessage.trim(),
    });
    setSendingNew(false);
    setNewConvoOpen(false);
    fetchConversations();
    selectConversation(pickedOrgId);
  };

  const filteredOrgs = allOrgs.filter((o) =>
    o.name.toLowerCase().includes(orgSearch.toLowerCase())
  );
  const existingOrgIds = new Set(conversations.map((c) => c.orgId));

  const fetchConversations = useCallback(async () => {
    const { data: msgs } = await supabase
      .from("support_messages")
      .select("org_id, content, created_at, read, sender_role")
      .order("created_at", { ascending: false });

    if (!msgs) { setLoadingConvos(false); return; }

    const orgIds = [...new Set(msgs.map((m: any) => m.org_id))];
    const { data: orgs } = await supabase
      .from("organizations")
      .select("id, name")
      .in("id", orgIds);

    const orgMap = new Map((orgs || []).map((o) => [o.id, o.name]));

    const convos: OrgConversation[] = orgIds.map((oid) => {
      const orgMsgs = msgs.filter((m: any) => m.org_id === oid);
      return {
        orgId: oid,
        orgName: orgMap.get(oid) || "Unknown Org",
        lastMessage: orgMsgs[0]?.content || "",
        lastAt: orgMsgs[0]?.created_at || "",
        unreadCount: orgMsgs.filter((m: any) => !m.read && m.sender_role === "admin").length,
      };
    });

    convos.sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());
    setConversations(convos);
    setLoadingConvos(false);
  }, []);

  const playNotificationSound = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1046, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      // Audio not supported
    }
  }, []);

  useEffect(() => {
    fetchConversations();
    const channel = supabase
      .channel("sa-support-all")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages" }, (payload) => {
        fetchConversations();
        if ((payload.new as SupportMessage).sender_role === "admin") {
          playNotificationSound();
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchConversations, playNotificationSound]);

  const selectConversation = async (orgId: string) => {
    setSelectedOrgId(orgId);
    setLoadingMsgs(true);
    const { data } = await supabase
      .from("support_messages")
      .select("id, org_id, sender_id, sender_role, content, read, read_at, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true });
    setMessages((data as SupportMessage[]) || []);
    setLoadingMsgs(false);

    const now = new Date().toISOString();
    await supabase
      .from("support_messages")
      .update({ read: true, read_at: now } as any)
      .eq("org_id", orgId)
      .eq("sender_role", "admin")
      .eq("read", false);

    fetchConversations();
  };

  useEffect(() => {
    if (!initialOrgId || loadingConvos || selectedInitialOrg.current === initialOrgId) return;
    selectedInitialOrg.current = initialOrgId;
    selectConversation(initialOrgId);
  }, [initialOrgId, loadingConvos]);

  useEffect(() => {
    if (!selectedOrgId) return;
    const channel = supabase
      .channel(`sa-support-${selectedOrgId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages", filter: `org_id=eq.${selectedOrgId}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as SupportMessage]);
          if ((payload.new as SupportMessage).sender_role === "admin") {
            const now2 = new Date().toISOString();
            supabase.from("support_messages").update({ read: true, read_at: now2 } as any).eq("id", (payload.new as SupportMessage).id).then();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedOrgId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !selectedOrgId || !user) return;
    setSending(true);
    setInput("");
    await supabase.from("support_messages").insert({
      org_id: selectedOrgId,
      sender_id: user.id,
      sender_role: "super_admin",
      content: text,
    });
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const selectedOrg = conversations.find((c) => c.orgId === selectedOrgId);
  const showList = !isMobile || !selectedOrgId;
  const showChat = !isMobile || !!selectedOrgId;

  return (
    <div className="flex bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden" style={{ height: "calc(100vh - 280px)" }}>
      {showList && (
        <div className={`${isMobile ? "w-full" : "w-80"} border-r border-[hsl(220,15%,20%)] flex flex-col`}>
          <div className="p-4 border-b border-[hsl(220,15%,20%)] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Headphones className="w-4 h-4 text-[hsl(210,100%,55%)]" /> Planner Support
            </h2>
            <button
              onClick={openNewConvo}
              className="w-7 h-7 rounded-full bg-[hsl(210,100%,55%)] text-white flex items-center justify-center hover:bg-[hsl(210,100%,50%)] transition-colors"
              title="New conversation"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingConvos ? (
              <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[hsl(220,10%,50%)]" /></div>
            ) : conversations.length === 0 ? (
              <p className="text-[hsl(220,10%,50%)] text-sm text-center py-8">No support conversations yet</p>
            ) : (
              conversations.map((convo) => (
                <button
                  key={convo.orgId}
                  onClick={() => selectConversation(convo.orgId)}
                  className={`w-full text-left px-4 py-3 border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)] transition-colors ${
                    selectedOrgId === convo.orgId ? "bg-[hsl(220,15%,17%)]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-white truncate">{convo.orgName}</p>
                    {convo.unreadCount > 0 && (
                      <span className="bg-[hsl(210,100%,55%)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                        {convo.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[hsl(220,10%,50%)] truncate mt-0.5">{convo.lastMessage}</p>
                  <p className="text-[10px] text-[hsl(220,10%,40%)] mt-0.5">
                    {new Date(convo.lastAt).toLocaleDateString()} {new Date(convo.lastAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {showChat && (
        <div className="flex-1 flex flex-col">
          {selectedOrgId ? (
            <>
              <div className="px-4 py-3 border-b border-[hsl(220,15%,20%)] flex items-center gap-3">
                {isMobile && (
                  <button onClick={() => setSelectedOrgId(null)} className="text-[hsl(220,10%,50%)] hover:text-white">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <p className="text-sm font-semibold text-white">{selectedOrg?.orgName}</p>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMsgs ? (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[hsl(220,10%,50%)]" /></div>
                ) : (
                  messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.sender_role === "super_admin" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] px-3 py-2 rounded-lg text-sm ${
                        msg.sender_role === "super_admin"
                          ? "bg-[hsl(210,100%,55%)] text-white"
                          : "bg-[hsl(220,15%,18%)] text-[hsl(220,10%,85%)]"
                      }`}>
                        {msg.content}
                        <div className={`flex items-center gap-0.5 mt-1 ${
                          msg.sender_role === "super_admin" ? "text-white/60 justify-end" : "text-[hsl(220,10%,50%)]"
                        }`}>
                          <span className="text-[10px]">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {msg.sender_role === "super_admin" && (
                            <ReadReceipt sent read={msg.read} readAt={msg.read_at} variant="dark" />
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <TypingIndicator typingUsers={typingUsers} />
                <div ref={bottomRef} />
              </div>
              <div className="p-3 border-t border-[hsl(220,15%,20%)]">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a reply…"
                    className="flex-1 px-3 py-2 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={sending || !input.trim()}
                    className="px-3 py-2 bg-[hsl(210,100%,55%)] text-white rounded-lg hover:bg-[hsl(210,100%,50%)] transition-colors disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-[hsl(220,10%,50%)] text-sm">Select a conversation to respond</p>
            </div>
          )}
        </div>
      )}
      {/* New Conversation Dialog */}
      <Dialog open={newConvoOpen} onOpenChange={setNewConvoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Support Message</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search planners…"
                value={orgSearch}
                onChange={(e) => setOrgSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="max-h-48 overflow-y-auto border rounded-md">
              {filteredOrgs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No planners found</p>
              ) : (
                filteredOrgs.map((org) => (
                  <button
                    key={org.id}
                    onClick={() => setPickedOrgId(org.id)}
                    className={`w-full text-left px-3 py-2.5 text-sm border-b last:border-b-0 transition-colors ${
                      pickedOrgId === org.id
                        ? "bg-accent/10 text-accent font-medium"
                        : "hover:bg-muted/50 text-foreground"
                    }`}
                  >
                    {org.name}
                    {existingOrgIds.has(org.id) && (
                      <span className="ml-2 text-[10px] text-muted-foreground">(existing)</span>
                    )}
                  </button>
                ))
              )}
            </div>
            {pickedOrgId && (
              <Textarea
                placeholder="Type your welcome message…"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                rows={3}
              />
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setNewConvoOpen(false)}>Cancel</Button>
              <Button
                size="sm"
                onClick={startConversation}
                disabled={!pickedOrgId || !newMessage.trim() || sendingNew}
                className="gap-1.5"
              >
                {sendingNew ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

/* ── Website Chats (guest/lead chat_messages) ── */
const WebsiteChatTab = () => {
  const isMobile = useIsMobile();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchConversations = useCallback(async () => {
    const { data: msgs } = await supabase
      .from("chat_messages")
      .select("client_id, content, created_at, read, sender_role")
      .order("created_at", { ascending: false });

    if (!msgs) { setLoadingConvos(false); return; }

    const clientIds = [...new Set(msgs.map((m) => m.client_id))];
    const { data: clients } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email")
      .in("id", clientIds);

    const clientMap = new Map((clients || []).map((c) => [c.id, c]));

    const convos: ChatConversation[] = clientIds
      .map((cid) => {
        const clientMsgs = msgs.filter((m) => m.client_id === cid);
        const client = clientMap.get(cid);
        if (!client) return null;
        return {
          client,
          lastMessage: clientMsgs[0]?.content || "",
          lastAt: clientMsgs[0]?.created_at || "",
          unreadCount: clientMsgs.filter((m) => !m.read && m.sender_role === "client").length,
        };
      })
      .filter(Boolean) as ChatConversation[];

    convos.sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());
    setConversations(convos);
    setLoadingConvos(false);
  }, []);

  const playNotificationSound = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1046, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      // Audio not supported
    }
  }, []);

  useEffect(() => {
    fetchConversations();
    const channel = supabase
      .channel("sa-website-chat-all")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        fetchConversations();
        if ((payload.new as ChatMessage).sender_role === "client") {
          playNotificationSound();
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchConversations, playNotificationSound]);

  const selectConversation = async (clientId: string) => {
    setSelectedClientId(clientId);
    setLoadingMsgs(true);
    const { data } = await supabase
      .from("chat_messages")
      .select("id, content, sender_role, created_at, read, read_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    setMessages(data || []);
    setLoadingMsgs(false);

    const now = new Date().toISOString();
    await supabase
      .from("chat_messages")
      .update({ read: true, read_at: now } as any)
      .eq("client_id", clientId)
      .eq("sender_role", "client")
      .eq("read", false);

    fetchConversations();
  };

  const deleteConversation = async (clientId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Delete this entire conversation?")) return;
    await supabase.from("chat_messages").delete().eq("client_id", clientId);
    if (selectedClientId === clientId) {
      setSelectedClientId(null);
      setMessages([]);
    }
    fetchConversations();
  };

  useEffect(() => {
    if (!selectedClientId) return;
    const channel = supabase
      .channel(`sa-chat-${selectedClientId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `client_id=eq.${selectedClientId}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as ChatMessage]);
          if ((payload.new as ChatMessage).sender_role === "client") {
            const now2 = new Date().toISOString();
            supabase.from("chat_messages").update({ read: true, read_at: now2 } as any).eq("id", (payload.new as ChatMessage).id).then();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedClientId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !selectedClientId) return;
    setSending(true);
    setInput("");
    await supabase.from("chat_messages").insert({
      client_id: selectedClientId,
      content: text,
      sender_role: "admin",
    });
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const selectedClient = conversations.find((c) => c.client.id === selectedClientId)?.client;
  const showList = !isMobile || !selectedClientId;
  const showChat = !isMobile || !!selectedClientId;
  const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <div className="flex bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden" style={{ height: "calc(100vh - 280px)" }}>
      {showList && (
        <div className={`${isMobile ? "w-full" : "w-80"} border-r border-[hsl(220,15%,20%)] flex flex-col`}>
          <div className="p-4 border-b border-[hsl(220,15%,20%)]">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-[hsl(150,60%,50%)]" /> Website Visitors
              {totalUnread > 0 && (
                <span className="bg-[hsl(150,60%,50%)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">
                  {totalUnread}
                </span>
              )}
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingConvos ? (
              <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[hsl(220,10%,50%)]" /></div>
            ) : conversations.length === 0 ? (
              <p className="text-[hsl(220,10%,50%)] text-sm text-center py-8">No website chats yet</p>
            ) : (
              conversations.map((convo) => (
                <button
                  key={convo.client.id}
                  onClick={() => selectConversation(convo.client.id)}
                  className={`w-full text-left px-4 py-3 border-b border-[hsl(220,15%,18%)] hover:bg-[hsl(220,15%,17%)] transition-colors ${
                    selectedClientId === convo.client.id ? "bg-[hsl(220,15%,17%)]" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">
                        {convo.client.first_name} {convo.client.last_name}
                      </p>
                      {convo.client.email && (
                        <p className="text-[10px] text-[hsl(220,10%,45%)] truncate">{convo.client.email}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {convo.unreadCount > 0 && (
                        <span className="bg-[hsl(150,60%,50%)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                          {convo.unreadCount}
                        </span>
                      )}
                      <button
                        onClick={(e) => deleteConversation(convo.client.id, e)}
                        className="text-[hsl(220,10%,40%)] hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[hsl(220,10%,50%)] truncate mt-1">{convo.lastMessage}</p>
                  <p className="text-[10px] text-[hsl(220,10%,40%)] mt-0.5">
                    {new Date(convo.lastAt).toLocaleDateString()} {new Date(convo.lastAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {showChat && (
        <div className="flex-1 flex flex-col">
          {selectedClientId ? (
            <>
              <div className="px-4 py-3 border-b border-[hsl(220,15%,20%)] flex items-center gap-3">
                {isMobile && (
                  <button onClick={() => { setSelectedClientId(null); setMessages([]); }} className="text-[hsl(220,10%,50%)] hover:text-white">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <div>
                  <p className="text-sm font-semibold text-white">
                    {selectedClient?.first_name} {selectedClient?.last_name}
                  </p>
                  {selectedClient?.email && (
                    <p className="text-xs text-[hsl(220,10%,50%)]">{selectedClient.email}</p>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMsgs ? (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[hsl(220,10%,50%)]" /></div>
                ) : (
                  messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] px-3 py-2 rounded-lg text-sm ${
                        msg.sender_role === "admin"
                          ? "bg-[hsl(210,100%,55%)] text-white"
                          : "bg-[hsl(220,15%,18%)] text-[hsl(220,10%,85%)]"
                      }`}>
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                        <div className={`flex items-center gap-0.5 mt-1 ${
                          msg.sender_role === "admin" ? "text-white/60 justify-end" : "text-[hsl(220,10%,50%)]"
                        }`}>
                          <span className="text-[10px]">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {msg.sender_role === "admin" && (
                            <ReadReceipt sent read={msg.read} readAt={msg.read_at} variant="dark" />
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={bottomRef} />
              </div>
              <div className="p-3 border-t border-[hsl(220,15%,20%)]">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a reply…"
                    className="flex-1 px-3 py-2 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
                  />
                  <button
                    onClick={sendMessage}
                    disabled={sending || !input.trim()}
                    className="px-3 py-2 bg-[hsl(210,100%,55%)] text-white rounded-lg hover:bg-[hsl(210,100%,50%)] transition-colors disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-[hsl(220,10%,50%)] text-sm">Select a conversation to chat</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ── Main Page ── */
const SuperAdminSupport = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const requestedTab = searchParams.get("tab") === "support" ? "support" : "website";
  const requestedOrgId = searchParams.get("org");
  const [tab, setTab] = useState<"website" | "support">(requestedTab);
  const [unreadWebsite, setUnreadWebsite] = useState(0);
  const [unreadSupport, setUnreadSupport] = useState(0);

  useEffect(() => {
    setTab(requestedTab);
  }, [requestedTab]);

  useEffect(() => {
    const fetchCounts = async () => {
      const [{ count: chatCount }, { count: supportCount }] = await Promise.all([
        supabase.from("chat_messages").select("*", { count: "exact", head: true }).eq("read", false).eq("sender_role", "client"),
        supabase.from("support_messages").select("*", { count: "exact", head: true }).eq("read", false).eq("sender_role", "admin"),
      ]);
      setUnreadWebsite(chatCount ?? 0);
      setUnreadSupport(supportCount ?? 0);
    };
    fetchCounts();
    const ch1 = supabase.channel("sa-tab-unread-chat")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchCounts())
      .subscribe();
    const ch2 = supabase.channel("sa-tab-unread-support")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, () => fetchCounts())
      .subscribe();
    return () => { supabase.removeChannel(ch1); supabase.removeChannel(ch2); };
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-semibold text-white mb-1">Messages</h1>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-4">Website live chat & planner support</p>

      <div className="flex gap-1 bg-[hsl(220,15%,15%)] p-1 rounded-lg mb-4 w-fit">
        <button
          onClick={() => setTab("website")}
          className={`px-4 py-2 text-xs rounded font-medium transition-colors flex items-center gap-2 ${
            tab === "website"
              ? "bg-[hsl(150,60%,50%)] text-white"
              : "text-[hsl(220,10%,55%)] hover:text-white"
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" /> Website Chats
          {unreadWebsite > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white/20 text-white text-[10px] font-bold flex items-center justify-center">
              {unreadWebsite > 99 ? "99+" : unreadWebsite}
            </span>
          )}
        </button>
        <button
          onClick={() => setTab("support")}
          className={`px-4 py-2 text-xs rounded font-medium transition-colors flex items-center gap-2 ${
            tab === "support"
              ? "bg-[hsl(210,100%,55%)] text-white"
              : "text-[hsl(220,10%,55%)] hover:text-white"
          }`}
        >
          <Headphones className="w-3.5 h-3.5" /> Planner Support
          {unreadSupport > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unreadSupport > 99 ? "99+" : unreadSupport}
            </span>
          )}
        </button>
      </div>

      {tab === "website" ? <WebsiteChatTab /> : <SupportTab initialOrgId={requestedOrgId} />}
    </div>
  );
};

export default SuperAdminSupport;
