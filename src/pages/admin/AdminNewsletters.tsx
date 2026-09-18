import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrgModules } from "@/hooks/useOrgModules";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Users, CalendarClock, Mail, Repeat, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface Newsletter {
  id: string;
  name: string;
  subject: string;
  status: string;
  schedule_type: string;
  scheduled_at: string | null;
  next_run_at: string | null;
  last_run_at: string | null;
  last_batch_id: string | null;
  updated_at: string;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  scheduled: "bg-blue-100 text-blue-800",
  sending: "bg-amber-100 text-amber-800",
  sent: "bg-green-100 text-green-800",
  paused: "bg-orange-100 text-orange-800",
  failed: "bg-red-100 text-red-800",
};

const AdminNewslettersInner = () => {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState("all");
  const [batchStats, setBatchStats] = useState<Record<string, { sent: number; total: number; status: string }>>({});

  const fetchAll = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await (supabase.from("newsletters" as any)
      .select("id, name, subject, status, schedule_type, scheduled_at, next_run_at, last_run_at, last_batch_id, updated_at")
      .eq("org_id", orgId)
      .order("updated_at", { ascending: false }) as any);
    const rows = ((data as any) || []) as Newsletter[];
    setNewsletters(rows);
    setLoading(false);

    const batchIds = rows.map((r) => r.last_batch_id).filter(Boolean) as string[];
    if (batchIds.length > 0) {
      const { data: batches } = await (supabase.from("email_batches" as any)
        .select("id, sent_count, total_count, status")
        .in("id", batchIds) as any);
      const map: Record<string, { sent: number; total: number; status: string }> = {};
      for (const b of ((batches as any[]) || [])) {
        map[b.id] = { sent: b.sent_count || 0, total: b.total_count || 0, status: b.status };
      }
      setBatchStats(map);
    }
  };

  useEffect(() => { fetchAll(); }, [orgId]);

  const createNew = async () => {
    if (!orgId) return;
    setCreating(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await (supabase.from("newsletters" as any).insert({
      org_id: orgId,
      name: "Untitled newsletter",
      subject: "",
      status: "draft",
      schedule_type: "now",
      created_by: user?.id,
    } as any).select("id").single() as any);
    setCreating(false);
    if (error || !data) { toast.error("Could not create newsletter"); return; }
    navigate(`/admin/newsletters/${(data as any).id}`);
  };

  const deleteDraft = async (e: React.MouseEvent, n: Newsletter) => {
    e.preventDefault();
    e.stopPropagation();
    if (n.status !== "draft") return;
    if (!confirm(`Delete draft "${n.name || "Untitled"}"? This cannot be undone.`)) return;
    const { error } = await (supabase.from("newsletters" as any).delete().eq("id", n.id) as any);
    if (error) { toast.error("Could not delete draft"); return; }
    setNewsletters((prev) => prev.filter((x) => x.id !== n.id));
    toast.success("Draft deleted");
  };

  const filtered = newsletters.filter((n) => {
    if (tab === "all") return true;
    if (tab === "drafts") return n.status === "draft";
    if (tab === "scheduled") return n.status === "scheduled" || n.status === "paused";
    if (tab === "sent") return n.status === "sent" || n.status === "sending";
    return true;
  });

  return (
    <div className="min-h-screen bg-transparent">


      <AdminPageHeader
        title="Newsletters"
        subtitle="Build a list, design a branded email, then send now, schedule, or make it recurring."
        icon={Mail}
      >
        <Button variant="outline" asChild size="sm">
          <Link to="/admin/newsletters/lists"><Users className="w-4 h-4 mr-1.5" /> Manage lists</Link>
        </Button>
        <Button onClick={createNew} disabled={creating} size="sm">
          {creating ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
          New newsletter
        </Button>
      </AdminPageHeader>

      <Tabs value={tab} onValueChange={setTab} className="mt-4">
        <TabsList>
          <TabsTrigger value="all">All ({newsletters.length})</TabsTrigger>
          <TabsTrigger value="drafts">Drafts</TabsTrigger>
          <TabsTrigger value="scheduled">Scheduled</TabsTrigger>
          <TabsTrigger value="sent">Sent</TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="mt-4">
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground p-8"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-10 text-center">
              <Mail className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-3">No newsletters yet</p>
              <Button size="sm" onClick={createNew} disabled={creating}>Create your first newsletter</Button>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card divide-y divide-border">
              {filtered.map((n) => (
                <Link key={n.id} to={`/admin/newsletters/${n.id}`} className="flex items-center gap-3 p-4 hover:bg-muted/40 transition">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-foreground truncate">{n.name || "Untitled"}</p>
                      <Badge className={STATUS_STYLES[n.status] + " text-[10px] uppercase tracking-wide"} variant="secondary">{n.status}</Badge>
                      {n.schedule_type === "recurring" && <Badge variant="outline" className="text-[10px] gap-1"><Repeat className="w-3 h-3" /> Recurring</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{n.subject || "(no subject)"}</p>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-1">
                      {n.next_run_at && <span className="flex items-center gap-1"><CalendarClock className="w-3 h-3" /> Next: {format(new Date(n.next_run_at), "MMM d, yyyy p")}</span>}
                      {n.last_run_at && <span>Last sent: {format(new Date(n.last_run_at), "MMM d, yyyy p")}</span>}
                      {n.last_batch_id && batchStats[n.last_batch_id] && (
                        <span className={batchStats[n.last_batch_id].status === "sending" ? "text-amber-600 font-medium" : ""}>
                          {batchStats[n.last_batch_id].sent} of {batchStats[n.last_batch_id].total} delivered
                          {batchStats[n.last_batch_id].status === "sending" ? " — still sending" : ""}
                        </span>
                      )}
                      <span>Updated {format(new Date(n.updated_at), "MMM d")}</span>
                    </div>
                  </div>
                  {n.last_batch_id && (
                    <Button asChild variant="ghost" size="sm" onClick={(e) => e.stopPropagation()}>
                      <Link to={`/admin/batches/${n.last_batch_id}`}>View report</Link>
                    </Button>
                  )}
                  {n.status === "draft" && (
                    <Button variant="ghost" size="sm" onClick={(e) => deleteDraft(e, n)} title="Delete draft">
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </Link>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

const AdminNewsletters = () => (
  <UpgradeGate minTier="package_two" featureName="Newsletters">
    <AdminNewslettersInner />
  </UpgradeGate>
);

export default AdminNewsletters;
