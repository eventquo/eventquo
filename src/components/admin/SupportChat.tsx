import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2, Headphones } from "lucide-react";

interface SupportMessage {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
  read: boolean;
}

const SupportChat = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const getOrgId = async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user?.id ?? "")
        .eq("role", "admin")
        .maybeSingle();
      if (data?.org_id) setOrgId(data.org_id);
    };
    if (user) getOrgId();
  }, [user]);

  const fetchMessages = useCallback(async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("support_messages")
      .select("id, content, sender_role, created_at, read")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true });
    setMessages((data as SupportMessage[]) || []);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    if (!orgId) return;
    fetchMessages();

    // Mark messages from super_admin as read
    supabase
      .from("support_messages")
      .update({ read: true })
      .eq("org_id", orgId)
      .eq("sender_role", "super_admin")
      .eq("read", false)
      .then();

    const channel = supabase
      .channel(`support-${orgId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages", filter: `org_id=eq.${orgId}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as SupportMessage]);
          if ((payload.new as SupportMessage).sender_role === "super_admin") {
            supabase.from("support_messages").update({ read: true }).eq("id", (payload.new as SupportMessage).id).then();
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orgId, fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !orgId || !user) return;
    setSending(true);
    setInput("");
    await supabase.from("support_messages").insert({
      org_id: orgId,
      sender_id: user.id,
      sender_role: "admin",
      content: text,
    });
    setSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-200px)] bg-background border border-border rounded-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-3">
        <div className="w-8 h-8 rounded-sm bg-accent/10 flex items-center justify-center">
          <Headphones className="w-4 h-4 text-accent" />
        </div>
        <div>
          <p className="text-sm font-sans font-semibold text-foreground">Platform Support</p>
          <p className="text-xs text-muted-foreground">Chat with the Itinerary Assistant team</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Headphones className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground font-sans">No messages yet. Send a message to get help from the platform team.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.sender_role === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans ${
                msg.sender_role === "admin"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground"
              }`}>
                {msg.content}
                <div className={`text-[10px] mt-1 ${
                  msg.sender_role === "admin" ? "text-primary-foreground/60" : "text-muted-foreground"
                }`}>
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

export default SupportChat;
