import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2 } from "lucide-react";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import TypingIndicator from "@/components/chat/TypingIndicator";
import ReadReceipt from "@/components/chat/ReadReceipt";

interface Message {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  read?: boolean;
  read_at?: string | null;
}

interface ChatWindowProps {
  clientId: string;
  isGuest: boolean;
  clientName?: string;
  /** Called the first time a visitor actually sends something, so no conversation
   *  is created just by opening the chat. Returns the new client id. */
  onStartSession?: () => Promise<string | null>;
}

const ChatWindow = ({ clientId, isGuest, clientName, onStartSession }: ChatWindowProps) => {
  const { user } = useAuth();
  const [activeId, setActiveId] = useState(clientId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(!!clientId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    if (clientId) setActiveId(clientId);
  }, [clientId]);

  const { typingUsers, sendTyping, stopTyping } = useTypingIndicator({
    channelName: activeId ? `client-chat-${activeId}` : "",
    userId: isGuest ? `guest-${activeId}` : user?.id,
    userName: clientName || "Guest",
  });

  const fetchMessages = useCallback(async () => {
    if (!activeId) return;
    if (isGuest) {
      try {
        const sessionToken = sessionStorage.getItem("guest_chat_session_token") || "";
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
            body: JSON.stringify({ action: "get_messages", client_id: activeId, session_token: sessionToken }),
          }
        );
        const data = await res.json();
        if (data.messages) setMessages(data.messages);
      } catch (err) {
        console.error("[ChatWindow] get_messages error:", err);
      }
    } else {
      const { data } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at, read, read_at")
        .eq("client_id", activeId)
        .neq("sender_role", "system")
        .order("created_at", { ascending: true });
      if (data) setMessages(data as Message[]);
    }
    setLoading(false);
  }, [activeId, isGuest]);

  useEffect(() => {
    if (!activeId) {
      setLoading(false);
      return;
    }
    fetchMessages();

    if (isGuest) {
      pollRef.current = setInterval(fetchMessages, 4000);
      return () => clearInterval(pollRef.current);
    } else {
      const channel = supabase
        .channel(`chat-${activeId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "chat_messages",
            filter: `client_id=eq.${activeId}`,
          },
          (payload) => {
            if (payload.eventType === "INSERT") {
              if ((payload.new as Message).sender_role === "system") return;
              setMessages((prev) => [...prev, payload.new as Message]);
            } else if (payload.eventType === "UPDATE") {
              setMessages((prev) =>
                prev.map((m) => (m.id === (payload.new as Message).id ? { ...m, ...(payload.new as Message) } : m))
              );
            }
          }
        )
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [activeId, isGuest, fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text) return;
    setSending(true);
    setInput("");
    stopTyping();

    let targetId = activeId;
    if (!targetId && onStartSession) {
      const newId = await onStartSession();
      if (!newId) {
        setSending(false);
        setInput(text);
        return;
      }
      targetId = newId;
      setActiveId(newId);
    }

    if (!targetId) {
      setSending(false);
      return;
    }

    if (isGuest) {
      try {
        const sessionToken = sessionStorage.getItem("guest_chat_session_token") || "";
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
            body: JSON.stringify({ action: "send_message", client_id: targetId, content: text, session_token: sessionToken }),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.error("[ChatWindow] send_message failed:", res.status, err);
        }
        await fetchMessages();
      } catch (err) {
        console.error("[ChatWindow] send_message error:", err);
      }
    } else {
      await supabase.from("chat_messages").insert({
        client_id: targetId,
        content: text,
        sender_role: "client",
      });
      fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/guest-chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
          body: JSON.stringify({ action: "notify_admin", client_id: targetId, content: text }),
        }
      ).catch(() => {});
    }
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

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="flex justify-start">
              <div className="max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans bg-muted text-foreground">
                Hello{clientName ? ` ${clientName}` : ""}! 👋 How can we help you today?
              </div>
            </div>
            {messages
              .filter((msg) => msg.sender_role !== "system")
              .map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender_role === "client" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans ${
                    msg.sender_role === "client"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {msg.content}
                  <div
                    className={`flex items-center gap-0.5 mt-1 ${
                      msg.sender_role === "client" ? "text-primary-foreground/60 justify-end" : "text-muted-foreground"
                    }`}
                  >
                    <span className="text-[10px]">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {msg.sender_role === "client" && msg.read !== undefined && (
                      <ReadReceipt sent read={!!msg.read} readAt={msg.read_at} />
                    )}
                  </div>
                </div>
              </div>
            ))}
            <TypingIndicator typingUsers={typingUsers} />
          </>
        )}
        <div ref={bottomRef} />
      </div>
      <div className="p-3 border-t border-border">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Type a message…"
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
    </div>
  );
};

export default ChatWindow;
