import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { MessageSquare, Phone, Loader2, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { format } from "date-fns";

type LogEntry = {
  id: string;
  type: "sms" | "call";
  to_number: string;
  from_number: string | null;
  status: string;
  body?: string;
  duration?: number;
  created_at: string;
};

const CommunicationLog = () => {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [smsRes, callRes] = await Promise.all([
          (supabase.from("sms_log" as any) as any).select("id, to_number, from_number, status, body, created_at").order("created_at", { ascending: false }).limit(50),
          (supabase.from("call_log" as any) as any).select("id, to_number, from_number, status, duration, created_at").order("created_at", { ascending: false }).limit(50),
        ]);

        const sms: LogEntry[] = (smsRes.data || []).map((s: any) => ({ ...s, type: "sms" as const }));
        const calls: LogEntry[] = (callRes.data || []).map((c: any) => ({ ...c, type: "call" as const }));
        const combined = [...sms, ...calls].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        setEntries(combined);
      } catch (e) {
        console.error("Failed to load communication log:", e);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading activity…
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <p className="text-sm">No communication activity yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {entries.map((entry) => (
        <div key={`${entry.type}-${entry.id}`} className="flex items-start gap-3 p-3 bg-background border border-border rounded-lg">
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
            entry.type === "sms" ? "bg-blue-500/10 text-blue-600" : "bg-green-500/10 text-green-600"
          }`}>
            {entry.type === "sms" ? <MessageSquare className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-sm">
              <ArrowUpRight className="w-3 h-3 text-muted-foreground" />
              <span className="font-mono text-foreground">{entry.to_number}</span>
              <span className={`text-[10px] font-bold tracking-widest uppercase px-1.5 py-0.5 rounded ${
                entry.status === "delivered" || entry.status === "completed"
                  ? "bg-green-500/10 text-green-600"
                  : entry.status === "failed"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-muted text-muted-foreground"
              }`}>
                {entry.status}
              </span>
            </div>
            {entry.body && <p className="text-xs text-muted-foreground mt-1 truncate">{entry.body}</p>}
            {entry.duration !== undefined && entry.duration > 0 && (
              <p className="text-xs text-muted-foreground mt-1">Duration: {entry.duration}s</p>
            )}
          </div>
          <span className="text-[11px] text-muted-foreground shrink-0">
            {format(new Date(entry.created_at), "MMM d, h:mm a")}
          </span>
        </div>
      ))}
    </div>
  );
};

export default CommunicationLog;
