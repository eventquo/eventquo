import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Send, Eye, MousePointerClick, AlertTriangle, Mail, ChevronRight } from "lucide-react";
import { Progress } from "@/components/ui/progress";


interface BatchRow {
  id: string;
  subject: string;
  total_count: number;
  sent_count: number;
  status: string;
  created_at: string;
  completed_at: string | null;
}

interface BatchStats {
  batch_id: string;
  opened: number;
  clicked: number;
  bounced: number;
}

const BatchesSettings = () => {
  const { orgId } = useOrgId();
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [stats, setStats] = useState<Record<string, BatchStats>>({});
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    if (!orgId) return;
    const { data } = await (supabase
      .from("email_batches" as any)
      .select("id, subject, total_count, sent_count, status, created_at, completed_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(50) as any);

    const rows = (data as BatchRow[]) || [];
    setBatches(rows);

    // Fetch aggregate stats from emails table for each batch
    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      const { data: emails } = await supabase
        .from("emails")
        .select("batch_id, opens_count, clicks_count, bounced_at")
        .in("batch_id", ids);

      const map: Record<string, BatchStats> = {};
      for (const e of (emails || []) as any[]) {
        if (!e.batch_id) continue;
        if (!map[e.batch_id]) map[e.batch_id] = { batch_id: e.batch_id, opened: 0, clicked: 0, bounced: 0 };
        if (e.opens_count > 0) map[e.batch_id].opened++;
        if (e.clicks_count > 0) map[e.batch_id].clicked++;
        if (e.bounced_at) map[e.batch_id].bounced++;
      }
      setStats(map);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchData();

    // Realtime for active sends
    const channel = supabase
      .channel("batch-settings")
      .on("postgres_changes", { event: "*", schema: "public", table: "email_batches" }, () => fetchData())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orgId]);

  if (loading) {
    return (
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-6">Batches</h2>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-xl font-semibold text-foreground mb-6">Batches</h2>

      {batches.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <Mail className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No mass emails sent yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {batches.map((b) => {
            const s = stats[b.id] || { opened: 0, clicked: 0, bounced: 0 };
            const isSending = b.status === "sending";
            const progress = b.total_count > 0 ? Math.round((b.sent_count / b.total_count) * 100) : 0;
            const date = new Date(b.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
            const time = new Date(b.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

            return (
              <Link
                key={b.id}
                to={`/admin/batches/${b.id}`}
                className="block rounded-xl border border-border bg-card p-4 hover:border-primary/40 hover:shadow-sm transition-all group"
              >
                <div className="flex items-start justify-between gap-4">
                  <ChevronRight className="hidden" />
                  {/* Left: subject + date */}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {b.subject || "(no subject)"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{date} at {time}</p>
                  </div>

                  {/* Right: stat boxes */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                    <StatBox icon={Send} count={b.sent_count} label="Sent" bgClass="bg-icon-sky" iconClass="text-primary" />
                    <StatBox icon={Eye} count={s.opened} label="Opened" bgClass="bg-icon-sage" iconClass="text-icon-mint" />
                    <StatBox icon={MousePointerClick} count={s.clicked} label="Clicked" bgClass="bg-icon-lavender" iconClass="text-icon-bpurple" />
                    <StatBox icon={AlertTriangle} count={s.bounced} label="Bounced" bgClass="bg-icon-rose" iconClass="text-destructive" />
                  </div>
                </div>

                {/* Progress bar for active sends */}
                {isSending && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                      <span>Sending…</span>
                      <span>{b.sent_count} / {b.total_count}</span>
                    </div>
                    <Progress value={progress} className="h-2" />
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

const StatBox = ({
  icon: Icon,
  count,
  label,
  bgClass,
  iconClass,
}: {
  icon: React.ElementType;
  count: number;
  label: string;
  bgClass: string;
  iconClass: string;
}) => (
  <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${bgClass}`} title={label}>
    <Icon className={`w-3.5 h-3.5 ${iconClass}`} />
    <span className="text-xs font-semibold text-foreground">{count}</span>
  </div>
);

export default BatchesSettings;
