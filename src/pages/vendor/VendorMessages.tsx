import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2, MessageCircle } from "lucide-react";

interface Message {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
}

const VendorMessages = () => {
  const { user } = useAuth();
  const [clientId, setClientId] = useState<string | null>(null);
  const [vendorName, setVendorName] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Get vendor's linked client record (vendors use chat_messages via a client_id)
  // For now, vendors may not have a client record — show a placeholder
  useEffect(() => {
    if (!user) return;
    // Check if this vendor has a clients record (some vendors may also be contacts)
    supabase
      .from("clients")
      .select("id, first_name")
      .eq("user_id", user.id)
      .limit(1)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setClientId(data[0].id);
          setVendorName(data[0].first_name || "");
        } else {
          setLoading(false);
        }
      });
  }, [user]);

  const fetchMessages = useCallback(async () => {
    if (!clientId) return;
    const { data } = await supabase
      .from("chat_messages")
      .select("id, content, sender_role, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    if (data) setMessages(data);
    setLoading(false);
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    fetchMessages();

    const channel = supabase
      .channel(`vendor-chat-${clientId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `client_id=eq.${clientId}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as Message]);
        }
      )
      .subscribe();

    supabase
      .from("chat_messages")
      .update({ read: true })
      .eq("client_id", clientId)
      .eq("sender_role", "admin")
      .eq("read", false)
      .then();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId, fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !clientId) return;
    setSending(true);
    setInput("");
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

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!clientId) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        Messaging is not yet available for your account. Please contact your planner directly.
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-card border border-border rounded-lg shadow-sm overflow-hidden flex flex-col" style={{ height: "calc(100vh - 240px)", minHeight: "400px" }}>
        {/* Header */}
        <div className="px-5 py-4 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
              <MessageCircle className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Your Planner</p>
              <p className="text-xs text-muted-foreground">Send a message and we'll reply as soon as possible</p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex justify-start">
            <div className="max-w-[75%] px-3 py-2 rounded-lg text-sm bg-muted text-foreground">
              Hello{vendorName ? ` ${vendorName}` : ""}! 👋 How can we help you today?
            </div>
          </div>
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender_role === "client" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[75%] px-3 py-2 rounded-lg text-sm ${
                  msg.sender_role === "client"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}
              >
                {msg.content}
                <div
                  className={`text-[10px] mt-1 ${
                    msg.sender_role === "client"
                      ? "text-primary-foreground/60"
                      : "text-muted-foreground"
                  }`}
                >
                  {new Date(msg.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="p-3 border-t border-border">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message…"
              className="flex-1 px-3 py-2 border border-border rounded-md text-sm bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              onClick={sendMessage}
              disabled={sending || !input.trim()}
              className="px-3 py-2 bg-primary text-primary-foreground rounded-md hover:opacity-90 transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VendorMessages;
