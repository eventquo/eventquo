import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import {
  Send, Eye, MousePointerClick, AlertTriangle, UserX, Users,
  CheckCircle2, Clock, XCircle, SkipForward, TrendingUp,
  BarChart3, Activity, ArrowRight, Loader2, ExternalLink, Link2
} from "lucide-react";

interface FlowStep {
  id: string;
  name: string;
  action_type: string;
  sort_order: number;
  status: string;
}

interface EnrollmentBreakdown {
  active: number;
  completed: number;
  exited: number;
  total: number;
}

interface StepPerformance {
  stepId: string;
  stepName: string;
  actionType: string;
  completed: number;
  scheduled: number;
  failed: number;
  skipped: number;
  total: number;
  completionRate: number;
}

interface EmailStats {
  sent: number;
  opens: number;
  clicks: number;
  bounces: number;
  unsubscribes: number;
  delivered: number;
  failed: number;
}

interface ClickedLink {
  url: string;
  count: number;
}

interface RecentRun {
  id: string;
  stepName: string;
  status: string;
  completedAt: string | null;
  scheduledAt: string;
}

interface FlowAnalyticsPanelProps {
  flowId: string;
  steps: FlowStep[];
  onStatClick?: (filter: string, contactIds: string[]) => void;
}

const STATUS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  completed: CheckCircle2,
  scheduled: Clock,
  failed: XCircle,
  skipped: SkipForward,
};

const STATUS_COLORS: Record<string, string> = {
  completed: "text-emerald-600",
  scheduled: "text-blue-500",
  failed: "text-destructive",
  skipped: "text-muted-foreground",
};

const FlowAnalyticsPanel = ({ flowId, steps, onStatClick }: FlowAnalyticsPanelProps) => {
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState<EnrollmentBreakdown>({ active: 0, completed: 0, exited: 0, total: 0 });
  const [stepPerf, setStepPerf] = useState<StepPerformance[]>([]);
  const [emailStats, setEmailStats] = useState<EmailStats>({ sent: 0, opens: 0, clicks: 0, bounces: 0, unsubscribes: 0, delivered: 0, failed: 0 });
  const [recentRuns, setRecentRuns] = useState<RecentRun[]>([]);
  const [enrollmentContactIds, setEnrollmentContactIds] = useState<Record<string, string[]>>({ active: [], completed: [], exited: [] });
  const [emailContactIds, setEmailContactIds] = useState<Record<string, string[]>>({ sent: [], opens: [], clicks: [], bounces: [], unsubscribes: [], failed: [] });
  const [topLinks, setTopLinks] = useState<ClickedLink[]>([]);

  useEffect(() => {
    if (!flowId) return;
    fetchAnalytics();
  }, [flowId, steps.length]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchEnrollmentBreakdown(),
        fetchStepPerformance(),
        fetchEmailStats(),
        fetchRecentActivity(),
        fetchTopClickedLinks(),
      ]);
    } catch (e) {
      console.error("Analytics fetch error:", e);
    } finally {
      setLoading(false);
    }
  };

  const fetchEnrollmentBreakdown = async () => {
    const { data } = await (supabase.from("flow_enrollments") as any)
      .select("status, entity_id")
      .eq("flow_id", flowId);
    if (!data) return;
    const breakdown: EnrollmentBreakdown = { active: 0, completed: 0, exited: 0, total: data.length };
    const ids: Record<string, string[]> = { active: [], completed: [], exited: [] };
    for (const e of data) {
      if (e.status === "active") { breakdown.active++; ids.active.push(e.entity_id); }
      else if (e.status === "completed") { breakdown.completed++; ids.completed.push(e.entity_id); }
      else if (e.status === "exited") { breakdown.exited++; ids.exited.push(e.entity_id); }
    }
    setEnrollment(breakdown);
    setEnrollmentContactIds(ids);
  };

  const fetchStepPerformance = async () => {
    const { data: runs } = await (supabase.from("flow_step_runs") as any)
      .select("step_id, status")
      .in("step_id", steps.map(s => s.id));
    if (!runs) return;

    const countsMap: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }> = {};
    for (const run of runs) {
      if (!countsMap[run.step_id]) countsMap[run.step_id] = { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
      const s = run.status as string;
      if (s === "completed") countsMap[run.step_id].completed++;
      else if (s === "scheduled") countsMap[run.step_id].scheduled++;
      else if (s === "failed") countsMap[run.step_id].failed++;
      else if (s === "skipped") countsMap[run.step_id].skipped++;
    }

    const perf: StepPerformance[] = steps
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(step => {
        const c = countsMap[step.id] || { completed: 0, scheduled: 0, failed: 0, skipped: 0 };
        const total = c.completed + c.scheduled + c.failed + c.skipped;
        return {
          stepId: step.id,
          stepName: step.name,
          actionType: step.action_type,
          ...c,
          total,
          completionRate: total > 0 ? Math.round((c.completed / total) * 100) : 0,
        };
      });
    setStepPerf(perf);
  };

  const fetchEmailStats = async () => {
    // Get all enrolled entity_ids
    const { data: enrollments } = await (supabase.from("flow_enrollments") as any)
      .select("entity_id")
      .eq("flow_id", flowId);
    if (!enrollments || enrollments.length === 0) return;

    const clientIds = [...new Set(enrollments.map((e: any) => e.entity_id))] as string[];

    // Fetch emails in chunks
    let allEmails: any[] = [];
    for (let i = 0; i < clientIds.length; i += 50) {
      const chunk = clientIds.slice(i, i + 50);
      const { data: emails } = await (supabase.from("emails") as any)
        .select("id, opens_count, clicks_count, bounced_at, send_status, client_id")
        .in("client_id", chunk)
        .eq("direction", "outbound")
        .limit(5000);
      if (emails) allEmails = allEmails.concat(emails);
    }

    const sent = allEmails.length;
    const opensEmails = allEmails.filter((e: any) => e.opens_count > 0);
    const clicksEmails = allEmails.filter((e: any) => e.clicks_count > 0);
    const bouncesEmails = allEmails.filter((e: any) => e.bounced_at);
    const failedEmails = allEmails.filter((e: any) => e.send_status === "failed");

    const opens = opensEmails.length;
    const clicks = clicksEmails.length;
    const bounces = bouncesEmails.length;
    const delivered = allEmails.filter((e: any) => e.send_status === "delivered" || e.send_status === "sent").length;
    const failed = failedEmails.length;

    // Count unsubscribes
    let unsubscribes = 0;
    const unsubscribedIds: string[] = [];
    for (let i = 0; i < clientIds.length; i += 50) {
      const chunk = clientIds.slice(i, i + 50);
      const { data: clients } = await (supabase.from("clients") as any)
        .select("id")
        .in("id", chunk)
        .eq("email_status", "unsubscribed");
      if (clients) {
        unsubscribes += clients.length;
        unsubscribedIds.push(...clients.map((c: any) => c.id));
      }
    }

    setEmailStats({ sent, opens, clicks, bounces, unsubscribes, delivered, failed });

    // Store unique client IDs per metric
    const uniqueIds = (emails: any[]) => [...new Set(emails.map((e: any) => e.client_id).filter(Boolean))] as string[];
    setEmailContactIds({
      sent: uniqueIds(allEmails),
      opens: uniqueIds(opensEmails),
      clicks: uniqueIds(clicksEmails),
      bounces: uniqueIds(bouncesEmails),
      unsubscribes: unsubscribedIds,
      failed: uniqueIds(failedEmails),
    });
  };

  const fetchRecentActivity = async () => {
    const stepIds = steps.map(s => s.id);
    if (stepIds.length === 0) return;
    const { data } = await (supabase.from("flow_step_runs") as any)
      .select("id, step_id, status, completed_at, scheduled_at")
      .in("step_id", stepIds)
      .order("completed_at", { ascending: false, nullsFirst: false })
      .limit(8);
    if (!data) return;
    const stepMap = Object.fromEntries(steps.map(s => [s.id, s.name]));
    setRecentRuns(data.map((r: any) => ({
      id: r.id,
      stepName: stepMap[r.step_id] || "Unknown",
      status: r.status,
      completedAt: r.completed_at,
      scheduledAt: r.scheduled_at,
    })));
  };

  const fetchTopClickedLinks = async () => {
    const { data: enrollments } = await (supabase.from("flow_enrollments") as any)
      .select("entity_id")
      .eq("flow_id", flowId);
    if (!enrollments || enrollments.length === 0) return;

    const clientIds = [...new Set(enrollments.map((e: any) => e.entity_id))] as string[];

    let allEmailIds: string[] = [];
    for (let i = 0; i < clientIds.length; i += 50) {
      const chunk = clientIds.slice(i, i + 50);
      const { data: emails } = await (supabase.from("emails") as any)
        .select("id")
        .in("client_id", chunk)
        .eq("direction", "outbound")
        .gt("clicks_count", 0)
        .limit(5000);
      if (emails) allEmailIds = allEmailIds.concat(emails.map((e: any) => e.id));
    }

    if (allEmailIds.length === 0) { setTopLinks([]); return; }

    let allClicks: any[] = [];
    for (let i = 0; i < allEmailIds.length; i += 50) {
      const chunk = allEmailIds.slice(i, i + 50);
      const { data: clicks } = await (supabase.from("email_click_events") as any)
        .select("clicked_url")
        .in("email_id", chunk);
      if (clicks) allClicks = allClicks.concat(clicks);
    }

    const urlCounts: Record<string, number> = {};
    for (const c of allClicks) {
      if (!c.clicked_url) continue;
      urlCounts[c.clicked_url] = (urlCounts[c.clicked_url] || 0) + 1;
    }

    const sorted = Object.entries(urlCounts)
      .map(([url, count]) => ({ url, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    setTopLinks(sorted);
  };

  const formatTimeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const openRate = emailStats.sent > 0 ? Math.round((emailStats.opens / emailStats.sent) * 100) : 0;
  const clickRate = emailStats.sent > 0 ? Math.round((emailStats.clicks / emailStats.sent) * 100) : 0;
  const bounceRate = emailStats.sent > 0 ? Math.round((emailStats.bounces / emailStats.sent) * 100) : 0;
  const clickToOpenRate = emailStats.opens > 0 ? Math.round((emailStats.clicks / emailStats.opens) * 100) : 0;

  return (
    <div className="space-y-3">
      {/* ── Enrollment Funnel ── */}
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5">
        <Users className="w-3 h-3" /> Enrollment
      </p>
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Total enrolled</span>
          <span className="text-xl font-bold">{enrollment.total}</span>
        </div>
        {enrollment.total > 0 && (
          <>
            {/* Stacked bar */}
            <div className="h-2.5 rounded-full overflow-hidden flex bg-muted">
              {enrollment.active > 0 && (
                <div
                  className="bg-blue-500 h-full transition-all"
                  style={{ width: `${(enrollment.active / enrollment.total) * 100}%` }}
                />
              )}
              {enrollment.completed > 0 && (
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${(enrollment.completed / enrollment.total) * 100}%` }}
                />
              )}
              {enrollment.exited > 0 && (
                <div
                  className="bg-amber-500 h-full transition-all"
                  style={{ width: `${(enrollment.exited / enrollment.total) * 100}%` }}
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 text-center">
              <button onClick={() => onStatClick?.("Active enrollments", enrollmentContactIds.active)} className="hover:bg-muted/50 rounded-lg p-1 transition-colors cursor-pointer">
                <p className="text-sm font-bold text-blue-600">{enrollment.active}</p>
                <p className="text-[10px] text-muted-foreground uppercase">Active</p>
              </button>
              <button onClick={() => onStatClick?.("Completed enrollments", enrollmentContactIds.completed)} className="hover:bg-muted/50 rounded-lg p-1 transition-colors cursor-pointer">
                <p className="text-sm font-bold text-emerald-600">{enrollment.completed}</p>
                <p className="text-[10px] text-muted-foreground uppercase">Done</p>
              </button>
              <button onClick={() => onStatClick?.("Exited enrollments", enrollmentContactIds.exited)} className="hover:bg-muted/50 rounded-lg p-1 transition-colors cursor-pointer">
                <p className="text-sm font-bold text-amber-600">{enrollment.exited}</p>
                <p className="text-[10px] text-muted-foreground uppercase">Exited</p>
              </button>
            </div>
          </>
        )}
      </div>

      {/* ── Email Engagement ── */}
      {emailStats.sent > 0 && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5">
            <BarChart3 className="w-3 h-3" /> Email Performance
          </p>
          <div className="rounded-xl border bg-card p-4 space-y-3">
            {/* Headline metrics */}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => onStatClick?.("Emails sent", emailContactIds.sent)} className="rounded-lg bg-muted/50 p-2.5 text-center hover:bg-muted transition-colors cursor-pointer">
                <Send className="w-3 h-3 text-primary mx-auto mb-0.5" />
                <p className="text-lg font-bold">{emailStats.sent.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Sent</p>
              </button>
              <button onClick={() => onStatClick?.("Emails opened", emailContactIds.opens)} className="rounded-lg bg-muted/50 p-2.5 text-center hover:bg-muted transition-colors cursor-pointer">
                <Eye className="w-3 h-3 text-blue-500 mx-auto mb-0.5" />
                <p className="text-lg font-bold">{emailStats.opens.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Opens</p>
              </button>
              <button onClick={() => onStatClick?.("Emails clicked", emailContactIds.clicks)} className="rounded-lg bg-muted/50 p-2.5 text-center hover:bg-muted transition-colors cursor-pointer">
                <MousePointerClick className="w-3 h-3 text-emerald-500 mx-auto mb-0.5" />
                <p className="text-lg font-bold">{emailStats.clicks.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Clicks</p>
              </button>
              <button onClick={() => onStatClick?.("Emails bounced", emailContactIds.bounces)} className="rounded-lg bg-muted/50 p-2.5 text-center hover:bg-muted transition-colors cursor-pointer">
                <AlertTriangle className="w-3 h-3 text-destructive mx-auto mb-0.5" />
                <p className="text-lg font-bold">{emailStats.bounces.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Bounces</p>
              </button>
            </div>

            {/* Unsubscribes callout */}
            {emailStats.unsubscribes > 0 && (
              <button onClick={() => onStatClick?.("Unsubscribed contacts", emailContactIds.unsubscribes)} className="w-full flex items-center justify-between rounded-lg bg-destructive/5 border border-destructive/20 px-3 py-2 hover:bg-destructive/10 transition-colors cursor-pointer">
                <div className="flex items-center gap-1.5">
                  <UserX className="w-3.5 h-3.5 text-destructive" />
                  <span className="text-xs font-medium text-destructive">Unsubscribes</span>
                </div>
                <span className="text-sm font-bold text-destructive">{emailStats.unsubscribes}</span>
              </button>
            )}

            {/* Failed delivery callout */}
            {emailStats.failed > 0 && (
              <button onClick={() => onStatClick?.("Failed deliveries", emailContactIds.failed)} className="w-full flex items-center justify-between rounded-lg bg-amber-500/5 border border-amber-200 px-3 py-2 hover:bg-amber-500/10 transition-colors cursor-pointer">
                <div className="flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-xs font-medium text-amber-700">Failed Deliveries</span>
                </div>
                <span className="text-sm font-bold text-amber-700">{emailStats.failed}</span>
              </button>
            )}

            {/* Rates */}
            <div className="space-y-2 pt-1 border-t border-border">
              <RateBar label="Open rate" value={openRate} color="bg-blue-500" />
              <RateBar label="Click rate" value={clickRate} color="bg-emerald-500" />
              <RateBar label="Click-to-open" value={clickToOpenRate} color="bg-violet-500" />
              <RateBar label="Bounce rate" value={bounceRate} color="bg-destructive" warning={bounceRate > 5} />
            </div>
          </div>

          {/* Top Clicked Links */}
          {topLinks.length > 0 && (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5 mt-1">
                <Link2 className="w-3 h-3" /> Top Clicked Links
              </p>
              <div className="rounded-xl border bg-card divide-y divide-border">
                {topLinks.map((link, i) => (
                  <div key={i} className="flex items-center gap-2 px-3 py-2">
                    <span className="text-[10px] font-mono text-muted-foreground w-4 text-right shrink-0">{i + 1}</span>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline truncate flex-1 min-w-0 flex items-center gap-1"
                    >
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{link.url}</span>
                    </a>
                    <span className="text-[10px] font-semibold text-muted-foreground shrink-0">{link.count} click{link.count !== 1 ? "s" : ""}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* ── Per-Step Funnel ── */}
      {stepPerf.some(s => s.total > 0) && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5">
            <TrendingUp className="w-3 h-3" /> Step Completion
          </p>
          <div className="rounded-xl border bg-card p-4 space-y-2.5">
            {stepPerf.map((sp, idx) => (
              <div key={sp.stepId} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono text-muted-foreground w-4 text-right shrink-0">{idx + 1}</span>
                    <span className="text-xs font-medium truncate">{sp.stepName || "Untitled"}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold">{sp.completionRate}%</span>
                    <span className="text-[10px] text-muted-foreground">({sp.completed}/{sp.total})</span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden flex bg-muted">
                  {sp.completed > 0 && (
                    <div className="bg-emerald-500 h-full" style={{ width: `${(sp.completed / sp.total) * 100}%` }} />
                  )}
                  {sp.failed > 0 && (
                    <div className="bg-destructive h-full" style={{ width: `${(sp.failed / sp.total) * 100}%` }} />
                  )}
                  {sp.skipped > 0 && (
                    <div className="bg-muted-foreground/30 h-full" style={{ width: `${(sp.skipped / sp.total) * 100}%` }} />
                  )}
                </div>
                {(sp.failed > 0 || sp.skipped > 0) && (
                  <div className="flex gap-2 text-[10px]">
                    {sp.scheduled > 0 && <span className="text-blue-500">{sp.scheduled} queued</span>}
                    {sp.failed > 0 && <span className="text-destructive">{sp.failed} failed</span>}
                    {sp.skipped > 0 && <span className="text-muted-foreground">{sp.skipped} skipped</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── Recent Activity ── */}
      {recentRuns.length > 0 && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5">
            <Activity className="w-3 h-3" /> Recent Activity
          </p>
          <div className="rounded-xl border bg-card divide-y divide-border">
            {recentRuns.map(run => {
              const StatusIcon = STATUS_ICONS[run.status] || Clock;
              const statusColor = STATUS_COLORS[run.status] || "text-muted-foreground";
              const timeStr = run.completedAt
                ? formatTimeAgo(run.completedAt)
                : run.status === "scheduled"
                  ? `scheduled ${formatTimeAgo(run.scheduledAt)}`
                  : formatTimeAgo(run.scheduledAt);
              return (
                <div key={run.id} className="flex items-center gap-2 px-3 py-2">
                  <StatusIcon className={cn("w-3 h-3 shrink-0", statusColor)} />
                  <span className="text-xs truncate flex-1">{run.stepName}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">{timeStr}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

/* ── Rate bar sub-component ── */
const RateBar = ({ label, value, color, warning }: { label: string; value: number; color: string; warning?: boolean }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("font-semibold", warning && "text-destructive")}>{value}%</span>
    </div>
    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(value, 100)}%` }} />
    </div>
  </div>
);

export default FlowAnalyticsPanel;
