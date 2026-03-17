import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Send, Eye, MousePointerClick, AlertTriangle, UserX, Users,
  CheckCircle2, Clock, XCircle, SkipForward, TrendingUp,
  BarChart3, Activity, Loader2, ExternalLink, Link2, Ban, Tag, Layers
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
  triggerTagName?: string;
  stopTags?: { id: string; name: string; color: string }[];
  hasExplodedSteps?: boolean;
  explodedStepCount?: number;
}

const STATUS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  completed: CheckCircle2,
  scheduled: Clock,
  failed: XCircle,
  skipped: SkipForward,
};

const STATUS_COLORS: Record<string, string> = {
  completed: "text-icon-mint",
  scheduled: "text-primary",
  failed: "text-destructive",
  skipped: "text-muted-foreground",
};

const FlowAnalyticsPanel = ({
  flowId, steps, onStatClick,
  triggerTagName, stopTags, hasExplodedSteps, explodedStepCount,
}: FlowAnalyticsPanelProps) => {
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
    const { data: enrollments } = await (supabase.from("flow_enrollments") as any)
      .select("entity_id")
      .eq("flow_id", flowId);
    if (!enrollments || enrollments.length === 0) return;

    const clientIds = [...new Set(enrollments.map((e: any) => e.entity_id))] as string[];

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
      .limit(10);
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
    return `${Math.floor(hrs / 24)}d ago`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const openRate = emailStats.sent > 0 ? Math.round((emailStats.opens / emailStats.sent) * 100) : 0;
  const clickRate = emailStats.sent > 0 ? Math.round((emailStats.clicks / emailStats.sent) * 100) : 0;
  const bounceRate = emailStats.sent > 0 ? Math.round((emailStats.bounces / emailStats.sent) * 100) : 0;
  const clickToOpenRate = emailStats.opens > 0 ? Math.round((emailStats.clicks / emailStats.opens) * 100) : 0;

  const emailStatCards = [
    { label: "Sent", value: emailStats.sent, icon: Send, iconBg: "bg-icon-sky", iconColor: "text-primary", filterLabel: "Emails sent", contactKey: "sent" },
    { label: "Opens", value: emailStats.opens, icon: Eye, iconBg: "bg-icon-sage", iconColor: "text-icon-mint", filterLabel: "Emails opened", contactKey: "opens" },
    { label: "Clicks", value: emailStats.clicks, icon: MousePointerClick, iconBg: "bg-icon-lavender", iconColor: "text-primary", filterLabel: "Emails clicked", contactKey: "clicks" },
    { label: "Bounces", value: emailStats.bounces, icon: AlertTriangle, iconBg: "bg-icon-rose", iconColor: "text-destructive", filterLabel: "Emails bounced", contactKey: "bounces" },
    { label: "Unsubscribed", value: emailStats.unsubscribes, icon: Ban, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe", filterLabel: "Unsubscribed contacts", contactKey: "unsubscribes" },
  ];

  return (
    <div className="space-y-6">
      {/* ── Row 1: Email stat cards (full width) ── */}
      {emailStats.sent > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {emailStatCards.map((stat) => (
            <button
              key={stat.label}
              onClick={() => onStatClick?.(stat.filterLabel, emailContactIds[stat.contactKey] || [])}
              className="rounded-xl border border-border bg-card p-5 hover:shadow-md transition-shadow cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                  <stat.icon className={`w-5 h-5 ${stat.iconColor}`} />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">{stat.value.toLocaleString()}</p>
              <p className="text-[10px] tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
            </button>
          ))}
        </div>
      )}

      {/* ── Failed delivery callout (full width) ── */}
      {emailStats.failed > 0 && (
        <button
          onClick={() => onStatClick?.("Failed deliveries", emailContactIds.failed)}
          className="w-full flex items-center justify-between rounded-xl border border-destructive/20 bg-icon-rose px-5 py-3.5 hover:shadow-md transition-shadow cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <XCircle className="w-4 h-4 text-destructive" />
            <span className="text-sm font-semibold text-foreground">Failed Deliveries</span>
          </div>
          <span className="text-lg font-semibold text-foreground">{emailStats.failed}</span>
        </button>
      )}

      {/* ── Row 2: Two-column grid ── */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Left: Enrollment */}
        <section>
          <div className="rounded-xl border border-border bg-card p-5 space-y-4 h-full">
            <SectionHeader icon={Users} label="Enrollment" />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Total enrolled</span>
              <span className="text-2xl font-semibold text-foreground">{enrollment.total}</span>
            </div>
            {enrollment.total > 0 && (
              <>
                <div className="h-2.5 rounded-full overflow-hidden flex bg-muted">
                  {enrollment.active > 0 && (
                    <div className="bg-primary h-full transition-all" style={{ width: `${(enrollment.active / enrollment.total) * 100}%` }} />
                  )}
                  {enrollment.completed > 0 && (
                    <div className="bg-icon-mint h-full transition-all" style={{ width: `${(enrollment.completed / enrollment.total) * 100}%` }} />
                  )}
                  {enrollment.exited > 0 && (
                    <div className="bg-icon-taupe h-full transition-all" style={{ width: `${(enrollment.exited / enrollment.total) * 100}%` }} />
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Active", value: enrollment.active, iconBg: "bg-icon-sky", ids: enrollmentContactIds.active, filter: "Active enrollments" },
                    { label: "Done", value: enrollment.completed, iconBg: "bg-icon-sage", ids: enrollmentContactIds.completed, filter: "Completed enrollments" },
                    { label: "Exited", value: enrollment.exited, iconBg: "bg-icon-champagne", ids: enrollmentContactIds.exited, filter: "Exited enrollments" },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={() => onStatClick?.(item.filter, item.ids)}
                      className="rounded-xl border border-border bg-card p-3 hover:shadow-md transition-shadow cursor-pointer text-center"
                    >
                      <p className="text-lg font-semibold text-foreground">{item.value}</p>
                      <p className="text-[10px] tracking-widest uppercase text-muted-foreground mt-0.5">{item.label}</p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Trigger & stop info */}
            {triggerTagName && (
              <div className="pt-3 border-t border-border space-y-1.5">
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground">Triggered by</p>
                <Badge variant="secondary" className="text-xs gap-1.5">
                  <Tag className="w-3 h-3" />
                  {triggerTagName}
                </Badge>
              </div>
            )}
            {stopTags && stopTags.length > 0 && (
              <div className="pt-3 border-t border-border space-y-1.5">
                <p className="text-[10px] tracking-widest uppercase text-muted-foreground">Exits on tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {stopTags.map(tag => (
                    <Badge key={tag.id} variant="outline" className="text-xs gap-1">
                      <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                      {tag.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {hasExplodedSteps && explodedStepCount && explodedStepCount > 0 && (
              <div className="pt-3 border-t border-border">
                <div className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-accent" />
                  <p className="text-xs text-foreground">
                    {explodedStepCount} step{explodedStepCount !== 1 ? "s" : ""} will create individual tasks per contact.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Rates */}
        {emailStats.sent > 0 && (
          <section>
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 h-full">
              <SectionHeader icon={BarChart3} label="Email Rates" />
              <RateBar label="Open rate" value={openRate} colorClass="bg-primary" />
              <RateBar label="Click rate" value={clickRate} colorClass="bg-icon-mint" />
              <RateBar label="Click-to-open" value={clickToOpenRate} colorClass="bg-accent" />
              <RateBar label="Bounce rate" value={bounceRate} colorClass="bg-destructive" warning={bounceRate > 5} />
            </div>
          </section>
        )}
      </div>

      {/* ── Row 3: Two-column grid ── */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Left: Step Completion */}
        {stepPerf.some(s => s.total > 0) && (
          <section>
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <SectionHeader icon={TrendingUp} label="Step Completion" />
              {stepPerf.map((sp, idx) => (
                <div key={sp.stepId} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-mono text-muted-foreground w-5 text-right shrink-0">{idx + 1}</span>
                      <span className="text-sm font-medium text-foreground truncate">{sp.stepName || "Untitled"}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-semibold text-foreground">{sp.completionRate}%</span>
                      <span className="text-xs text-muted-foreground">({sp.completed}/{sp.total})</span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden flex bg-muted">
                    {sp.completed > 0 && (
                      <div className="bg-primary h-full transition-all" style={{ width: `${(sp.completed / sp.total) * 100}%` }} />
                    )}
                    {sp.failed > 0 && (
                      <div className="bg-destructive h-full transition-all" style={{ width: `${(sp.failed / sp.total) * 100}%` }} />
                    )}
                    {sp.skipped > 0 && (
                      <div className="bg-muted-foreground/30 h-full transition-all" style={{ width: `${(sp.skipped / sp.total) * 100}%` }} />
                    )}
                  </div>
                  {(sp.failed > 0 || sp.skipped > 0) && (
                    <div className="flex gap-3 text-xs pl-7">
                      {sp.scheduled > 0 && <span className="text-primary">{sp.scheduled} queued</span>}
                      {sp.failed > 0 && <span className="text-destructive">{sp.failed} failed</span>}
                      {sp.skipped > 0 && <span className="text-muted-foreground">{sp.skipped} skipped</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Right: Recent Activity */}
        {recentRuns.length > 0 && (
          <section>
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-4 pt-4 pb-2">
                <SectionHeader icon={Activity} label="Recent Activity" />
              </div>
              <div className="divide-y divide-border">
              {recentRuns.map(run => {
                const StatusIcon = STATUS_ICONS[run.status] || Clock;
                const statusColor = STATUS_COLORS[run.status] || "text-muted-foreground";
                const timeStr = run.completedAt
                  ? formatTimeAgo(run.completedAt)
                  : run.status === "scheduled"
                    ? `scheduled ${formatTimeAgo(run.scheduledAt)}`
                    : formatTimeAgo(run.scheduledAt);
                return (
                  <div key={run.id} className="flex items-center gap-3 px-4 py-3">
                    <StatusIcon className={cn("w-4 h-4 shrink-0", statusColor)} />
                    <span className="text-sm text-foreground truncate flex-1">{run.stepName}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{timeStr}</span>
                  </div>
                );
              })}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ── Row 4: Top Clicked Links (full width) ── */}
      <section>
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-5 pt-4 pb-2">
            <SectionHeader icon={Link2} label="Top Clicked Links" />
          </div>
          {topLinks.length > 0 ? (
            <div className="divide-y divide-border">
              {topLinks.map((link, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/50 transition-colors">
                  <span className="text-xs font-mono text-muted-foreground w-5 text-right shrink-0">{i + 1}</span>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline truncate flex-1 min-w-0 flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{link.url}</span>
                  </a>
                  <span className="text-xs font-semibold text-muted-foreground shrink-0 bg-muted px-2.5 py-0.5 rounded-full">
                    {link.count} click{link.count !== 1 ? "s" : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center px-5 py-6">No link clicks tracked yet</p>
          )}
        </div>
      </section>
    </div>
  );
};

/* ── Section header ── */
const SectionHeader = ({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) => (
  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted">
      <Icon className="w-3 h-3" />
    </span>
    {label}
  </p>
);

/* ── Rate bar ── */
const RateBar = ({ label, value, colorClass, warning }: { label: string; value: number; colorClass: string; warning?: boolean }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("font-semibold text-foreground", warning && "text-destructive")}>{value}%</span>
    </div>
    <div className="h-2 rounded-full bg-muted overflow-hidden">
      <div className={cn("h-full rounded-full transition-all", colorClass)} style={{ width: `${Math.min(value, 100)}%` }} />
    </div>
  </div>
);

export default FlowAnalyticsPanel;
