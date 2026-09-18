import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  Mail, Send, Eye, MousePointerClick, Loader2, Search,
  ArrowUpRight, Clock, Filter, ExternalLink, User,
} from "lucide-react";

type ActivityType = "all" | "sent" | "received" | "opened" | "clicked";
type DateRange = "today" | "7d" | "30d" | "all";
interface EmailRow {
  id: string;
  subject: string | null;
  sender: string;
  recipient: string;
  direction: string;
  opens_count: number;
  clicks_count: number;
  last_opened_at: string | null;
  last_clicked_at: string | null;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
  client_id: string | null;
}

interface Client {
  id: string;
  first_name: string;
  last_name: string;
}

interface ActivityEvent {
  id: string;
  type: "sent" | "received" | "opened" | "clicked";
  email: EmailRow;
  timestamp: string;
  client?: Client;
  latestClick?: { url: string; at: string };
}

interface ClickEvent {
  email_id: string;
  clicked_url: string;
  clicked_at: string;
}

const FILTER_OPTIONS: { value: ActivityType; label: string; icon: React.ReactNode }[] = [
  { value: "all", label: "All", icon: <Clock className="w-3 h-3" /> },
  { value: "sent", label: "Sent", icon: <Send className="w-3 h-3" /> },
  { value: "received", label: "Received", icon: <Mail className="w-3 h-3" /> },
  { value: "opened", label: "Opened", icon: <Eye className="w-3 h-3" /> },
  { value: "clicked", label: "Clicked", icon: <MousePointerClick className="w-3 h-3" /> },
];

const PAGE_SIZE = 200;

const rangeCutoffIso = (range: DateRange): string | null => {
  const now = Date.now();
  switch (range) {
    case "today": {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();
    }
    case "7d": return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    case "30d": return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    default: return null;
  }
};

const EmailActivityLog = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [clients, setClients] = useState<Map<string, Client>>(new Map());
  const [latestClicks, setLatestClicks] = useState<Map<string, { url: string; at: string }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ActivityType>("all");
  const [dateRange, setDateRange] = useState<DateRange>("7d");
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchPage = useCallback(async (pageNum: number, append = false) => {
    if (!user) return;
    if (append) setLoadingMore(true); else setLoading(true);

    const from = pageNum * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from("emails")
      .select("id, subject, sender, recipient, direction, opens_count, clicks_count, last_opened_at, last_clicked_at, sent_at, received_at, created_at, client_id");

    const cutoff = rangeCutoffIso(dateRange);
    if (cutoff) query = query.gte("created_at", cutoff);

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      console.error("Activity log fetch error:", error);
      setLoadError(
        error.code === "57014"
          ? "That range is too large to load. Try a shorter time range."
          : "Couldn't load email activity. Please try again."
      );
      setLoading(false);
      setLoadingMore(false);
      return;
    }

    setLoadError(null);
    const rows = (data || []) as EmailRow[];
    if (append) {
      setEmails(prev => [...prev, ...rows]);
      setTotalCount(prev => prev + rows.length);
    } else {
      setEmails(rows);
      setTotalCount(rows.length);
    }
    setHasMore(rows.length === PAGE_SIZE);

    const clientIds = [...new Set(rows.map(e => e.client_id).filter(Boolean))] as string[];
    if (clientIds.length > 0) {
      const { data: cd } = await supabase
        .from("clients")
        .select("id, first_name, last_name")
        .in("id", clientIds);
      if (cd) {
        setClients(prev => {
          const next = new Map(prev);
          cd.forEach(c => next.set(c.id, c as Client));
          return next;
        });
      }
    }
    // Fetch click events for emails with clicks — only keep the LATEST per email
    const clickedEmailIds = rows.filter(e => e.clicks_count > 0).map(e => e.id);
    if (clickedEmailIds.length > 0) {
      const { data: clicks } = await (supabase.from("email_click_events") as any)
        .select("email_id, clicked_url, clicked_at")
        .in("email_id", clickedEmailIds)
        .order("clicked_at", { ascending: false });
      if (clicks) {
        setLatestClicks(prev => {
          const next = new Map(prev);
          for (const c of clicks as ClickEvent[]) {
            // ordered desc — first occurrence per email_id is the latest
            if (!next.has(c.email_id)) {
              next.set(c.email_id, { url: c.clicked_url, at: c.clicked_at });
            }
          }
          return next;
        });
      }
    }

    setLoading(false);
    setLoadingMore(false);
  }, [user, dateRange]);

  const fetchData = useCallback(() => {
    setPage(0);
    return fetchPage(0);
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchPage(nextPage, true);
  }, [page, fetchPage]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Realtime subscription for live updates
  useEffect(() => {
    const channel = supabase
      .channel('email-activity-log')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'emails' }, () => {
        fetchData();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchData]);


  // Navigate to the contact's card. If we don't already have client_id,
  // look up the contact by recipient email.
  const goToContact = useCallback(async (activity: ActivityEvent) => {
    const directId = activity.email.client_id;
    if (directId) {
      navigate(`/admin/clients/${directId}`);
      return;
    }
    // Pick the appropriate email address based on direction
    const lookupEmail = activity.type === "received"
      ? activity.email.sender
      : activity.email.recipient;
    if (!lookupEmail) {
      toast.error("No contact info available");
      return;
    }
    const { data, error } = await supabase
      .from("clients")
      .select("id")
      .eq("email", lookupEmail.toLowerCase())
      .limit(1)
      .maybeSingle();
    if (error || !data) {
      toast.error(`No contact found for ${lookupEmail}`);
      return;
    }
    navigate(`/admin/clients/${data.id}`);
  }, [navigate]);


  // Build activity events from emails
  const activities = useMemo(() => {
    const events: ActivityEvent[] = [];

    for (const email of emails) {
      const client = email.client_id ? clients.get(email.client_id) : undefined;

      if (email.direction === "outbound") {
        events.push({
          id: `${email.id}-sent`,
          type: "sent",
          email,
          timestamp: email.sent_at || email.created_at,
          client,
        });
      } else {
        events.push({
          id: `${email.id}-received`,
          type: "received",
          email,
          timestamp: email.received_at || email.created_at,
          client,
        });
      }

      if (email.opens_count > 0 && email.last_opened_at) {
        events.push({
          id: `${email.id}-opened`,
          type: "opened",
          email,
          timestamp: email.last_opened_at,
          client,
        });
      }

      if (email.clicks_count > 0 && email.last_clicked_at) {
        events.push({
          id: `${email.id}-clicked`,
          type: "clicked",
          email,
          timestamp: email.last_clicked_at,
          client,
          latestClick: latestClicks.get(email.id),
        });
      }
    }

    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return events;
  }, [emails, clients, latestClicks]);

  const q = search.toLowerCase().trim();

  // Date range cutoff
  const dateCutoff = useMemo(() => {
    const now = new Date();
    switch (dateRange) {
      case "today": {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return start.getTime();
      }
      case "7d": return now.getTime() - 7 * 24 * 60 * 60 * 1000;
      case "30d": return now.getTime() - 30 * 24 * 60 * 60 * 1000;
      default: return 0;
    }
  }, [dateRange]);

  // Type-filtered (before date, for total count)
  const typeFiltered = useMemo(() => {
    let list = activities;
    if (filter !== "all") {
      list = list.filter(a => a.type === filter);
    }
    if (q) {
      list = list.filter(a =>
        (a.email.subject && a.email.subject.toLowerCase().includes(q)) ||
        a.email.sender.toLowerCase().includes(q) ||
        a.email.recipient.toLowerCase().includes(q) ||
        (a.client && `${a.client.first_name} ${a.client.last_name}`.toLowerCase().includes(q))
      );
    }
    return list;
  }, [activities, filter, q]);

  // All activities within the selected date range (for denominator)
  const dateFiltered = useMemo(() => {
    if (dateRange === "all") return activities;
    return activities.filter(a => new Date(a.timestamp).getTime() >= dateCutoff);
  }, [activities, dateRange, dateCutoff]);

  // Final filtered with date + type + search
  const filtered = useMemo(() => {
    if (dateRange === "all") return typeFiltered;
    return typeFiltered.filter(a => new Date(a.timestamp).getTime() >= dateCutoff);
  }, [typeFiltered, dateRange, dateCutoff]);

  const dateRangeLabel = dateRange === "today" ? "today" : dateRange === "7d" ? "last 7 days" : dateRange === "30d" ? "last 30 days" : "";

  const DATE_OPTIONS: { value: DateRange; label: string }[] = [
    { value: "all", label: "All time" },
    { value: "today", label: "Today" },
    { value: "7d", label: "7 days" },
    { value: "30d", label: "30 days" },
  ];

  const typeConfig = {
    sent: { icon: <Send className="w-3.5 h-3.5" />, label: "Sent", color: "text-primary", bg: "bg-primary/10" },
    received: { icon: <Mail className="w-3.5 h-3.5" />, label: "Received", color: "text-blue-600", bg: "bg-blue-100 dark:bg-blue-950/30" },
    opened: { icon: <Eye className="w-3.5 h-3.5" />, label: "Opened", color: "text-emerald-600", bg: "bg-emerald-100 dark:bg-emerald-950/30" },
    clicked: { icon: <MousePointerClick className="w-3.5 h-3.5" />, label: "Clicked", color: "text-amber-600", bg: "bg-amber-100 dark:bg-amber-950/30" },
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Filters */}
      <div className="px-4 py-3 border-b space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {FILTER_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setFilter(opt.value)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  filter === opt.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.icon}
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {DATE_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setDateRange(opt.value)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  dateRange === opt.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Search activity…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-8 text-sm"
            />
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
            <span className="font-semibold text-foreground">{filtered.length}</span> / {dateFiltered.length.toLocaleString()}{dateRangeLabel ? ` ${dateRangeLabel}` : " total"}
          </span>
        </div>
      </div>

      {/* Activity list */}
      <div className="flex-1 overflow-y-auto">
        {loadError ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
            <Clock className="w-8 h-8 opacity-40" />
            <p className="text-sm">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => fetchData()}>Try again</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Clock className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-sm">{q ? "No activity matches your search" : "No email activity yet"}</p>
          </div>
        ) : (
          <div className="divide-y">
            {filtered.map((activity) => {
              const cfg = typeConfig[activity.type];
              return (
                <div
                  key={activity.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => goToContact(activity)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      goToContact(activity);
                    }
                  }}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors cursor-pointer"
                >
                  {/* Icon */}
                  <div className={`mt-0.5 flex items-center justify-center w-7 h-7 rounded-full shrink-0 ${cfg.bg} ${cfg.color}`}>
                    {cfg.icon}
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${cfg.color} border-current/20`}>
                        {cfg.label}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {formatTime(activity.timestamp)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">
                      {activity.email.subject || "(no subject)"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {activity.type === "sent" || activity.type === "opened" || activity.type === "clicked"
                        ? `To: ${activity.email.recipient}`
                        : `From: ${activity.email.sender}`}
                    </p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {activity.client && (
                        <span className="text-[11px] text-muted-foreground inline-flex items-center gap-0.5">
                          <User className="w-2.5 h-2.5" />
                          {activity.client.first_name} {activity.client.last_name}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); goToContact(activity); }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted px-1.5 py-0.5 rounded border border-border/60 transition-colors"
                      >
                        Go to contact
                        <ArrowUpRight className="w-2.5 h-2.5" />
                      </button>
                    </div>

                    {/* Extra engagement info for opened/clicked */}
                    {(activity.type === "opened" || activity.type === "clicked") && (
                      <div className="flex items-center gap-2 mt-1">
                        {activity.email.opens_count > 0 && (
                          <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                            <Eye className="w-2.5 h-2.5" /> {activity.email.opens_count}
                          </span>
                        )}
                        {activity.email.clicks_count > 0 && (
                          <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                            <MousePointerClick className="w-2.5 h-2.5" /> {activity.email.clicks_count}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Latest clicked URL — compact single-line */}
                    {activity.type === "clicked" && activity.latestClick && (
                      <a
                        href={activity.latestClick.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={activity.latestClick.url}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline max-w-full"
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{activity.latestClick.url.replace(/^https?:\/\//, "")}</span>
                      </a>
                    )}
                  </div>

                  {/* Timestamp */}
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0 mt-1">
                    {new Date(activity.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
              );
            })}
            {hasMore && (
              <div className="p-4 text-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="gap-1.5"
                >
                  {loadingMore ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Load more ({totalCount - emails.length} remaining)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailActivityLog;
