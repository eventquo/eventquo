import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MessageSquare, Calendar, DollarSign, FileText, Phone, Mail, Plus } from "lucide-react";
import { toast } from "sonner";

interface TimelineEntry {
  id: string;
  type: "note" | "appointment" | "payment";
  contact_name: string;
  client_id: string;
  title: string;
  subtitle: string | null;
  full_content?: string | null;
  date: string;
  icon_type: string;
  clickable?: boolean;
}

interface VendorUnifiedTimelineProps {
  contactIds: string[];
  contactNameMap: Record<string, string>;
  vendorId?: string;
  vendorName?: string;
  title?: string;
  enableAddNote?: boolean;
  primaryContactId?: string;
}

const commTypeIcon: Record<string, typeof Mail> = {
  email: Mail,
  call: Phone,
  text: MessageSquare,
};

const commTypeLabel: Record<string, string> = {
  call: "📞 Call",
  email: "✉️ Email",
  text: "💬 Text",
  voicemail: "📱 Voicemail",
  other: "📝 Note",
  instagram: "📸 Instagram",
  facebook: "📘 Facebook",
  x: "𝕏 X DM",
  linkedin: "💼 LinkedIn",
};

const VendorUnifiedTimeline = ({ contactIds, contactNameMap, vendorId, vendorName, title = "Unified Timeline", enableAddNote = false, primaryContactId }: VendorUnifiedTimelineProps) => {
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [noteSubject, setNoteSubject] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteContactId, setNoteContactId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState<TimelineEntry | null>(null);

  const fetchTimeline = useCallback(async () => {
    if (contactIds.length === 0 && !vendorId) { setEntries([]); setLoading(false); return; }

    const PAGE = 1000;
    const fetchAll = async <T,>(builder: (from: number, to: number) => any): Promise<T[]> => {
      const out: T[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await builder(from, from + PAGE - 1);
        if (error) break;
        const batch = (data || []) as T[];
        out.push(...batch);
        if (batch.length < PAGE) break;
      }
      return out;
    };

    const comms = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("client_comments")
      .select("id, content, created_at, comm_type, subject, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .range(from, to)) : [];

    const emails = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("emails")
      .select("id, subject, body, sent_at, received_at, created_at, direction, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .range(from, to)) : [];

    const vendorComms = vendorId ? await fetchAll<any>((from, to) => supabase
      .from("vendor_communications")
      .select("id, notes, comm_date, comm_type, subject")
      .eq("vendor_id", vendorId)
      .order("comm_date", { ascending: false })
      .range(from, to)) : [];

    const appts = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("appointments")
      .select("id, start_time, guest_name, guest_email, status, client_id")
      .in("client_id", contactIds)
      .order("start_time", { ascending: false })
      .range(from, to)) : [];

    const payments = contactIds.length > 0 ? await fetchAll<any>((from, to) => (supabase
      .from("payments" as any)
      .select("id, amount, created_at, status, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .range(from, to) as any)) : [];

    const timeline: TimelineEntry[] = [];

    (comms || []).forEach((c: any) => {
      timeline.push({
        id: `comm-${c.id}`,
        type: "note",
        contact_name: contactNameMap[c.client_id] || "Unknown",
        client_id: c.client_id,
        title: c.subject || (commTypeLabel[c.comm_type] || "Note"),
        subtitle: c.content?.substring(0, 120) || null,
        full_content: c.content || null,
        date: c.created_at,
        icon_type: c.comm_type,
        clickable: true,
      });
    });

    (emails || []).forEach((e: any) => {
      const isOutbound = e.direction === "outbound";
      const dateStr = e.sent_at || e.received_at || e.created_at;
      const stripped = (e.body || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
      timeline.push({
        id: `email-${e.id}`,
        type: "note",
        contact_name: contactNameMap[e.client_id] || "Unknown",
        client_id: e.client_id,
        title: `${isOutbound ? "✉️ Sent Email" : "📥 Received Email"} — ${e.subject || "(no subject)"}`,
        subtitle: stripped.substring(0, 120) || null,
        full_content: stripped || null,
        date: dateStr,
        icon_type: "email",
        clickable: true,
      });
    });

    (vendorComms || []).forEach((c: any) => {
      timeline.push({
        id: `vcomm-${c.id}`,
        type: "note",
        contact_name: vendorName || "Company",
        client_id: vendorId || "",
        title: c.subject || (commTypeLabel[c.comm_type] || "Note"),
        subtitle: c.notes?.substring(0, 120) || null,
        full_content: c.notes || null,
        date: c.comm_date,
        icon_type: c.comm_type,
        clickable: true,
      });
    });

    (appts || []).forEach((a: any) => {
      timeline.push({
        id: `appt-${a.id}`,
        type: "appointment",
        contact_name: contactNameMap[a.client_id] || a.guest_name || "Unknown",
        client_id: a.client_id,
        title: `Appointment — ${a.status}`,
        subtitle: null,
        date: a.start_time,
        icon_type: "appointment",
      });
    });

    (payments || []).forEach((p: any) => {
      timeline.push({
        id: `pay-${p.id}`,
        type: "payment",
        contact_name: contactNameMap[p.client_id] || "Unknown",
        client_id: p.client_id,
        title: `Payment — $${Number(p.amount).toLocaleString()}`,
        subtitle: p.status ? `Status: ${p.status}` : null,
        date: p.created_at,
        icon_type: "payment",
      });
    });

    timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setEntries(timeline.slice(0, 100));
    setLoading(false);
  }, [contactIds, contactNameMap, vendorId, vendorName]);

  useEffect(() => { fetchTimeline(); }, [fetchTimeline]);

  useEffect(() => {
    if (showAdd && !noteContactId) {
      setNoteContactId(primaryContactId || contactIds[0] || "");
    }
  }, [showAdd, primaryContactId, contactIds, noteContactId]);

  const handleSaveNote = async () => {
    if (!noteContent.trim() || !noteContactId) {
      toast.error("Please select a contact and enter a note");
      return;
    }
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) { toast.error("Not authenticated"); setSaving(false); return; }
    const { error } = await supabase.from("client_comments").insert({
      client_id: noteContactId,
      user_id: userData.user.id,
      content: noteContent.trim(),
      subject: noteSubject.trim() || null,
      comm_type: "other",
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Note added");
    setNoteContent(""); setNoteSubject(""); setShowAdd(false);
    fetchTimeline();
  };

  const getIcon = (entry: TimelineEntry) => {
    if (entry.type === "appointment") return <Calendar className="w-3.5 h-3.5 text-blue-600" />;
    if (entry.type === "payment") return <DollarSign className="w-3.5 h-3.5 text-emerald-600" />;
    const IconComp = commTypeIcon[entry.icon_type] || FileText;
    return <IconComp className="w-3.5 h-3.5 text-purple-600" />;
  };

  const getIconBg = (entry: TimelineEntry) => {
    if (entry.type === "appointment") return "bg-blue-500/10";
    if (entry.type === "payment") return "bg-emerald-500/10";
    return "bg-purple-500/10";
  };

  const header = (
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
        <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{entries.length} entries across {contactIds.length} contact{contactIds.length !== 1 ? "s" : ""}</p>
      </div>
      {enableAddNote && contactIds.length > 0 && (
        <Button size="sm" variant="outline" onClick={() => setShowAdd(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Add Note
        </Button>
      )}
    </div>
  );

  if (contactIds.length === 0 && entries.length === 0 && !loading) {
    return (
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
          </div>
          <p className="text-sm font-medium">{title}</p>
        </div>
        <div className="rounded-lg border-2 border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">No activity yet. Link contacts or log communications to populate.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      {header}

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map(i => <div key={i} className="h-16 bg-muted animate-pulse rounded-lg" />)}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">No activity found for linked contacts.</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
          {entries.map(entry => (
            <div
              key={entry.id}
              onClick={() => entry.clickable && entry.full_content && setViewing(entry)}
              className={`p-3 rounded-lg border border-border bg-background hover:bg-muted/30 transition-colors ${entry.clickable && entry.full_content ? "cursor-pointer" : ""}`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <div className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${getIconBg(entry)}`}>
                  {getIcon(entry)}
                </div>
                <Badge variant="outline" className="text-[10px] font-medium text-primary shrink-0">
                  {entry.contact_name}
                </Badge>
                <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
                  {new Date(entry.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
              <p className="text-sm font-medium text-foreground">{entry.title}</p>
              {entry.subtitle && (
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{entry.subtitle}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Note</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Contact</label>
              <Select value={noteContactId} onValueChange={setNoteContactId}>
                <SelectTrigger><SelectValue placeholder="Select contact" /></SelectTrigger>
                <SelectContent>
                  {contactIds.map(id => (
                    <SelectItem key={id} value={id}>
                      {contactNameMap[id] || "Unknown"}{id === primaryContactId ? " (Primary)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Subject (optional)</label>
              <Input value={noteSubject} onChange={e => setNoteSubject(e.target.value)} placeholder="Subject" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Note</label>
              <Textarea value={noteContent} onChange={e => setNoteContent(e.target.value)} rows={6} placeholder="Type your note..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowAdd(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSaveNote} disabled={saving}>{saving ? "Saving..." : "Save Note"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="text-[10px]">{viewing.contact_name}</Badge>
                <span>{new Date(viewing.date).toLocaleString()}</span>
              </div>
              <div className="text-sm whitespace-pre-wrap text-foreground max-h-[60vh] overflow-y-auto">
                {viewing.full_content}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VendorUnifiedTimeline;
