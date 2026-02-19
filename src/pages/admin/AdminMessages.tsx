import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Send, Loader2, MessageCircle, Trash2, ArrowLeft } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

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
}

interface Conversation {
  client: Client;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
}

const AdminMessages = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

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
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        () => { fetchConversations(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchConversations]);

  const selectConversation = async (clientId: string) => {
    setSelectedClientId(clientId);
    setLoadingMsgs(true);
    const { data } = await supabase
      .from("chat_messages")
      .select("id, content, sender_role, created_at, read")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    setMessages(data || []);
    setLoadingMsgs(false);

    await supabase
      .from("chat_messages")
      .update({ read: true })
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
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `client_id=eq.${selectedClientId}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as Message]);
          supabase
            .from("chat_messages")
            .update({ read: true })
            .eq("id", (payload.new as Message).id)
            .then();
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
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const selectedClient = conversations.find((c) => c.client.id === selectedClientId)?.client;

  // On mobile: show either conversation list OR chat, not both
  const showList = !isMobile || !selectedClientId;
  const showChat = !isMobile || !!selectedClientId;

  const conversationList = (
    <div className={`${isMobile ? "w-full" : "w-80"} border-r border-border flex flex-col`}>
      <div className="p-4 border-b border-border">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <MessageCircle className="w-4 h-4 text-accent" />
          </span>
          Messages
        </h2>
      </div>
      <div className="flex-1 overflow-y-auto">
        {loadingConvos ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : conversations.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-8 font-sans">No conversations yet</p>
        ) : (
          conversations.map((convo) => (
            <button
              key={convo.client.id}
              onClick={() => selectConversation(convo.client.id)}
              className={`w-full text-left px-4 py-3 border-b border-border hover:bg-muted/50 transition-colors ${
                selectedClientId === convo.client.id ? "bg-muted" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-sans font-medium text-foreground truncate">
                  {convo.client.first_name} {convo.client.last_name}
                </p>
                <div className="flex items-center gap-1.5">
                  {convo.unreadCount > 0 && (
                    <span className="bg-accent text-accent-foreground text-[10px] font-sans font-bold px-1.5 py-0.5 rounded-full">
                      {convo.unreadCount}
                    </span>
                  )}
                  <button onClick={(e) => deleteConversation(convo.client.id, e)} className="text-muted-foreground hover:text-destructive transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground truncate mt-0.5 font-sans">{convo.lastMessage}</p>
              <p className="text-[10px] text-muted-foreground/60 mt-0.5 font-sans">
                {new Date(convo.lastAt).toLocaleDateString()} {new Date(convo.lastAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
            </button>
          ))
        )}
      </div>
    </div>
  );

  const chatArea = (
    <div className="flex-1 flex flex-col">
      {selectedClientId ? (
        <>
          <div className="px-4 py-3 border-b border-border flex items-center gap-3">
            {isMobile && (
              <button onClick={goBack} className="text-muted-foreground hover:text-foreground transition-colors">
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <p className="text-sm font-sans font-semibold text-foreground">
                {selectedClient?.first_name} {selectedClient?.last_name}
              </p>
              {selectedClient?.email && (
                <p className="text-xs text-muted-foreground font-sans">{selectedClient.email}</p>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {loadingMsgs ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans ${
                      msg.sender_role === "admin"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {msg.content}
                    <div
                      className={`text-[10px] mt-1 ${
                        msg.sender_role === "admin" ? "text-primary-foreground/60" : "text-muted-foreground"
                      }`}
                    >
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
          <div className="p-3 border-t border-border">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a reply…"
                className="flex-1 px-3 py-2 border border-border rounded-sm text-sm font-sans bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <button
                onClick={sendMessage}
                disabled={sending || !input.trim()}
                className="px-3 py-2 bg-primary text-primary-foreground rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground text-sm font-sans">Select a conversation to view messages</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="h-[calc(100vh-10rem)] sm:h-[calc(100vh-6rem)] flex bg-background border border-border rounded-sm overflow-hidden">
      {showList && conversationList}
      {showChat && chatArea}
    </div>
  );
};

export default AdminMessages;
