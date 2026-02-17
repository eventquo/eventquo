import { useState, useEffect, useRef } from "react";
import { MessageCircle, X, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface ChatMessage {
  id: string;
  content: string;
  sender_role: string;
  created_at: string;
}

const GUEST_CLIENT_KEY = "chat-guest-client-id";

const ChatBubble = () => {
  const { user, role } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [clientId, setClientId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadForm, setLeadForm] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [submittingLead, setSubmittingLead] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const isGuest = !user;
  const isClient = user && role === "client";

  // Resolve client ID for logged-in clients
  useEffect(() => {
    if (!isClient) return;
    const fetchClientId = async () => {
      const { data } = await supabase.rpc("get_client_id_for_user");
      if (data) setClientId(data);
    };
    fetchClientId();
  }, [user, role, isClient]);

  // Restore guest client ID from localStorage
  useEffect(() => {
    if (isGuest) {
      const stored = localStorage.getItem(GUEST_CLIENT_KEY);
      if (stored) setClientId(stored);
    }
  }, [isGuest]);

  // Fetch messages & subscribe for logged-in clients
  useEffect(() => {
    if (!isClient || !clientId) return;

    const fetchMessages = async () => {
      const { data } = await supabase
        .from("chat_messages")
        .select("id, content, sender_role, created_at")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true });
      if (data) setMessages(data);
    };
    fetchMessages();

    supabase
      .from("chat_messages")
      .update({ read: true })
      .eq("client_id", clientId)
      .eq("sender_role", "admin")
      .eq("read", false)
      .then();

    const channel = supabase
      .channel("chat-client")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `client_id=eq.${clientId}` },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as ChatMessage]);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [clientId, isClient]);

  // Fetch messages for guest via edge function
  useEffect(() => {
    if (!isGuest || !clientId) return;

    const fetchMessages = async () => {
      const { data } = await supabase.functions.invoke("chat-lead", {
        body: { action: "get_messages", client_id: clientId },
      });
      if (data?.messages) setMessages(data.messages);
    };
    fetchMessages();

    // Poll for new messages every 5s for guests (no realtime without auth)
    const interval = setInterval(fetchMessages, 5000);
    return () => clearInterval(interval);
  }, [clientId, isGuest]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  // Don't show for admins
  if (user && role === "admin") return null;

  const handleOpenChat = () => {
    if (isGuest && !clientId) {
      setShowLeadForm(true);
    }
    setOpen(!open);
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLead(true);

    const { data, error } = await supabase.functions.invoke("chat-lead", {
      body: { action: "create_lead", ...leadForm },
    });

    if (data?.client_id) {
      setClientId(data.client_id);
      localStorage.setItem(GUEST_CLIENT_KEY, data.client_id);
      setShowLeadForm(false);
    }
    setSubmittingLead(false);
  };

  const send = async () => {
    if (!input.trim() || !clientId || sending) return;
    setSending(true);

    if (isClient) {
      await supabase.from("chat_messages").insert({
        client_id: clientId,
        sender_role: "client",
        content: input.trim(),
      });
    } else {
      // Guest: use edge function
      const optimistic: ChatMessage = {
        id: crypto.randomUUID(),
        content: input.trim(),
        sender_role: "client",
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);

      await supabase.functions.invoke("chat-lead", {
        body: { action: "send_message", client_id: clientId, content: input.trim() },
      });
    }

    setInput("");
    setSending(false);
  };

  const inputClasses =
    "w-full px-4 py-3 bg-muted border border-border rounded-sm text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent";

  return (
    <>
      <button
        onClick={handleOpenChat}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Chat with us"
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-80 sm:w-96 h-[28rem] bg-background border border-border rounded-lg shadow-xl flex flex-col overflow-hidden">
          <div className="bg-primary text-primary-foreground px-4 py-3 text-sm font-sans font-semibold tracking-wide">
            Chat with Your Planner
          </div>

          {showLeadForm && !clientId ? (
            <form onSubmit={handleLeadSubmit} className="flex-1 p-4 space-y-3 overflow-y-auto">
              <p className="text-sm text-muted-foreground font-sans">
                Enter your details to start chatting with our team.
              </p>
              <input
                type="text"
                placeholder="First Name"
                required
                value={leadForm.first_name}
                onChange={(e) => setLeadForm({ ...leadForm, first_name: e.target.value })}
                className={inputClasses}
              />
              <input
                type="text"
                placeholder="Last Name"
                required
                value={leadForm.last_name}
                onChange={(e) => setLeadForm({ ...leadForm, last_name: e.target.value })}
                className={inputClasses}
              />
              <input
                type="email"
                placeholder="Email Address"
                required
                value={leadForm.email}
                onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                className={inputClasses}
              />
              <div>
                <input
                  type="tel"
                  placeholder="Phone Number"
                  required
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                  className={inputClasses}
                />
                <p className="text-muted-foreground text-[10px] font-sans mt-1.5">
                  By providing your phone number, you consent to receiving SMS updates.
                </p>
              </div>
              <button
                type="submit"
                disabled={submittingLead}
                className="w-full py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {submittingLead ? "Starting…" : "Start Chat"}
              </button>
            </form>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center mt-8">
                    Send a message — we'll reply here!
                  </p>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.sender_role === "client" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans ${
                        m.sender_role === "client"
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
              <div className="border-t border-border p-3 flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Type a message…"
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
      )}
    </>
  );
};

export default ChatBubble;
