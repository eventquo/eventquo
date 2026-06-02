import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Loader2, Inbox, Search, Clock, MessageSquare } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import TicketComposer from "./TicketComposer";
import TicketDetail from "./TicketDetail";
import { useAuth } from "@/hooks/useAuth";

interface Ticket {
  id: string;
  ticket_number: number;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
}

interface Props {
  requesterRole: "admin" | "partner_admin" | "client" | "vendor" | "staff";
  orgId?: string | null;
  partnerId?: string | null;
  title?: string;
}

const statusStyles: Record<string, { dot: string; label: string; badge: string }> = {
  open:     { dot: "bg-blue-500",   label: "Open",     badge: "bg-blue-500/10 text-blue-700 border-blue-500/20" },
  pending:  { dot: "bg-amber-500",  label: "Pending",  badge: "bg-amber-500/10 text-amber-700 border-amber-500/20" },
  on_hold:  { dot: "bg-slate-400",  label: "On Hold",  badge: "bg-slate-500/10 text-slate-700 border-slate-500/20" },
  resolved: { dot: "bg-green-500",  label: "Resolved", badge: "bg-green-500/10 text-green-700 border-green-500/20" },
  closed:   { dot: "bg-muted-foreground", label: "Closed", badge: "bg-muted text-muted-foreground border-border" },
};

const priorityStyles: Record<string, string> = {
  low:    "text-muted-foreground",
  normal: "text-foreground",
  high:   "text-amber-600",
  urgent: "text-destructive",
};

const FILTERS: Array<{ key: string; label: string }> = [
  { key: "active", label: "Active" },
  { key: "all", label: "All" },
  { key: "resolved", label: "Resolved" },
  { key: "closed", label: "Closed" },
];

function timeAgo(iso: string) {
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function PortalTicketsView({ requesterRole, orgId, partnerId, title = "Support tickets" }: Props) {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("active");
  const [query, setQuery] = useState("");

  const fetchTickets = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("support_tickets")
      .select("id, ticket_number, subject, status, priority, created_at, updated_at")
      .eq("requester_user_id", user.id)
      .order("updated_at", { ascending: false });
    setTickets((data as Ticket[]) || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  const counts = {
    active: tickets.filter((t) => !["resolved", "closed"].includes(t.status)).length,
    all: tickets.length,
    resolved: tickets.filter((t) => t.status === "resolved").length,
    closed: tickets.filter((t) => t.status === "closed").length,
  };

  const filtered = tickets.filter((t) => {
    if (filter === "active" && ["resolved", "closed"].includes(t.status)) return false;
    if (filter === "resolved" && t.status !== "resolved") return false;
    if (filter === "closed" && t.status !== "closed") return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      if (!t.subject.toLowerCase().includes(q) && !String(t.ticket_number).includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track the status of your conversations with our team.
          </p>
        </div>
        <Button onClick={() => setCreating(true)} size="sm" className="self-start sm:self-auto">
          <Plus className="w-4 h-4 mr-1.5" />New ticket
        </Button>
      </div>

      {/* Filters + search */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 rounded-md bg-muted/50 border border-border w-fit">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                filter === f.key
                  ? "bg-background shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}
              <span className="ml-1.5 text-[10px] opacity-70">{(counts as any)[f.key]}</span>
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tickets…"
            className="pl-9 h-9 text-sm"
          />
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center p-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-dashed rounded-lg p-12 text-center">
          <Inbox className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground">No tickets to show</p>
          <p className="text-xs text-muted-foreground mt-1">
            {tickets.length === 0 ? "Open one when you need a hand." : "Try a different filter."}
          </p>
          {tickets.length === 0 && (
            <Button onClick={() => setCreating(true)} size="sm" className="mt-4">
              <Plus className="w-4 h-4 mr-1.5" />New ticket
            </Button>
          )}
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden bg-card">
          <ul className="divide-y">
            {filtered.map((t) => {
              const s = statusStyles[t.status] ?? statusStyles.open;
              return (
                <li key={t.id}>
                  <button
                    onClick={() => setSelectedId(t.id)}
                    className="w-full text-left px-4 py-4 hover:bg-muted/40 transition group"
                  >
                    <div className="flex items-start gap-3">
                      <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${s.dot}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-xs font-mono text-muted-foreground">#{t.ticket_number}</span>
                          <Badge variant="outline" className={`text-[10px] py-0 h-5 ${s.badge}`}>
                            {s.label}
                          </Badge>
                          {t.priority !== "normal" && (
                            <span className={`text-[10px] uppercase tracking-wide font-semibold ${priorityStyles[t.priority] ?? ""}`}>
                              {t.priority}
                            </span>
                          )}
                        </div>
                        <p className="font-medium text-sm text-foreground truncate group-hover:text-primary transition-colors">
                          {t.subject}
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1.5">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Updated {timeAgo(t.updated_at)}
                          </span>
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            Opened {new Date(t.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>New support ticket</DialogTitle></DialogHeader>
          <TicketComposer
            requesterRole={requesterRole}
            orgId={orgId}
            partnerId={partnerId}
            onCreated={() => { setCreating(false); fetchTickets(); }}
            onCancel={() => setCreating(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedId} onOpenChange={(o) => { if (!o) setSelectedId(null); }}>
        <DialogContent className="max-w-3xl p-0 h-[80vh] flex flex-col">
          {selectedId && (
            <TicketDetail
              ticketId={selectedId}
              staffMode={false}
              requesterRole={requesterRole}
              onBack={() => setSelectedId(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
