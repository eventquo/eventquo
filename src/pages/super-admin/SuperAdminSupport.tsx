import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2, Headphones, ArrowLeft } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

interface SupportMessage {
  id: string;
  org_id: string;
  sender_id: string;
  sender_role: string;
  content: string;
  read: boolean;
  created_at: string;
}

interface OrgConversation {
  orgId: string;
  orgName: string;
  lastMessage: string;
  lastAt: string;
  unreadCount: number;
}

const SuperAdminSupport = () => {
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

    const convos: OrgConversation[] = orgIds
      .map((oid) => {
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

  useEffect(() => {
    fetchConversations();
    const channel = supabase
      .channel("sa-support-all")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages" }, () => fetchConversations())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchConversations]);

  const selectConversation = async (orgId: string) => {
    setSelectedOrgId(orgId);
    setLoadingMsgs(true);
    const { data } = await supabase
      .from("support_messages")
      .select("id, org_id, sender_id, sender_role, content, read, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true });
    setMessages((data as SupportMessage[]) || []);
    setLoadingMsgs(false);

    // Mark admin messages as read
    await supabase
      .from("support_messages")
      .update({ read: true })
      .eq("org_id", orgId)
      .eq("sender_role", "admin")
      .eq("read", false);

    fetchConversations();
  };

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
            supabase.from("support_messages").update({ read: true }).eq("id", (payload.new as SupportMessage).id).then();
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
    <div>
      <h1 className="text-2xl font-semibold text-white mb-1">Support Messages</h1>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-6">Respond to planner support requests</p>

      <div className="flex bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,20%)] rounded-lg overflow-hidden" style={{ height: "calc(100vh - 220px)" }}>
        {showList && (
          <div className={`${isMobile ? "w-full" : "w-80"} border-r border-[hsl(220,15%,20%)] flex flex-col`}>
            <div className="p-4 border-b border-[hsl(220,15%,20%)]">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[hsl(210,100%,55%)]" /> Conversations
              </h2>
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
                          <div className={`text-[10px] mt-1 ${
                            msg.sender_role === "super_admin" ? "text-white/60" : "text-[hsl(220,10%,50%)]"
                          }`}>
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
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
                <p className="text-[hsl(220,10%,50%)] text-sm">Select a conversation to respond</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SuperAdminSupport;
