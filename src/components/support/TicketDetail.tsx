import { useEffect, useState, useCallback } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, ArrowLeft, Lock, Star, XCircle } from "lucide-react";
import { toast } from "sonner";

interface Ticket {
  id: string;
  ticket_number: number;
  subject: string;
  description_html: string | null;
  status: string;
  priority: string;
  requester_user_id: string | null;
  requester_name: string | null;
  requester_email: string;
  assigned_rep_id: string | null;
  csat_token: string;
  resolved_at: string | null;
  created_at: string;
}

interface Message {
  id: string;
  body_html: string;
  author_name: string | null;
  author_role: string;
  is_internal_note: boolean;
  created_at: string;
}

interface Props {
  ticketId: string;
  /** when true, viewer is staff (rep/super admin) → can post internal notes, change status */
  staffMode: boolean;
  onBack?: () => void;
  /** override author_role for requester replies (admin/partner_admin/client/vendor) */
  requesterRole?: string;
}

const statusOptions = ["open", "pending", "on_hold", "resolved", "closed"];
const priorityColors: Record<string, string> = {
  low: "bg-slate-500/10 text-slate-600",
  normal: "bg-blue-500/10 text-blue-600",
  high: "bg-orange-500/10 text-orange-600",
  urgent: "bg-red-500/10 text-red-600",
};

export default function TicketDetail({ ticketId, staffMode, onBack, requesterRole }: Props) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [rating, setRating] = useState(0);
  const [reps, setReps] = useState<{ user_id: string; display_name: string | null }[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: t }, { data: m }] = await Promise.all([
      supabase.from("support_tickets").select("*").eq("id", ticketId).maybeSingle(),
      supabase.from("support_ticket_messages").select("*").eq("ticket_id", ticketId).order("created_at"),
    ]);
    setTicket(t as any);
    setMessages((m as any[]) || []);
    setLoading(false);
  }, [ticketId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!staffMode) return;
    (async () => {
      const { data: r } = await supabase.from("support_reps").select("user_id, is_active").eq("is_active", true);
      const ids = (r || []).map((x: any) => x.user_id);
      if (!ids.length) { setReps([]); return; }
      const { data: profs } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
      setReps((profs || []).map((p: any) => ({ user_id: p.id, display_name: p.full_name || p.email })));
    })();
  }, [staffMode]);

  useEffect(() => {
    const ch = supabase
      .channel(`ticket-${ticketId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_ticket_messages", filter: `ticket_id=eq.${ticketId}` },
        (p) => setMessages((prev) => prev.some((x) => x.id === (p.new as any).id) ? prev : [...prev, p.new as any]))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "support_tickets", filter: `id=eq.${ticketId}` },
        (p) => setTicket((prev) => prev ? { ...prev, ...(p.new as any) } : prev))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [ticketId]);

  const sendReply = async () => {
    if (!reply.trim() || !ticket) return;
    setSending(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setSending(false); return; }
    const { data: profile } = await supabase
      .from("profiles").select("full_name, email").eq("id", u.user.id).maybeSingle();

    const role = staffMode ? "rep" : (requesterRole || "admin");
    const { data: inserted, error } = await supabase.from("support_ticket_messages").insert({
      ticket_id: ticket.id,
      author_user_id: u.user.id,
      author_name: profile?.full_name || u.user.email,
      author_email: profile?.email || u.user.email,
      author_role: role,
      body_html: `<p>${reply.replace(/\n/g, "<br/>")}</p>`,
      is_internal_note: staffMode && internal,
    }).select("*").single();
    if (error) toast.error(error.message);
    else {
      if (inserted) {
        setMessages((prev) => prev.some((x) => x.id === (inserted as any).id) ? prev : [...prev, inserted as any]);
      }
      setReply("");
      setInternal(false);
    }
    setSending(false);
  };

  const updateStatus = async (status: string) => {
    if (!ticket) return;
    setUpdatingStatus(true);
    const patch: any = { status };
    if (status === "resolved") patch.resolved_at = new Date().toISOString();
    if (status === "closed") patch.closed_at = new Date().toISOString();
    const { error } = await supabase.from("support_tickets").update(patch).eq("id", ticket.id);
    if (error) {
      toast.error(error.message);
    } else {
      setTicket((current) => current ? { ...current, ...patch } : current);
      toast.success(status === "closed" ? "Ticket closed without sending an email" : "Ticket status updated");
    }
    setUpdatingStatus(false);
  };

  const updateAssignee = async (rep_user_id: string) => {
    if (!ticket) return;
    const next = rep_user_id || null;
    const { error } = await supabase.from("support_tickets").update({ assigned_rep_id: next }).eq("id", ticket.id);
    if (error) toast.error(error.message);
    else { setTicket((prev) => prev ? { ...prev, assigned_rep_id: next } : prev); toast.success(next ? "Assigned" : "Unassigned"); }
  };

  const submitCsat = async (r: number) => {
    if (!ticket) return;
    setRating(r);
    const { error } = await supabase.rpc("support_submit_csat", { _token: ticket.csat_token, _rating: r, _comment: null });
    if (error) toast.error(error.message); else toast.success("Thanks for your feedback!");
  };

  if (loading) return <div className="p-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  if (!ticket) return <div className="p-6 text-center text-muted-foreground">Ticket not found</div>;

  return (
    <div className="flex flex-col h-full">
      <div className="border-b p-4 pr-12 flex items-start gap-3">
        {onBack && <Button variant="ghost" size="icon" onClick={onBack}><ArrowLeft className="w-4 h-4" /></Button>}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted-foreground">#{ticket.ticket_number}</span>
            <Badge variant="outline" className={priorityColors[ticket.priority]}>{ticket.priority}</Badge>
            <Badge variant="outline">{ticket.status}</Badge>
          </div>
          <h2 className="text-lg font-semibold mt-1 truncate">{ticket.subject}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            From {ticket.requester_name || ticket.requester_email} · {new Date(ticket.created_at).toLocaleString()}
          </p>
        </div>
        {staffMode && (
          <div className="flex flex-col gap-1.5">
            <select
              value={ticket.status}
              onChange={(e) => updateStatus(e.target.value)}
              disabled={updatingStatus}
              className="text-xs border rounded px-2 py-1 bg-background"
            >
              {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select
              value={ticket.assigned_rep_id || ""}
              onChange={(e) => updateAssignee(e.target.value)}
              className="text-xs border rounded px-2 py-1 bg-background min-w-[140px]"
            >
              <option value="">Unassigned</option>
              {reps.map((r) => <option key={r.user_id} value={r.user_id}>{r.display_name || r.user_id.slice(0, 8)}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
        {messages.map((m) => (
          <div key={m.id} className={`rounded-md p-3 border ${m.is_internal_note ? "bg-yellow-50 border-yellow-200" : m.author_role === "rep" || m.author_role === "super_admin" ? "bg-primary/5 border-primary/20" : "bg-background"}`}>
            <div className="flex items-center gap-2 mb-1 text-xs">
              <span className="font-semibold">{m.author_name || m.author_role}</span>
              {m.is_internal_note && (
                <span className="inline-flex items-center gap-1 text-yellow-700"><Lock className="w-3 h-3" />Internal note</span>
              )}
              <span className="text-muted-foreground ml-auto">{new Date(m.created_at).toLocaleString()}</span>
            </div>
            <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeHtml(m.body_html) }} />
          </div>
        ))}
        {!staffMode && ticket.status === "resolved" && (
          <div className="rounded-md p-4 border bg-background text-center">
            <p className="text-sm font-medium mb-2">How was your support experience?</p>
            <div className="flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => submitCsat(n)}>
                  <Star className={`w-6 h-6 ${rating >= n ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {ticket.status !== "closed" && (
        <div className="border-t p-3 bg-background">
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder={staffMode && internal ? "Internal note (only your team sees this)…" : "Type a reply…"} rows={3} className="text-sm" />
          <div className="flex items-center gap-2 mt-2">
            {staffMode && (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                Internal note
              </label>
            )}
            {staffMode && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => updateStatus("closed")}
                disabled={updatingStatus || sending}
              >
                {updatingStatus ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <XCircle className="w-4 h-4 mr-1" />}
                Close ticket
              </Button>
            )}
            <div className="flex-1" />
            <Button size="sm" onClick={sendReply} disabled={sending || !reply.trim()}>
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}
              Send
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
