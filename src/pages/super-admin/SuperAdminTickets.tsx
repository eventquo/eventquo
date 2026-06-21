import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Inbox, Search, Settings as SettingsIcon, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Link } from "react-router-dom";
import TicketDetail from "@/components/support/TicketDetail";
import NewTicketDialog from "@/components/support/NewTicketDialog";

interface Ticket {
  id: string;
  ticket_number: number;
  subject: string;
  status: string;
  priority: string;
  requester_name: string | null;
  requester_email: string;
  assigned_rep_id: string | null;
  org_id: string | null;
  partner_id: string | null;
  created_at: string;
  updated_at: string;
}

const statusColors: Record<string, string> = {
  open: "bg-blue-500/15 text-blue-300",
  pending: "bg-amber-500/15 text-amber-300",
  on_hold: "bg-slate-500/15 text-slate-300",
  resolved: "bg-green-500/15 text-green-300",
  closed: "bg-white/5 text-white/50",
};
const priorityColors: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-300",
  normal: "bg-blue-500/15 text-blue-300",
  high: "bg-orange-500/15 text-orange-300",
  urgent: "bg-red-500/15 text-red-300",
};

export default function SuperAdminTickets() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "unassigned" | "mine" | "open">("open");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)); }, []);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    let q = supabase.from("support_tickets").select("*").order("updated_at", { ascending: false }).limit(500);
    if (filter === "unassigned") q = q.is("assigned_rep_id", null);
    if (filter === "mine" && me) q = q.eq("assigned_rep_id", me);
    if (filter === "open") q = q.in("status", ["open", "pending"]);
    const { data } = await q;
    setTickets((data as Ticket[]) || []);
    setLoading(false);
  }, [filter, me]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  useEffect(() => {
    const ch = supabase.channel("sa-tickets")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => fetchTickets())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [fetchTickets]);

  const filtered = tickets.filter((t) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return t.subject.toLowerCase().includes(s) || t.requester_email.toLowerCase().includes(s) || String(t.ticket_number).includes(s);
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white">Support tickets</h1>
          <p className="text-sm text-white/50">Manage incoming requests from all portals</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setNewOpen(true)}><Plus className="w-4 h-4 mr-1" />New ticket</Button>
          <Link to="/super-admin/tickets/settings">
            <Button variant="outline" size="sm"><SettingsIcon className="w-4 h-4 mr-1" />Settings</Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {[
          { k: "open", label: "Open" },
          { k: "unassigned", label: "Unassigned" },
          { k: "mine", label: "Assigned to me" },
          { k: "all", label: "All" },
        ].map((f) => (
          <button
            key={f.k}
            onClick={() => setFilter(f.k as any)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
              filter === f.k ? "bg-white text-black" : "bg-white/5 text-white/70 hover:bg-white/10"
            }`}
          >
            {f.label}
          </button>
        ))}
        <div className="flex-1" />
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            className="pl-8 h-9 w-64 bg-white/[0.04] border-white/10 text-white"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-12"><Loader2 className="w-6 h-6 animate-spin text-white/40" /></div>
      ) : filtered.length === 0 ? (
        <div className="border border-white/10 rounded-md p-12 text-center">
          <Inbox className="w-10 h-10 text-white/30 mx-auto mb-3" />
          <p className="text-sm text-white/50">No tickets here.</p>
        </div>
      ) : (
        <div className="border border-white/10 rounded-md divide-y divide-white/10 overflow-hidden">
          {filtered.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedId(t.id)}
              className="w-full text-left p-4 hover:bg-white/[0.03] transition flex items-center gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-xs text-white/40">#{t.ticket_number}</span>
                  <Badge variant="outline" className={statusColors[t.status]}>{t.status}</Badge>
                  <Badge variant="outline" className={priorityColors[t.priority]}>{t.priority}</Badge>
                  {!t.assigned_rep_id && <Badge variant="outline" className="bg-red-500/15 text-red-300">Unassigned</Badge>}
                </div>
                <p className="font-medium text-white truncate">{t.subject}</p>
                <p className="text-xs text-white/50 mt-0.5">
                  {t.requester_name || t.requester_email} · Updated {new Date(t.updated_at).toLocaleString()}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={!!selectedId} onOpenChange={(o) => { if (!o) setSelectedId(null); }}>
        <DialogContent className="max-w-4xl p-0 h-[85vh] flex flex-col">
          {selectedId && <TicketDetail ticketId={selectedId} staffMode onBack={() => setSelectedId(null)} />}
        </DialogContent>
      </Dialog>

      <NewTicketDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => setSelectedId(id)} />
    </div>
  );
}
