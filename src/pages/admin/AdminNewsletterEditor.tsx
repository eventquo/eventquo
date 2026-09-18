import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, Send, CalendarClock, Mail, Sparkles, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import EmailBuilder from "@/components/admin/email-builder/EmailBuilder";
import { renderToHtml } from "@/components/admin/email-builder/renderToHtml";
import { EmailTemplateData } from "@/components/admin/email-builder/types";
import { createDefaultTemplate } from "@/components/admin/email-builder/defaults";

type ScheduleType = "now" | "scheduled" | "recurring";
type RecurrenceFreq = "daily" | "weekly" | "monthly";

interface Newsletter {
  id: string;
  name: string;
  subject: string;
  preview_text: string | null;
  builder_data: EmailTemplateData | null;
  html_body: string | null;
  from_name: string | null;
  from_email: string | null;
  reply_to: string | null;
  list_ids: string[];
  status: string;
  schedule_type: ScheduleType;
  scheduled_at: string | null;
  timezone: string;
  recurrence: { frequency?: RecurrenceFreq; interval?: number } | null;
  daily_send_limit: number | null;
  slow_send_enabled: boolean | null;
  slow_send_hours: number | null;
  pending_contact_ids: string[];
  last_batch_id: string | null;
  last_run_at: string | null;
}

const AdminNewsletterEditorInner = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { orgId } = useOrgId();
  const [nl, setNl] = useState<Newsletter | null>(null);
  const [lists, setLists] = useState<{ id: string; name: string; contact_count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState("setup");
  const [showBuilder, setShowBuilder] = useState(false);

  useEffect(() => {
    if (!id || !orgId) return;
    (async () => {
      setLoading(true);
      const [{ data: nlData }, { data: listData }] = await Promise.all([
        (supabase.from("newsletters" as any).select("*").eq("id", id).maybeSingle() as any),
        (supabase.from("newsletter_lists" as any)
          .select("id, name, contact_count").eq("org_id", orgId).order("name") as any),
      ]);
      setNl(nlData as any);
      setLists((listData as any) || []);
      setLoading(false);
    })();
  }, [id, orgId]);

  const update = (patch: Partial<Newsletter>) => setNl((prev) => prev ? { ...prev, ...patch } : prev);

  const save = async () => {
    if (!nl || !id) return;
    setSaving(true);
    const { error } = await (supabase.from("newsletters" as any).update({
      name: nl.name, subject: nl.subject, preview_text: nl.preview_text,
      builder_data: nl.builder_data as any, html_body: nl.html_body,
      from_name: nl.from_name, from_email: nl.from_email, reply_to: nl.reply_to,
      list_ids: nl.list_ids, schedule_type: nl.schedule_type,
      scheduled_at: nl.scheduled_at, timezone: nl.timezone,
      recurrence: nl.recurrence as any,
      daily_send_limit: nl.daily_send_limit,
      slow_send_enabled: nl.slow_send_enabled ?? false,
      slow_send_hours: nl.slow_send_hours,
    } as any).eq("id", id) as any);
    setSaving(false);
    if (error) { toast.error("Save failed"); return; }
    toast.success("Saved");
  };

  const schedule = async () => {
    if (!nl || !id) return;
    if (!nl.subject.trim()) { toast.error("Subject required"); return; }
    if (nl.list_ids.length === 0) { toast.error("Pick at least one list"); return; }
    if (nl.schedule_type !== "now" && !nl.scheduled_at) { toast.error("Pick a date/time"); return; }
    await save();
    const nextAt = nl.schedule_type === "now" ? new Date().toISOString() : nl.scheduled_at;
    const { error } = await (supabase.from("newsletters" as any).update({
      status: "scheduled", next_run_at: nextAt,
    } as any).eq("id", id) as any);
    if (error) { toast.error("Failed to schedule"); return; }
    if (nl.schedule_type === "now") {
      await sendNow();
    } else {
      toast.success("Scheduled");
      navigate("/admin/newsletters");
    }
  };

  const sendNow = async () => {
    if (!nl || !id) return;
    if (!nl.subject.trim()) { toast.error("Subject required"); return; }
    if (nl.list_ids.length === 0) { toast.error("Pick at least one list"); return; }
    await save();
    setSending(true);
    const startedAt = Date.now();
    const { data, error } = await supabase.functions.invoke("send-newsletter", { body: { newsletter_id: id } });
    if (error) {
      // The send may have completed server-side even though the response didn't come back.
      let recovered: { batch_id: string; count: number } | null = null;
      for (let i = 0; i < 6 && !recovered; i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const { data: row } = await (supabase.from("newsletters" as any)
          .select("last_batch_id, last_run_at").eq("id", id).maybeSingle() as any);
        const lb = (row as any)?.last_batch_id;
        const lr = (row as any)?.last_run_at ? new Date((row as any).last_run_at).getTime() : 0;
        if (lb && lr >= startedAt - 60000) {
          const { data: b } = await (supabase.from("email_batches" as any)
            .select("total_count").eq("id", lb).maybeSingle() as any);
          recovered = { batch_id: lb, count: (b as any)?.total_count ?? 0 };
        }
      }
      setSending(false);
      if (recovered) {
        toast.success(`Newsletter is sending to ${recovered.count} recipients`, {
          action: { label: "View report", onClick: () => navigate(`/admin/batches/${recovered!.batch_id}`) },
          duration: 10000,
        });
        navigate("/admin/newsletters");
        return;
      }
      toast.error("Send failed: " + error.message);
      return;
    }
    setSending(false);
    const batchId = (data as any)?.batch_id;
    toast.success(`Newsletter sent to ${(data as any)?.recipient_count ?? 0} recipients`, {
      action: batchId ? { label: "View report", onClick: () => navigate(`/admin/batches/${batchId}`) } : undefined,
      duration: 10000,
    });
    navigate("/admin/newsletters");
  };

  if (loading || !nl) {
    return <div className="p-6 flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>;
  }

  if (showBuilder) {
    return (
      <EmailBuilder
        initialData={nl.builder_data || createDefaultTemplate()}
        templateName={nl.name}
        templateSubject={nl.subject}
        onSave={async ({ name, subject, body, builderData }) => {
          update({ name, subject, builder_data: builderData, html_body: body });
          await (supabase.from("newsletters" as any).update({
            name, subject, builder_data: builderData as any, html_body: body,
          } as any).eq("id", id!) as any);
          toast.success("Design saved");
          setShowBuilder(false);
        }}
        onClose={() => setShowBuilder(false)}
        saving={false}
      />
    );
  }

  const listMap = new Map(lists.map((l) => [l.id, l]));
  const recipientTotal = nl.list_ids.reduce((sum, lid) => sum + (listMap.get(lid)?.contact_count || 0), 0);

  return (
    <div className="min-h-screen bg-transparent">
      <div className="pb-6">
        <AdminPageHeader
          title={nl.name || "Untitled newsletter"}
          subtitle="Design your newsletter, pick your audience, and choose when to send."
          icon={Mail}
          backTo="/admin/newsletters"
          backLabel="Back to Newsletters"
        >
          <Button variant="outline" size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
            Save draft
          </Button>
          <Button size="sm" onClick={schedule} disabled={sending}>
            {sending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> :
              nl.schedule_type === "now" ? <Send className="w-4 h-4 mr-1.5" /> : <CalendarClock className="w-4 h-4 mr-1.5" />}
            {nl.schedule_type === "now" ? "Send now" : nl.schedule_type === "scheduled" ? "Schedule send" : "Start recurring"}
          </Button>
        </AdminPageHeader>

        <Tabs value={tab} onValueChange={setTab} className="mt-2 min-w-0 px-3 sm:px-6 lg:px-8">
        <TabsList>
          <TabsTrigger value="setup">Setup</TabsTrigger>
          <TabsTrigger value="audience">Audience</TabsTrigger>
          <TabsTrigger value="design">Design</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
        </TabsList>

        <TabsContent value="setup" className="mt-4 space-y-3 max-w-2xl">
          <div>
            <Label>Newsletter name (internal)</Label>
            <Input value={nl.name} onChange={(e) => update({ name: e.target.value })} />
          </div>
          <div>
            <Label>Subject line</Label>
            <Input value={nl.subject} onChange={(e) => update({ subject: e.target.value })} placeholder="What recipients see in their inbox" />
          </div>
          <div>
            <Label>Preview text</Label>
            <Input value={nl.preview_text || ""} onChange={(e) => update({ preview_text: e.target.value })} placeholder="Short teaser shown after the subject" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>From name (optional)</Label>
              <Input value={nl.from_name || ""} onChange={(e) => update({ from_name: e.target.value })} />
            </div>
            <div>
              <Label>Reply-to (optional)</Label>
              <Input type="email" value={nl.reply_to || ""} onChange={(e) => update({ reply_to: e.target.value })} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="audience" className="mt-4 space-y-3 max-w-2xl">
          <div className="flex items-center justify-between">
            <Label className="text-base">Newsletter lists</Label>
            <Link to="/admin/newsletters/lists" className="text-xs text-primary hover:underline">Manage lists</Link>
          </div>
          {lists.length === 0 ? (
            <p className="text-sm text-muted-foreground">No lists yet. <Link to="/admin/newsletters/lists" className="text-primary underline">Create one</Link>.</p>
          ) : (
            <div className="rounded-lg border border-border divide-y divide-border">
              {lists.map((l) => {
                const checked = nl.list_ids.includes(l.id);
                return (
                  <label key={l.id} className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/40">
                    <Checkbox checked={checked} onCheckedChange={(v) => {
                      const set = new Set(nl.list_ids);
                      if (v) set.add(l.id); else set.delete(l.id);
                      update({ list_ids: Array.from(set) });
                    }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{l.name}</p>
                      <p className="text-xs text-muted-foreground">{l.contact_count} contacts</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
          <div className="rounded-md bg-muted/50 p-3 text-sm">
            <span className="font-medium">Estimated recipients: </span>{recipientTotal}
            <p className="text-xs text-muted-foreground mt-0.5">Duplicates across lists are automatically removed at send time. Unsubscribed contacts are skipped.</p>
          </div>
        </TabsContent>

        <TabsContent value="design" className="mt-4 max-w-3xl">
          <div className="rounded-lg border border-border bg-transparent p-6 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-primary mx-auto" />
            <h3 className="text-base font-semibold">Branded email design</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Open the drag-and-drop email builder to design your newsletter. Use QuoAI to generate a branded layout in seconds.
            </p>
            <Button onClick={() => setShowBuilder(true)}>Open designer</Button>
            {nl.html_body && (
              <div className="mt-4 pt-4 border-t border-border">
                <p className="text-xs text-muted-foreground mb-2">Current preview</p>
                <iframe
                  title="Preview"
                  srcDoc={nl.html_body}
                  className="w-full h-96 rounded border border-border bg-white"
                  sandbox=""
                />
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="schedule" className="mt-4 space-y-4 max-w-2xl">
          <div className="grid grid-cols-3 gap-2">
            {(["now", "scheduled", "recurring"] as ScheduleType[]).map((t) => (
              <button
                key={t}
                onClick={() => update({ schedule_type: t })}
                className={`rounded-lg border p-4 text-left transition ${nl.schedule_type === t ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}
              >
                <p className="text-sm font-medium capitalize">{t === "now" ? "Send now" : t === "scheduled" ? "Schedule" : "Recurring"}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t === "now" ? "Send immediately" : t === "scheduled" ? "Pick a date & time" : "Send on a schedule"}
                </p>
              </button>
            ))}
          </div>

          {nl.schedule_type !== "now" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Send at</Label>
                <Input
                  type="datetime-local"
                  value={nl.scheduled_at ? new Date(nl.scheduled_at).toISOString().slice(0, 16) : ""}
                  onChange={(e) => update({ scheduled_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                />
              </div>
              <div>
                <Label>Timezone</Label>
                <Input value={nl.timezone} onChange={(e) => update({ timezone: e.target.value })} placeholder="e.g. America/New_York" />
              </div>
            </div>
          )}

          {nl.schedule_type === "recurring" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Frequency</Label>
                <Select
                  value={nl.recurrence?.frequency || "weekly"}
                  onValueChange={(v) => update({ recurrence: { ...(nl.recurrence || {}), frequency: v as RecurrenceFreq } })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Every</Label>
                <Input
                  type="number"
                  min={1}
                  value={nl.recurrence?.interval || 1}
                  onChange={(e) => update({ recurrence: { ...(nl.recurrence || {}), interval: parseInt(e.target.value) || 1 } })}
                />
              </div>
            </div>
          )}

          <div className="rounded-lg border border-border p-4 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label className="text-base">Slow send (cool down)</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Spread this send evenly over a period of time instead of sending everything at once. Better for deliverability on large lists.
                </p>
              </div>
              <Switch
                checked={!!nl.slow_send_enabled}
                onCheckedChange={(v) => update({ slow_send_enabled: v, slow_send_hours: v ? (nl.slow_send_hours ?? 4) : nl.slow_send_hours })}
              />
            </div>
            {nl.slow_send_enabled && (
              <div className="space-y-1.5">
                <Label>Send over</Label>
                <Select
                  value={String(nl.slow_send_hours ?? 4)}
                  onValueChange={(v) => update({ slow_send_hours: parseFloat(v) })}
                >
                  <SelectTrigger className="max-w-[220px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0.5">30 minutes</SelectItem>
                    <SelectItem value="1">1 hour</SelectItem>
                    <SelectItem value="2">2 hours</SelectItem>
                    <SelectItem value="4">4 hours</SelectItem>
                    <SelectItem value="8">8 hours</SelectItem>
                    <SelectItem value="12">12 hours</SelectItem>
                    <SelectItem value="24">24 hours</SelectItem>
                    <SelectItem value="48">2 days</SelectItem>
                  </SelectContent>
                </Select>
                {recipientTotal > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Roughly {Math.max(1, Math.round(recipientTotal / Math.max(1, (nl.slow_send_hours ?? 4))))} emails per hour.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border p-4 space-y-2">
            <Label>Daily send limit (optional)</Label>
            <p className="text-xs text-muted-foreground">
              Cap how many emails go out per day. Larger newsletters automatically resume the next day until every recipient is sent. Leave blank to send all at once.
            </p>
            <Input
              type="number"
              min={1}
              placeholder="e.g. 200"
              value={nl.daily_send_limit ?? ""}
              onChange={(e) => {
                const v = e.target.value.trim();
                update({ daily_send_limit: v === "" ? null : Math.max(1, parseInt(v) || 1) });
              }}
              className="max-w-[200px]"
            />
            {nl.pending_contact_ids && nl.pending_contact_ids.length > 0 && (
              <p className="text-xs text-amber-600 mt-2">
                {nl.pending_contact_ids.length} recipient{nl.pending_contact_ids.length === 1 ? "" : "s"} remaining — the next batch runs at {nl.scheduled_at ? new Date(nl.scheduled_at).toLocaleString() : "the next scheduled time"}.
              </p>
            )}
          </div>

          {nl.last_run_at && (
            <div className="rounded-md bg-muted/50 p-3 text-sm">
              Last sent {new Date(nl.last_run_at).toLocaleString()}.{" "}
              {nl.last_batch_id && <Link to={`/admin/batches/${nl.last_batch_id}`} className="text-primary underline">View report</Link>}
            </div>
          )}
        </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

const AdminNewsletterEditor = () => (
  <UpgradeGate minTier="package_two" featureName="Newsletters">
    <AdminNewsletterEditorInner />
  </UpgradeGate>
);

export default AdminNewsletterEditor;
