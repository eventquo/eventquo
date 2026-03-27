import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useClientPortal } from "@/hooks/useClientPortal";
import { Send, Loader2, MessageCircle } from "lucide-react";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";

interface Message {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  read: boolean;
  read_at: string | null;
}

const ClientMessages = () => {
  const { user } = useAuth();
  const { clientId, isPreview, loading: ctxLoading } = useClientPortal();
  const [clientName, setClientName] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: clientId ? `client-chat-${clientId}` : "",
    userId: user?.id,
    userName: clientName || "Client",
  });

  useEffect(() => {
    if (ctxLoading) return;
    if (!clientId) { setLoading(false); return; }
    supabase
      .from("clients")
      .select("first_name")
      .eq("id", clientId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setClientName(data.first_name || "");
      });
  }, [clientId, ctxLoading]);

  const fetchMessages = useCallback(async () => {
    if (!clientId) return;
    const { data } = await supabase
      .from("chat_messages")
      .select("id, content, sender_role, created_at, read, read_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    if (data) setMessages(data as Message[]);
    setLoading(false);
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    fetchMessages();

    const channel = supabase
      .channel(`client-chat-${clientId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_messages",
          filter: `client_id=eq.${clientId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setMessages((prev) => [...prev, payload.new as Message]);
          } else if (payload.eventType === "UPDATE") {
            setMessages((prev) =>
              prev.map((m) => (m.id === (payload.new as Message).id ? { ...m, ...(payload.new as Message) } : m))
            );
          }
        }
      )
      .subscribe();

    if (!isPreview) {
      const now = new Date().toISOString();
      supabase
        .from("chat_messages")
        .update({ read: true, read_at: now } as any)
        .eq("client_id", clientId)
        .eq("sender_role", "admin")
        .eq("read", false)
        .then();
    }

    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId, fetchMessages, isPreview]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const sendMessage = async () => {
    if (isPreview) return;
    const text = input.trim();
    if (!text || !clientId) return;
    setSending(true);
    setInput("");
    stopTyping();
    await supabase.from("chat_messages").insert({
      client_id: clientId,
      content: text,
      sender_role: "client",
    });
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    if (e.target.value.trim()) sendTyping();
  };

  if (loading || ctxLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!clientId) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        No messaging available. Please contact your planner directly.
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden flex flex-col" style={{ height: "calc(100vh - 240px)", minHeight: "400px" }}>
        <div className="px-5 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <MessageCircle className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-sans font-semibold text-foreground">Your Planner</p>
              <p className="text-xs text-muted-foreground">Send a message and we'll reply as soon as possible</p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex justify-start">
            <div className="max-w-[75%] px-4 py-2.5 rounded-2xl rounded-bl-md text-sm bg-muted text-foreground">
              Hello{clientName ? ` ${clientName}` : ""}! 👋 How can we help you today?
            </div>
          </div>
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender_role === "client" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[75%] px-4 py-2.5 text-sm ${
                  msg.sender_role === "client"
                    ? "bg-primary text-primary-foreground rounded-2xl rounded-br-md"
                    : "bg-muted text-foreground rounded-2xl rounded-bl-md"
                }`}
              >
                {msg.content}
                <div
                  className={`flex items-center gap-0.5 mt-1 ${
                    msg.sender_role === "client"
                      ? "text-primary-foreground/60 justify-end"
                      : "text-muted-foreground"
                  }`}
                >
                  <span className="text-[10px]">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {msg.sender_role === "client" && (
                    <ReadReceipt sent read={msg.read} readAt={msg.read_at} />
                  )}
                </div>
              </div>
            </div>
          ))}
          <TypingIndicator typingUsers={typingUsers} />
          <div ref={bottomRef} />
        </div>

        <div className="p-3 border-t border-border">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={isPreview ? "Messaging disabled in preview" : "Type a message…"}
              disabled={isPreview}
              className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-50"
            />
            <button
              onClick={sendMessage}
              disabled={sending || !input.trim() || isPreview}
              className="px-3.5 py-2.5 bg-primary text-primary-foreground rounded-xl hover:opacity-90 transition-all disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClientMessages;
