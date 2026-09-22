import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Send, Eye, MousePointerClick, AlertTriangle, UserMinus, ExternalLink, Loader2, CheckCircle2, XCircle, Clock, Mail, ChevronLeft, FileText, OctagonX, PauseCircle, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { toast } from "sonner";


interface Batch {
  id: string;
  subject: string;
  total_count: number;
  sent_count: number;
  status: string;
  created_at: string;
  completed_at: string | null;
  body?: string | null;
  preview_text?: string | null;
}

interface Recipient {
  id: string;
  email: string;
  client_id: string | null;
  status: string;
  error: string | null;
  email_id: string | null;
  sent_at: string | null;
}

interface EmailRow {
  id: string;
  recipient: string;
  client_id: string | null;
  opens_count: number;
  clicks_count: number;
  last_opened_at: string | null;
  last_clicked_at: string | null;
  bounced_at: string | null;
  bounce_reason: string | null;
}

interface TopLink {
  clicked_url: string;
  click_count: number;
  unique_recipients: number;
}

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

const buildComplianceFooter = (org: { name?: string | null; mailing_address?: string | null; contact_email?: string | null } | null) => {
  const companyName = org?.name || "";
  const infoLine = [companyName, org?.mailing_address, org?.contact_email].filter(Boolean).join(" · ");
  return `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e5e5;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td style="text-align:center;padding:16px 24px;">
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0 0 6px 0;line-height:1.5;">${infoLine}</p>
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0;line-height:1.5;">
        You received this email because you are a contact of ${companyName || "this organization"}.
        <a href="#" style="color:#999999;text-decoration:underline;">Unsubscribe</a>
      </p>
    </td></tr>
  </table>
</div>`;
};

const injectFooter = (html: string, footer: string) => {
  if (html.includes("</body>")) {
    const bodyCloseIdx = html.lastIndexOf("</body>");
    const beforeBody = html.substring(0, bodyCloseIdx);
    const lastTableClose = beforeBody.lastIndexOf("</table>");
    if (lastTableClose > 0) {
      const secondLastTableClose = beforeBody.lastIndexOf("</table>", lastTableClose - 1);
      if (secondLastTableClose > 0) {
        const insertAt = secondLastTableClose + "</table>".length;
        return html.substring(0, insertAt) + footer + html.substring(insertAt);
      }
    }
    return html.replace("</body>", footer + "</body>");
  }
  return html + footer;
};

const AdminBatchReport = () => {
  const { batchId } = useParams<{ batchId: string }>();
  const navigate = useNavigate();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [emails, setEmails] = useState<EmailRow[]>([]);
  const [topLinks, setTopLinks] = useState<TopLink[]>([]);
  const [unsubEmails, setUnsubEmails] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  type StatusFilter = "all" | "sent" | "opened" | "clicked" | "bounced" | "unsubscribed" | "pending" | "failed";
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [org, setOrg] = useState<{ name?: string | null; mailing_address?: string | null; contact_email?: string | null } | null>(null);
  const [stopping, setStopping] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [resending, setResending] = useState(false);
  const recipientsRef = useRef<HTMLDivElement | null>(null);

  const pauseSend = async () => {
    if (!batchId) return;
    setPausing(true);
    const { error } = await (supabase.from("email_batches" as any).update({ status: "paused" } as any).eq("id", batchId) as any);
    setPausing(false);
    if (error) { toast.error("Could not pause: " + error.message); return; }
    toast.success("Send paused — edit the email, then resend to everyone left");
    fetchAll();
  };

  const openEditor = () => {
    setEditSubject(batch?.subject || "");
    setEditBody(batch?.body || "");
    setEditOpen(true);
  };

  const resendRemaining = async () => {
    if (!batchId) return;
    setResending(true);
    const { data, error } = await supabase.functions.invoke("restart-batch", {
      body: { batch_id: batchId, subject: editSubject, body: editBody },
    });
    setResending(false);
    const errMsg = (error as any)?.message || (data as any)?.error;
    if (errMsg || !(data as any)?.batch_id) {
      toast.error((data as any)?.error || "Could not start the new send");
      return;
    }
    setEditOpen(false);
    toast.success(`New send started for ${(data as any).recipient_count} remaining contacts`);
    navigate(`/admin/batches/${(data as any).batch_id}`);
  };

  const stopSend = async () => {
    if (!batchId) return;
    if (!confirm("Stop this send? Emails already sent can't be recalled, but nothing further will go out.")) return;
    setStopping(true);
    const { error: bErr } = await (supabase.from("email_batches" as any).update({
      status: "cancelled",
      completed_at: new Date().toISOString(),
    } as any).eq("id", batchId) as any);
    if (bErr) {
      setStopping(false);
      toast.error("Could not stop the send: " + bErr.message);
      return;
    }
    await (supabase.from("email_batch_recipients" as any).update({
      status: "skipped", error: "Send stopped by user",
    } as any).eq("batch_id", batchId).eq("status", "pending") as any);
    // Halt any queued continuation of the newsletter that created this batch
    await (supabase.from("newsletters" as any).update({
      status: "paused", next_run_at: null, pending_contact_ids: [],
    } as any).eq("last_batch_id", batchId) as any);
    setStopping(false);
    toast.success("Send stopped — no further emails will go out");
    fetchAll();
  };

  const selectFilter = (f: StatusFilter) => {
    setStatusFilter((prev) => (prev === f ? "all" : f));
    requestAnimationFrame(() => {
      recipientsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const fetchAll = async () => {
    if (!batchId) return;

    const [batchRes, recRes, emailRes, linkRes] = await Promise.all([
      (supabase.from("email_batches" as any).select("*").eq("id", batchId).single() as any),
      (supabase.from("email_batch_recipients" as any)
        .select("id, email, client_id, status, error, email_id, sent_at")
        .eq("batch_id", batchId)
        .order("sort_order", { ascending: true })
        .limit(2000) as any),
      supabase.from("emails")
        .select("id, recipient, client_id, opens_count, clicks_count, last_opened_at, last_clicked_at, bounced_at, bounce_reason")
        .eq("batch_id", batchId)
        .limit(2000),
      (supabase.rpc("get_batch_top_links" as any, { p_batch_id: batchId }) as any),
    ]);

    setBatch(batchRes.data as Batch);
    setRecipients((recRes.data as Recipient[]) || []);
    setEmails((emailRes.data as EmailRow[]) || []);
    setTopLinks((linkRes.data as TopLink[]) || []);

    if (batchRes.data?.org_id) {
      const { data: orgRow } = await supabase
        .from("organizations")
        .select("name, mailing_address, contact_email")
        .eq("id", batchRes.data.org_id)
        .maybeSingle();
      setOrg((orgRow as any) || null);
    }

    // Pull unsubscribes for these recipients
    const allEmails = [...((recRes.data as Recipient[]) || []).map((r) => r.email)];
    if (allEmails.length > 0 && batchRes.data?.org_id) {
      const { data: unsubs } = await supabase
        .from("email_unsubscribe_tokens")
        .select("email, used_at")
        .eq("org_id", batchRes.data.org_id)
        .not("used_at", "is", null)
        .in("email", allEmails);
      setUnsubEmails(new Set((unsubs || []).map((u: any) => u.email)));
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
    if (!batchId) return;
    const channel = supabase
      .channel(`batch-report-${batchId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "email_batches", filter: `id=eq.${batchId}` }, () => fetchAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "email_batch_recipients", filter: `batch_id=eq.${batchId}` }, () => fetchAll())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [batchId]);

  // Stats
  const stats = useMemo(() => {
    const sent = recipients.filter((r) => r.status === "sent").length;
    const failed = recipients.filter((r) => r.status === "failed").length;
    const skipped = recipients.filter((r) => r.status === "skipped").length;
    const pending = recipients.filter((r) => r.status === "pending").length;
    const opened = emails.filter((e) => e.opens_count > 0).length;
    const clicked = emails.filter((e) => e.clicks_count > 0).length;
    const bounced = emails.filter((e) => e.bounced_at).length;
    const unsubscribed = emails.filter((e) => unsubEmails.has(e.recipient)).length;
    const openRate = sent > 0 ? Math.round((opened / sent) * 100) : 0;
    const clickRate = sent > 0 ? Math.round((clicked / sent) * 100) : 0;
    return { sent, failed, skipped, pending, opened, clicked, bounced, unsubscribed, openRate, clickRate };
  }, [recipients, emails, unsubEmails]);

  // Per-email lookup map
  const emailByRecipient = useMemo(() => {
    const m = new Map<string, EmailRow>();
    for (const e of emails) m.set(e.recipient, e);
    return m;
  }, [emails]);

  // Timeline: opens & clicks per hour for first 48h
  const timelineData = useMemo(() => {
    if (!batch) return [];
    const start = new Date(batch.created_at).getTime();
    const buckets: Record<string, { hour: string; Opens: number; Clicks: number }> = {};
    for (let h = 0; h < 48; h++) {
      const key = `+${h}h`;
      buckets[key] = { hour: key, Opens: 0, Clicks: 0 };
    }
    for (const e of emails) {
      if (e.last_opened_at) {
        const h = Math.floor((new Date(e.last_opened_at).getTime() - start) / 3600000);
        if (h >= 0 && h < 48) buckets[`+${h}h`].Opens++;
      }
      if (e.last_clicked_at) {
        const h = Math.floor((new Date(e.last_clicked_at).getTime() - start) / 3600000);
        if (h >= 0 && h < 48) buckets[`+${h}h`].Clicks++;
      }
    }
    return Object.values(buckets);
  }, [batch, emails]);

  // Filtered recipient table
  const filteredRecipients = useMemo(() => {
    return recipients.filter((r) => {
      if (search && !r.email.toLowerCase().includes(search.toLowerCase())) return false;
      const e = emailByRecipient.get(r.email);
      if (statusFilter === "sent") return r.status === "sent";
      if (statusFilter === "opened") return e && e.opens_count > 0;
      if (statusFilter === "clicked") return e && e.clicks_count > 0;
      if (statusFilter === "bounced") return e && !!e.bounced_at;
      if (statusFilter === "unsubscribed") return unsubEmails.has(r.email);
      if (statusFilter === "pending") return r.status === "pending";
      if (statusFilter === "failed") return r.status === "failed";
      return true;
    });
  }, [recipients, emailByRecipient, unsubEmails, search, statusFilter]);

  if (loading || !batch) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const isSending = batch.status === "sending" || batch.status === "queued";
  const progress = batch.total_count > 0 ? Math.round((batch.sent_count / batch.total_count) * 100) : 0;

  return (
    <div className="pt-6">
      <div className="space-y-4">
        <div className="rounded-2xl border border-border/60 bg-card px-5 py-4 shadow-sm flex items-center gap-4 flex-wrap">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="text-sm font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <Separator orientation="vertical" className="h-8 bg-border" />
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-icon-sky flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-foreground truncate leading-tight tracking-tight">{batch.subject || "(no subject)"}</h1>
              <p className="text-xs text-muted-foreground truncate leading-tight mt-0.5">
                Sent {fmtDate(batch.created_at)}{batch.completed_at ? ` · Completed ${fmtDate(batch.completed_at)}` : ""}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)} className="shrink-0 gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Preview email
          </Button>
          {isSending && (
            <Button variant="outline" size="sm" onClick={pauseSend} disabled={pausing} className="shrink-0 gap-1.5">
              {pausing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PauseCircle className="w-3.5 h-3.5" />}
              Pause send
            </Button>
          )}
          {isSending && (
            <Button variant="destructive" size="sm" onClick={stopSend} disabled={stopping} className="shrink-0 gap-1.5">
              {stopping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <OctagonX className="w-3.5 h-3.5" />}
              Stop send
            </Button>
          )}
          <span className={`px-3 py-1 rounded-full text-xs font-medium capitalize shrink-0 ${
            batch.status === "complete" ? "bg-icon-sage text-icon-mint" :
            isSending ? "bg-icon-sky text-primary" :
            batch.status === "failed" ? "bg-icon-rose text-destructive" :
            "bg-muted text-muted-foreground"
          }`}>{batch.status}</span>
        </div>

        {(batch.status === "paused" || batch.status === "cancelled") && (stats.pending + stats.skipped) > 0 && (
          <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-icon-blush flex items-center justify-center shrink-0">
              <PauseCircle className="w-4 h-4 text-icon-bpurple" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">
                {batch.status === "paused" ? "Send paused" : "Send stopped"} — {stats.pending + stats.skipped} contact{stats.pending + stats.skipped === 1 ? "" : "s"} haven't received this email
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Edit the email, then start a fresh send that only goes to the people still waiting. Nobody gets a duplicate.
              </p>
            </div>
            <Button size="sm" onClick={openEditor} className="shrink-0 gap-1.5">
              <Pencil className="w-3.5 h-3.5" /> Edit &amp; resend to remaining
            </Button>
          </div>
        )}

        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>Edit email and resend to remaining contacts</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 overflow-y-auto">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Subject</label>
                <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} placeholder="Subject" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Email content</label>
                <Textarea
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="font-mono text-xs h-64"
                />
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                This cancels the current send and starts a new one for the {stats.pending + stats.skipped} contact{stats.pending + stats.skipped === 1 ? "" : "s"} who haven't been emailed yet.
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditOpen(false)} disabled={resending}>Cancel</Button>
              <Button onClick={resendRemaining} disabled={resending || !editSubject.trim() || !editBody.trim()}>
                {resending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}
                Start new send
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
            <DialogHeader className="px-6 pt-6 pb-3 border-b">
              <DialogTitle className="truncate">{batch.subject || "(no subject)"}</DialogTitle>
              {batch.preview_text && (
                <p className="text-xs text-muted-foreground truncate">{batch.preview_text}</p>
              )}
            </DialogHeader>
            <div className="flex-1 overflow-hidden bg-muted/30">
              {batch.body ? (
                <iframe
                  title="Email preview"
                  srcDoc={injectFooter(batch.body, buildComplianceFooter(org))}
                  className="w-full h-[75vh] bg-white"
                  sandbox=""
                />
              ) : (
                <div className="p-8 text-center text-sm text-muted-foreground">No email content available for this batch.</div>
              )}
            </div>
          </DialogContent>
        </Dialog>


        {isSending && (
          <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
              <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending in background…</span>
              <span>{batch.sent_count} / {batch.total_count}</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        )}

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <StatCard icon={Send} label="Sent" value={stats.sent} bg="bg-icon-sky" color="text-primary" active={statusFilter === "sent"} onClick={() => selectFilter("sent")} />
        <StatCard icon={Eye} label="Opened" value={stats.opened} sub={`${stats.openRate}%`} bg="bg-icon-sage" color="text-icon-mint" active={statusFilter === "opened"} onClick={() => selectFilter("opened")} />
        <StatCard icon={MousePointerClick} label="Clicked" value={stats.clicked} sub={`${stats.clickRate}%`} bg="bg-icon-lavender" color="text-icon-bpurple" active={statusFilter === "clicked"} onClick={() => selectFilter("clicked")} />
        <StatCard icon={AlertTriangle} label="Bounced" value={stats.bounced} bg="bg-icon-rose" color="text-destructive" active={statusFilter === "bounced"} onClick={() => selectFilter("bounced")} />
        <StatCard icon={UserMinus} label="Unsubscribed" value={stats.unsubscribed} bg="bg-icon-blush" color="text-icon-bpurple" active={statusFilter === "unsubscribed"} onClick={() => selectFilter("unsubscribed")} />
        <StatCard icon={Clock} label="Pending" value={stats.pending} bg="bg-muted" color="text-muted-foreground" active={statusFilter === "pending"} onClick={() => selectFilter("pending")} />
      </div>

      {/* Timeline */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
        <h2 className="text-base font-serif font-semibold text-foreground mb-4">Engagement timeline (first 48 hours)</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="opens" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--icon-mint))" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="hsl(var(--icon-mint))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="clicks" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--icon-bpurple))" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="hsl(var(--icon-bpurple))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
              />
              <Area type="monotone" dataKey="Opens" stroke="hsl(var(--icon-mint))" fill="url(#opens)" strokeWidth={2} />
              <Area type="monotone" dataKey="Clicks" stroke="hsl(var(--icon-bpurple))" fill="url(#clicks)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top links */}
      <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm">
        <h2 className="text-base font-serif font-semibold text-foreground mb-4">Top clicked links</h2>
        {topLinks.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No links clicked yet.</p>
        ) : (
          <div className="space-y-2">
            {topLinks.map((l) => (
              <div key={l.clicked_url} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/50 transition-colors">
                <a href={l.clicked_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 min-w-0 text-sm text-foreground hover:text-primary truncate">
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{l.clicked_url}</span>
                </a>
                <div className="flex items-center gap-3 shrink-0 text-xs">
                  <span className="text-muted-foreground">{l.unique_recipients} {l.unique_recipients === 1 ? "person" : "people"}</span>
                  <span className="font-semibold text-foreground tabular-nums">{l.click_count} clicks</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Per-recipient table */}
      <div ref={recipientsRef} className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm scroll-mt-6">

        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <h2 className="text-base font-serif font-semibold text-foreground">Recipients ({filteredRecipients.length})</h2>
          <div className="flex items-center gap-2">
            <Input
              placeholder="Search email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-xs w-44"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="h-8 text-xs px-2 rounded-md border border-border bg-background text-foreground"
            >
              <option value="all">All</option>
              <option value="sent">Sent</option>
              <option value="opened">Opened</option>
              <option value="clicked">Clicked</option>
              <option value="bounced">Bounced</option>
              <option value="unsubscribed">Unsubscribed</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground border-b border-border">
                <th className="text-left font-medium py-2 px-2">Email</th>
                <th className="text-left font-medium py-2 px-2">Status</th>
                <th className="text-left font-medium py-2 px-2">Opens</th>
                <th className="text-left font-medium py-2 px-2">Clicks</th>
                <th className="text-left font-medium py-2 px-2">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecipients.slice(0, 200).map((r) => {
                const e = emailByRecipient.get(r.email);
                const unsubbed = unsubEmails.has(r.email);
                const lastActivity = e?.last_clicked_at || e?.last_opened_at || r.sent_at;
                return (
                  <tr key={r.id} className="border-b border-border/40 hover:bg-muted/30">
                    <td className="py-2.5 px-2 text-foreground truncate max-w-[260px]">{r.email}</td>
                    <td className="py-2.5 px-2">
                      <RecipientStatus recipient={r} email={e} unsubbed={unsubbed} />
                    </td>
                    <td className="py-2.5 px-2 text-foreground tabular-nums">{e?.opens_count ?? 0}</td>
                    <td className="py-2.5 px-2 text-foreground tabular-nums">{e?.clicks_count ?? 0}</td>
                    <td className="py-2.5 px-2 text-muted-foreground text-xs">{fmtDate(lastActivity ?? null)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredRecipients.length > 200 && (
            <p className="text-xs text-muted-foreground text-center pt-3">Showing 200 of {filteredRecipients.length}</p>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value, sub, bg, color, active, onClick }: {
  icon: React.ElementType; label: string; value: number; sub?: string; bg: string; color: string;
  active?: boolean; onClick?: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`text-left rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer ${
      active ? "border-primary ring-2 ring-primary/30" : "border-border/60"
    }`}
  >
    <div className={`w-9 h-9 rounded-xl ${bg} flex items-center justify-center mb-3`}>
      <Icon className={`w-4 h-4 ${color}`} />
    </div>
    <div className="flex items-baseline gap-1.5">
      <p className="text-2xl font-semibold text-foreground tabular-nums leading-none">{value}</p>
      {sub && <p className="text-xs font-medium text-muted-foreground">{sub}</p>}
    </div>
    <p className="text-xs text-muted-foreground mt-1.5">{label}</p>
  </button>
);

const RecipientStatus = ({ recipient, email, unsubbed }: { recipient: Recipient; email?: EmailRow; unsubbed: boolean }) => {
  if (unsubbed) return <Badge color="bg-icon-blush text-icon-bpurple"><UserMinus className="w-3 h-3" /> Unsubscribed</Badge>;
  if (email?.bounced_at) return <Badge color="bg-icon-rose text-destructive"><AlertTriangle className="w-3 h-3" /> Bounced</Badge>;
  if (recipient.status === "failed") return <Badge color="bg-icon-rose text-destructive"><XCircle className="w-3 h-3" /> Failed</Badge>;
  if (recipient.status === "skipped") return <Badge color="bg-muted text-muted-foreground">Skipped</Badge>;
  if (recipient.status === "pending") return <Badge color="bg-muted text-muted-foreground"><Clock className="w-3 h-3" /> Pending</Badge>;
  if (email && email.clicks_count > 0) return <Badge color="bg-icon-lavender text-icon-bpurple"><MousePointerClick className="w-3 h-3" /> Clicked</Badge>;
  if (email && email.opens_count > 0) return <Badge color="bg-icon-sage text-icon-mint"><Eye className="w-3 h-3" /> Opened</Badge>;
  return <Badge color="bg-icon-sky text-primary"><CheckCircle2 className="w-3 h-3" /> Sent</Badge>;
};

const Badge = ({ children, color }: { children: React.ReactNode; color: string }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${color}`}>{children}</span>
);

export default AdminBatchReport;
