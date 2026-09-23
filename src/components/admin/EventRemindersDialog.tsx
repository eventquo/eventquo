import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, Loader2, Mail, MessageSquare, Plus, Trash2, User, Users, Phone } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";

interface Reminder {
  id: string;
  channel: "email" | "sms";
  offset_minutes: number;
  recipients: string[];
  template: string | null;
  is_active: boolean;
  last_sent_at: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tripId: string;
  orgId: string | null;
  eventId?: string | null;
  blockId?: string | null;
  eventTitle?: string;
}

const OFFSET_PRESETS = [
  { label: "1 day before", value: -1440 },
  { label: "4 hours before", value: -240 },
  { label: "1 hour before", value: -60 },
  { label: "30 min before", value: -30 },
  { label: "15 min before", value: -15 },
  { label: "At start time", value: 0 },
];

type RecipientMode = "myself" | "vendors" | "custom";

interface VendorOpt { id: string; name: string; email: string | null; phone: string | null; }

export default function EventRemindersDialog({ open, onOpenChange, tripId, orgId, eventId, blockId, eventTitle }: Props) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ channel: "email" as "email" | "sms", offset_minutes: -60, recipients: "", template: "" });
  const [mode, setMode] = useState<RecipientMode>("myself");
  const [vendors, setVendors] = useState<VendorOpt[]>([]);
  const [selectedVendorIds, setSelectedVendorIds] = useState<Set<string>>(new Set());
  const [me, setMe] = useState<{ email: string | null; phone: string | null }>({ email: null, phone: null });

  const load = async () => {
    if (!eventId && !blockId) return;
    setLoading(true);
    const q = (supabase.from("itinerary_reminders" as any) as any).select("*").eq("trip_id", tripId);
    const { data } = eventId ? await q.eq("block_event_id", eventId) : await q.eq("block_id", blockId);
    setReminders((data as Reminder[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (open) load(); }, [open, eventId, blockId]);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data: tv } = await (supabase.from("trip_vendors" as any) as any)
        .select("vendors(id, name, email, phone)")
        .eq("trip_id", tripId);
      const vs = (tv || []).map((r: any) => r.vendors).filter(Boolean) as VendorOpt[];
      setVendors(vs);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: p } = await supabase.from("profiles").select("email, phone").eq("id", user.id).maybeSingle();
        setMe({ email: (p as any)?.email ?? user.email ?? null, phone: (p as any)?.phone ?? null });
      }
    })();
  }, [open, tripId]);

  const add = async () => {
    if (!orgId) return;
    let recipients: string[] = [];
    if (mode === "myself") {
      const v = form.channel === "email" ? me.email : me.phone;
      if (!v) { toast.error(`No ${form.channel === "email" ? "email" : "phone"} on your profile`); return; }
      recipients = [v];
    } else if (mode === "vendors") {
      const picked = vendors.filter(v => selectedVendorIds.has(v.id));
      recipients = picked
        .map(v => (form.channel === "email" ? v.email : v.phone))
        .filter((x): x is string => !!x && x.trim().length > 0);
      if (recipients.length === 0) { toast.error(`Selected vendors have no ${form.channel === "email" ? "email" : "phone"}`); return; }
    } else {
      recipients = form.recipients.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
      if (recipients.length === 0) { toast.error("Add at least one recipient"); return; }
    }
    setAdding(true);
    const { error } = await (supabase.from("itinerary_reminders" as any) as any).insert({
      org_id: orgId, trip_id: tripId,
      block_event_id: eventId || null, block_id: blockId || null,
      channel: form.channel, offset_minutes: form.offset_minutes,
      recipients, template: form.template.trim() || null, is_active: true,
    });
    setAdding(false);
    if (error) { toast.error(error.message); return; }
    setForm({ channel: "email", offset_minutes: -60, recipients: "", template: "" });
    setSelectedVendorIds(new Set());
    toast.success("Reminder scheduled");
    load();
  };

  const remove = async (id: string) => {
    await (supabase.from("itinerary_reminders" as any) as any).delete().eq("id", id);
    load();
  };

  const toggle = async (id: string, is_active: boolean) => {
    await (supabase.from("itinerary_reminders" as any) as any).update({ is_active: !is_active }).eq("id", id);
    load();
  };

  const offsetLabel = (m: number) => {
    const preset = OFFSET_PRESETS.find(p => p.value === m);
    if (preset) return preset.label;
    if (m === 0) return "At start time";
    const abs = Math.abs(m);
    const dir = m < 0 ? "before" : "after";
    if (abs % 1440 === 0) return `${abs / 1440}d ${dir}`;
    if (abs % 60 === 0) return `${abs / 60}h ${dir}`;
    return `${abs}m ${dir}`;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <Bell className="w-4 h-4" /> Reminders {eventTitle && <span className="text-sm text-muted-foreground font-normal">— {eventTitle}</span>}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-4 h-4 animate-spin" /></div>
          ) : reminders.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-3">No reminders scheduled.</p>
          ) : (
            <div className="space-y-2">
              {reminders.map(r => (
                <div key={r.id} className={`flex items-center gap-2 p-2.5 rounded-md border ${r.is_active ? "border-border bg-card" : "border-border/40 bg-muted/30 opacity-60"}`}>
                  <div className="shrink-0">
                    {r.channel === "email" ? <Mail className="w-4 h-4 text-primary" /> : <MessageSquare className="w-4 h-4 text-accent" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-foreground">{offsetLabel(r.offset_minutes)} · {r.channel.toUpperCase()}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{r.recipients.join(", ")}</p>
                    {r.last_sent_at && <p className="text-[10px] text-muted-foreground/70">Last sent {new Date(r.last_sent_at).toLocaleString()}</p>}
                  </div>
                  <button onClick={() => toggle(r.id, r.is_active)} className="text-[10px] px-1.5 py-0.5 rounded border border-border hover:bg-muted">
                    {r.is_active ? "Pause" : "Resume"}
                  </button>
                  <button onClick={() => remove(r.id)} className="text-muted-foreground hover:text-destructive p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border pt-3 space-y-2">
            <p className="text-xs font-semibold text-foreground">Add reminder</p>
            <div className="grid grid-cols-2 gap-2">
              <Select value={form.channel} onValueChange={(v: any) => setForm({ ...form, channel: v })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="sms">Message</SelectItem>
                </SelectContent>
              </Select>
              <Select value={String(form.offset_minutes)} onValueChange={(v) => setForm({ ...form, offset_minutes: Number(v) })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OFFSET_PRESETS.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {([
                { id: "myself", label: "Alert Myself", icon: User },
                { id: "vendors", label: "Alert Companies", icon: Users },
                { id: "custom", label: "Custom", icon: Phone },
              ] as { id: RecipientMode; label: string; icon: any }[]).map(opt => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`text-[11px] px-2 py-1.5 rounded border flex items-center justify-center gap-1 transition ${active ? "bg-accent/10 border-accent text-accent" : "bg-muted/30 border-border text-muted-foreground hover:bg-muted"}`}
                  >
                    <Icon className="w-3 h-3" /> {opt.label}
                  </button>
                );
              })}
            </div>
            {mode === "myself" && (
              <p className="text-[11px] text-muted-foreground px-1">
                Will send to: <span className="text-foreground font-medium">{(form.channel === "email" ? me.email : me.phone) || `No ${form.channel === "email" ? "email" : "phone"} on profile`}</span>
              </p>
            )}
            {mode === "vendors" && (
              vendors.length === 0 ? (
                <p className="text-[11px] text-muted-foreground px-1">No companies linked to this event.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto border border-border rounded-md p-2 space-y-1.5">
                  {vendors.map(v => {
                    const contact = form.channel === "email" ? v.email : v.phone;
                    const disabled = !contact;
                    const checked = selectedVendorIds.has(v.id);
                    return (
                      <label
                        key={v.id}
                        className={`flex items-center gap-2 text-xs cursor-pointer ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={disabled}
                          onCheckedChange={(c) => {
                            const s = new Set(selectedVendorIds);
                            c ? s.add(v.id) : s.delete(v.id);
                            setSelectedVendorIds(s);
                          }}
                        />
                        <span className="font-medium text-foreground truncate">{v.name}</span>
                        <span className="text-muted-foreground truncate ml-auto">
                          {contact || `No ${form.channel === "email" ? "email" : "phone"}`}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )
            )}
            {mode === "custom" && (
              <Input
                placeholder={form.channel === "email" ? "Recipient emails (comma-separated)" : "Phone numbers (E.164, comma-separated)"}
                value={form.recipients}
                onChange={e => setForm({ ...form, recipients: e.target.value })}
                className="text-xs"
              />
            )}
            <Textarea
              placeholder="Custom message (optional — defaults to event title + start time)"
              value={form.template}
              onChange={e => setForm({ ...form, template: e.target.value })}
              rows={2}
              className="text-xs resize-none"
            />
            <Button onClick={add} disabled={adding} size="sm" className="w-full">
              {adding ? <Loader2 className="w-3 h-3 animate-spin" /> : <><Plus className="w-3 h-3 mr-1" /> Schedule reminder</>}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
