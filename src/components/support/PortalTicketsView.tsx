import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Loader2, Inbox } from "lucide-react";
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

const statusColors: Record<string, string> = {
  open: "bg-blue-500/10 text-blue-700",
  pending: "bg-amber-500/10 text-amber-700",
  on_hold: "bg-slate-500/10 text-slate-700",
  resolved: "bg-green-500/10 text-green-700",
  closed: "bg-muted text-muted-foreground",
};

export default function PortalTicketsView({ requesterRole, orgId, partnerId, title = "Support tickets" }: Props) {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">Get help from our team</p>
        </div>
        <Button onClick={() => setCreating(true)}><Plus className="w-4 h-4 mr-1" />New ticket</Button>
      </div>

      {loading ? (
        <div className="flex justify-center p-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : tickets.length === 0 ? (
        <div className="border rounded-md p-12 text-center">
          <Inbox className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No tickets yet. Need help? Open one.</p>
        </div>
      ) : (
        <div className="border rounded-md divide-y">
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedId(t.id)}
              className="w-full text-left p-4 hover:bg-muted/50 transition flex items-center gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-muted-foreground">#{t.ticket_number}</span>
                  <Badge variant="outline" className={statusColors[t.status]}>{t.status}</Badge>
                  <Badge variant="outline" className="text-xs">{t.priority}</Badge>
                </div>
                <p className="font-medium truncate">{t.subject}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Updated {new Date(t.updated_at).toLocaleString()}
                </p>
              </div>
            </button>
          ))}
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
