import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Mail, Send, Inbox, MousePointerClick, Eye } from "lucide-react";

interface EmailActivity {
  id: string;
  subject: string | null;
  recipient: string;
  sender: string;
  direction: string;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
  opens_count: number;
  clicks_count: number;
  client_id: string | null;
}

const EmailActivityWidget = () => {
  const [emails, setEmails] = useState<EmailActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasInbox, setHasInbox] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const { data: accounts } = await supabase
        .from("connected_email_accounts")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1);

      if (!accounts || accounts.length === 0) {
        setHasInbox(false);
        setLoading(false);
        return;
      }
      setHasInbox(true);

      const { data } = await supabase
        .from("emails")
        .select("id, subject, recipient, sender, direction, sent_at, received_at, created_at, opens_count, clicks_count, client_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10);

      setEmails((data as EmailActivity[]) || []);
      setLoading(false);
    })();
  }, []);

  if (!hasInbox) return null;

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-icon-sky">
            <Mail className="w-4 h-4 text-primary" />
          </span>
          Email Activity
        </h3>
        <Link to="/admin/inbox" className="text-xs text-primary hover:underline">View Inbox →</Link>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : emails.length === 0 ? (
        <p className="text-sm text-muted-foreground">No email activity yet.</p>
      ) : (
        <div className="space-y-1">
          {emails.map((e) => {
            const isOutbound = e.direction === "outbound";
            const timestamp = e.sent_at || e.received_at || e.created_at;
            const displayDate = new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
            const displayTime = new Date(timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

            return (
              <div
                key={e.id}
                className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors group"
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isOutbound ? "bg-icon-lavender" : "bg-icon-sage"}`}>
                  {isOutbound ? <Send className="w-3.5 h-3.5 text-primary" /> : <Inbox className="w-3.5 h-3.5 text-icon-mint" />}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {e.subject || "(no subject)"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {isOutbound ? `To: ${e.recipient}` : `From: ${e.sender}`}
                  </p>
                </div>

                {/* Engagement indicators */}
                {isOutbound && (e.opens_count > 0 || e.clicks_count > 0) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {e.opens_count > 0 && (
                      <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground" title={`Opened ${e.opens_count}×`}>
                        <Eye className="w-3 h-3" /> {e.opens_count}
                      </span>
                    )}
                    {e.clicks_count > 0 && (
                      <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground" title={`Clicked ${e.clicks_count}×`}>
                        <MousePointerClick className="w-3 h-3" /> {e.clicks_count}
                      </span>
                    )}
                  </div>
                )}

                <span className="text-[10px] text-muted-foreground shrink-0 whitespace-nowrap">
                  {displayDate}, {displayTime}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EmailActivityWidget;
