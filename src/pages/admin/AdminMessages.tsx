import { useEffect, useState, useRef, useCallback } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2, MessageSquareText, Trash2, ArrowLeft, LifeBuoy, Settings } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SupportChat from "@/components/admin/SupportChat";
import WidgetConfigurator from "@/components/admin/WidgetConfigurator";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface Message {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  read: boolean;
  read_at: string | null;
}

interface Conversation {
  client: Client;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
}

const ClientChat = () => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: selectedClientId ? `client-chat-${selectedClientId}` : "",
    userId: user?.id,
    userName: "Planner",
  });

  const fetchConversations = useCallback(async () => {
    const { data: msgs } = await supabase
      .from("chat_messages")
      .select("client_id, content, created_at, read, sender_role")
      .neq("sender_role", "system")
      .order("created_at", { ascending: false });


    if (!msgs) { setLoadingConvos(false); return; }

    const clientIds = [...new Set(msgs.map((m) => m.client_id))];
    const { data: clients } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email")
      .in("id", clientIds);

    const clientMap = new Map((clients || []).map((c) => [c.id, c]));

    const convos: Conversation[] = clientIds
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
      .filter(Boolean) as Conversation[];

    convos.sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());
    setConversations(convos);
    setLoadingConvos(false);
  }, []);

  useEffect(() => {
    fetchConversations();
    const channel = supabase
      .channel("admin-chat-all")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchConversations())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchConversations]);

  const selectConversation = async (clientId: string) => {
    setSelectedClientId(clientId);
    setLoadingMsgs(true);
    const { data } = await supabase
      .from("chat_messages")
      .select("id, content, sender_role, created_at, read, read_at")
      .eq("client_id", clientId)
      .neq("sender_role", "system")
      .order("created_at", { ascending: true });

    setMessages((data as Message[]) || []);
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

  const goBack = () => {
    setSelectedClientId(null);
    setMessages([]);
  };

  useEffect(() => {
    if (!selectedClientId) return;
    const channel = supabase
      .channel(`admin-chat-${selectedClientId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages", filter: `client_id=eq.${selectedClientId}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setMessages((prev) => [...prev, payload.new as Message]);
            const now = new Date().toISOString();
            supabase.from("chat_messages").update({ read: true, read_at: now } as any).eq("id", (payload.new as Message).id).then();
          } else if (payload.eventType === "UPDATE") {
            // Update read status for our sent messages
            setMessages((prev) =>
              prev.map((m) => (m.id === (payload.new as Message).id ? { ...m, ...(payload.new as Message) } : m))
            );
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [selectedClientId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !selectedClientId) return;
    setSending(true);
    setInput("");
    stopTyping();
    await supabase.from("chat_messages").insert({
      client_id: selectedClientId,
      content: text,
      sender_role: "admin",
    });
    // Notify guest via email
    fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}` },
        body: JSON.stringify({ action: "notify_guest", client_id: selectedClientId, content: text }),
      }
    ).catch(() => {});
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    if (e.target.value.trim()) sendTyping();
  };

  const selectedClient = conversations.find((c) => c.client.id === selectedClientId)?.client;
  const showList = !isMobile || !selectedClientId;
  const showChat = !isMobile || !!selectedClientId;

  return (
    <div className="h-full flex overflow-hidden rounded-xl border bg-card">
      {showList && (
        <div className={`${isMobile ? "w-full" : "w-80"} border-r flex flex-col`}>
          <div className="px-4 py-3 border-b">
            <h2 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
                <MessageSquareText className="w-4 h-4 text-primary" />
              </span>
              Client Messages
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingConvos ? (
              <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : conversations.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-8">No conversations yet</p>
            ) : (
              conversations.map((convo) => (
                <button
                  key={convo.client.id}
                  onClick={() => selectConversation(convo.client.id)}
                  className={`w-full text-left px-4 py-3 border-b hover:bg-muted/50 transition-colors ${
                    selectedClientId === convo.client.id ? "bg-muted" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground truncate">
                      {convo.client.first_name} {convo.client.last_name}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {convo.unreadCount > 0 && (
                        <span className="bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                          {convo.unreadCount}
                        </span>
                      )}
                      <button onClick={(e) => deleteConversation(convo.client.id, e)} className="text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{convo.lastMessage}</p>
                  <p className="text-[10px] text-muted-foreground/60 mt-0.5">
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
              <div className="px-4 py-3 border-b flex items-center gap-3">
                {isMobile && (
                  <button onClick={goBack} className="text-muted-foreground hover:text-foreground transition-colors">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {selectedClient?.first_name} {selectedClient?.last_name}
                  </p>
                  {selectedClient?.email && <p className="text-xs text-muted-foreground">{selectedClient.email}</p>}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingMsgs ? (
                  <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                ) : (
                  messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] px-3 py-2 rounded-xl text-sm ${
                        msg.sender_role === "admin" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                      }`}>
                        {msg.content}
                        <div className={`flex items-center gap-0.5 mt-1 ${msg.sender_role === "admin" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground"}`}>
                          <span className="text-[10px]">
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {msg.sender_role === "admin" && (
                            <ReadReceipt sent read={msg.read} readAt={msg.read_at} />
                          )}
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
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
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
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-muted-foreground text-sm">Select a conversation to view messages</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const AdminMessages = () => {
  const [unreadClients, setUnreadClients] = useState(0);
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [msgOrgId, setMsgOrgId] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrg = async () => {
      const { data } = await supabase.rpc("get_user_org_id");
      if (data) setMsgOrgId(data);
    };
    fetchOrg();
  }, []);

  useEffect(() => {
    if (!msgOrgId) return;
    const fetchCounts = async () => {
      const [{ count: clientCount }, { count: supportCount }] = await Promise.all([
        supabase.from("chat_messages").select("*", { count: "exact", head: true }).eq("read", false).eq("sender_role", "client"),
        supabase.from("support_messages").select("*", { count: "exact", head: true }).eq("read", false).eq("sender_role", "super_admin").eq("org_id", msgOrgId),
      ]);
      setUnreadClients(clientCount ?? 0);
      setUnreadSupport(supportCount ?? 0);
    };
    fetchCounts();
    const ch1 = supabase.channel("admin-msg-unread-clients")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchCounts())
      .subscribe();
    const ch2 = supabase.channel("admin-msg-unread-support")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, () => fetchCounts())
      .subscribe();
    return () => { supabase.removeChannel(ch1); supabase.removeChannel(ch2); };
  }, [msgOrgId]);

  return (
    <UpgradeGate minTier="package_two" featureName="Messages & Chat">
    <div className="h-full flex flex-col -mx-3 sm:-mx-6 lg:-mx-8 -mb-3 sm:-mb-6 lg:-mb-8">
      <div className="px-3 sm:px-6 lg:px-8">
        <AdminPageHeader title="Your Messages List" icon={MessageSquareText} />
      </div>

      <Tabs defaultValue="clients" className="flex-1 flex flex-col min-h-0 px-3 sm:px-6 lg:px-8">
        <TabsList className="w-full justify-start bg-muted/50 border rounded-lg mb-4 shrink-0">
          <TabsTrigger value="clients" className="flex items-center gap-2 text-sm">
            <MessageSquareText className="w-4 h-4" /> Client Chat
            {unreadClients > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                {unreadClients > 99 ? "99+" : unreadClients}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="support" className="flex items-center gap-2 text-sm">
            <LifeBuoy className="w-4 h-4" /> Support
            {unreadSupport > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
                {unreadSupport > 99 ? "99+" : unreadSupport}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="widget" className="hidden sm:flex items-center gap-2 text-sm">
            <Settings className="w-4 h-4" /> Chat Widget
          </TabsTrigger>
        </TabsList>
        <TabsContent value="clients" className="flex-1 mt-0 min-h-0">
          <ClientChat />
        </TabsContent>
        <TabsContent value="support" className="flex-1 mt-0 min-h-0">
          <SupportChat />
        </TabsContent>
        <TabsContent value="widget" className="mt-0 pb-6">
          <WidgetConfigurator />
        </TabsContent>
      </Tabs>
    </div>
    </UpgradeGate>
  );
};

export default AdminMessages;
