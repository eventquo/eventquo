import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, MessageCircle } from "lucide-react";

interface Client {
  id: string;
  first_name: string;
  last_name: string;
}

interface ChatMessage {
  id: string;
  client_id: string;
  sender_role: string;
  content: string;
  read: boolean;
  created_at: string;
}

const AdminChat = () => {
  const { user } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedClient, setSelectedClient] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  // Fetch clients that have chat messages
  useEffect(() => {
    const fetch = async () => {
      const { data: msgs } = await supabase
        .from("chat_messages")
        .select("client_id, read, sender_role")
        .order("created_at", { ascending: false });

      if (!msgs) return;

      const clientIds = [...new Set(msgs.map((m) => m.client_id))];
      if (clientIds.length === 0) return;

      const { data: clientData } = await supabase
        .from("clients")
        .select("id, first_name, last_name")
        .in("id", clientIds);

      if (clientData) setClients(clientData);

      // Build unread counts
      const umap: Record<string, number> = {};
      for (const m of msgs) {
        if (m.sender_role === "client" && !m.read) {
          umap[m.client_id] = (umap[m.client_id] || 0) + 1;
        }
      }
      setUnreadMap(umap);
    };
    fetch();
  }, []);

  // Fetch messages for selected client
  useEffect(() => {
    if (!selectedClient) return;

    const fetchMsgs = async () => {
      const { data } = await supabase
        .from("chat_messages")
        .select("*")
        .eq("client_id", selectedClient)
        .order("created_at", { ascending: true });
      if (data) setMessages(data);

      // Mark client messages as read
      await supabase
        .from("chat_messages")
        .update({ read: true })
        .eq("client_id", selectedClient)
        .eq("sender_role", "client")
        .eq("read", false);

      setUnreadMap((prev) => ({ ...prev, [selectedClient]: 0 }));
    };
    fetchMsgs();

    const channel = supabase
      .channel("chat-admin-" + selectedClient)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `client_id=eq.${selectedClient}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as ChatMessage]);
          // Auto-mark as read since admin is viewing
          if ((payload.new as ChatMessage).sender_role === "client") {
            supabase
              .from("chat_messages")
              .update({ read: true })
              .eq("id", (payload.new as ChatMessage).id)
              .then();
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedClient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || !selectedClient || sending) return;
    setSending(true);
    await supabase.from("chat_messages").insert({
      client_id: selectedClient,
      sender_role: "admin",
      content: input.trim(),
    });
    setInput("");
    setSending(false);
  };

  const selectedClientObj = clients.find((c) => c.id === selectedClient);

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">Messages</h1>

      <div className="flex bg-background border border-border rounded-sm overflow-hidden" style={{ height: "calc(100vh - 12rem)" }}>
        {/* Client list */}
        <div className="w-64 border-r border-border flex-shrink-0 overflow-y-auto">
          {clients.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">No conversations yet.</p>
          )}
          {clients.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedClient(c.id)}
              className={`w-full text-left px-4 py-3 border-b border-border hover:bg-muted/50 transition-colors flex items-center justify-between ${
                selectedClient === c.id ? "bg-muted" : ""
              }`}
            >
              <span className="text-sm font-sans font-medium text-foreground">
                {c.first_name} {c.last_name}
              </span>
              {(unreadMap[c.id] || 0) > 0 && (
                <span className="w-5 h-5 bg-accent text-accent-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadMap[c.id]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col">
          {!selectedClient ? (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
              <MessageCircle className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">Select a conversation</p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3 border-b border-border">
                <p className="text-sm font-sans font-semibold text-foreground">
                  {selectedClientObj?.first_name} {selectedClientObj?.last_name}
                </p>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {messages.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center mt-8">No messages yet.</p>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[70%] px-3 py-2 rounded-lg text-sm font-sans ${
                        m.sender_role === "admin"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground"
                      }`}
                    >
                      {m.content}
                      <p className="text-[10px] opacity-60 mt-1">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <div className="border-t border-border p-4 flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Type a reply…"
                  className="flex-1 bg-muted rounded-md px-3 py-2 text-sm font-sans text-foreground placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-accent"
                />
                <button
                  onClick={send}
                  disabled={!input.trim() || sending}
                  className="w-9 h-9 rounded-md bg-accent text-accent-foreground flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminChat;
