import { useEffect, useMemo, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Mail, MessageSquare, MessagesSquare, Inbox } from "lucide-react";

type Channel = "email" | "sms" | "chat";
type FilterType = "all" | Channel;

interface ConversationEntry {
  id: string;
  channel: Channel;
  sender: string;
  snippet: string;
  timestamp: string;
  unread: boolean;
  link: string;
}

const FILTERS: { value: FilterType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "chat", label: "Chat" },
];

const channelMeta: Record<Channel, { Icon: typeof Mail; bg: string; color: string; label: string }> = {
  email: { Icon: Mail, bg: "bg-icon-sky", color: "text-primary", label: "Email" },
  sms: { Icon: MessageSquare, bg: "bg-icon-sage", color: "text-icon-mint", label: "SMS" },
  chat: { Icon: MessagesSquare, bg: "bg-icon-lavender", color: "text-primary", label: "Chat" },
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const ConversationsWidget = () => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [entries, setEntries] = useState<ConversationEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>("all");

  const fetchAll = useCallback(async () => {
    if (!user) { setLoading(false); return; }

    const [emailsRes, smsRes, chatRes] = await Promise.all([
      supabase
        .from("emails")
        .select("id, subject, sender, body, received_at, created_at, is_read, client_id")
        .eq("user_id", user.id)
        .eq("direction", "inbound")
        .order("created_at", { ascending: false })
        .limit(10),
      orgId
        ? supabase
            .from("sms_log")
            .select("id, from_number, body, created_at, is_read, client_id")
            .eq("org_id", orgId)
            .eq("direction", "inbound")
            .order("created_at", { ascending: false })
            .limit(10)
        : Promise.resolve({ data: [] as any[] }),
      orgId
        ? supabase
            .from("chat_messages")
            .select("id, content, created_at, read, client_id, clients!inner(id, first_name, last_name, org_id)")
            .eq("sender_role", "client")
            .eq("clients.org_id", orgId)
            .order("created_at", { ascending: false })
            .limit(10)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const merged: ConversationEntry[] = [];

    (emailsRes.data || []).forEach((e: any) => {
      merged.push({
        id: `email-${e.id}`,
        channel: "email",
        sender: e.sender || "Unknown sender",
        snippet: e.subject || (e.body ? e.body.replace(/<[^>]*>/g, "").slice(0, 120) : "(no subject)"),
        timestamp: e.received_at || e.created_at,
        unread: !e.is_read,
        link: "/admin/inbox",
      });
    });

    (smsRes.data || []).forEach((s: any) => {
      merged.push({
        id: `sms-${s.id}`,
        channel: "sms",
        sender: s.from_number || "Unknown number",
        snippet: s.body || "",
        timestamp: s.created_at,
        unread: !s.is_read,
        link: s.client_id ? `/admin/clients/${s.client_id}` : "/admin/messages",
      });
    });

    (chatRes.data || []).forEach((c: any) => {
      const name = [c.clients?.first_name, c.clients?.last_name].filter(Boolean).join(" ").trim() || "Client";
      merged.push({
        id: `chat-${c.id}`,
        channel: "chat",
        sender: name,
        snippet: c.content || "",
        timestamp: c.created_at,
        unread: !c.read,
        link: c.client_id ? `/admin/clients/${c.client_id}` : "/admin/messages",
      });
    });

    merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    setEntries(merged);
    setLoading(false);
  }, [user, orgId]);

  useEffect(() => {
    fetchAll();
    if (!user) return;

    const channel = supabase
      .channel("conversations-widget")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "emails" }, () => fetchAll())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sms_log" }, () => fetchAll())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, () => fetchAll())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchAll, user]);

  const filtered = useMemo(() => {
    const list = filter === "all" ? entries : entries.filter(e => e.channel === filter);
    return list.slice(0, 5);
  }, [entries, filter]);

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-icon-lavender">
            <Inbox className="w-4 h-4 text-primary" />
          </span>
          Recent Conversations
        </h3>
        <Link to="/admin/inbox" className="text-xs text-primary hover:underline">View All →</Link>
      </div>

      <div className="flex items-center gap-1.5 mb-3 flex-wrap">
        {FILTERS.map(f => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
              filter === f.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">No recent conversations yet.</p>
      ) : (
        <div className="space-y-1">
          {filtered.map((e) => {
            const meta = channelMeta[e.channel];
            return (
              <Link
                key={e.id}
                to={e.link}
                className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors group"
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${meta.bg}`}>
                  <meta.Icon className={`w-3.5 h-3.5 ${meta.color}`} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-foreground truncate">{e.sender}</p>
                    {e.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{e.snippet}</p>
                </div>

                <span className="text-[10px] text-muted-foreground shrink-0 whitespace-nowrap">
                  {relativeTime(e.timestamp)}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ConversationsWidget;
