import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Calendar, DollarSign, FileText, Phone, Mail } from "lucide-react";

interface TimelineEntry {
  id: string;
  type: "note" | "appointment" | "payment";
  contact_name: string;
  client_id: string;
  title: string;
  subtitle: string | null;
  date: string;
  icon_type: string;
}

interface VendorUnifiedTimelineProps {
  contactIds: string[];
  contactNameMap: Record<string, string>;
  vendorId?: string;
  vendorName?: string;
  title?: string;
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

const VendorUnifiedTimeline = ({ contactIds, contactNameMap, vendorId, vendorName, title = "Unified Timeline" }: VendorUnifiedTimelineProps) => {
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTimeline = useCallback(async () => {
    if (contactIds.length === 0 && !vendorId) { setEntries([]); setLoading(false); return; }

    // Paginate (.range loop) to bypass the 1000-row PostgREST cap so the
    // unified timeline shows the full history across all linked contacts.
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

    // Fetch communications/notes for linked contacts
    const comms = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("client_comments")
      .select("id, content, created_at, comm_type, subject, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .range(from, to)) : [];

    // Fetch sent/received emails for linked contacts (these power the
    // "SENT EMAIL" entries shown on the contact detail page).
    const emails = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("emails")
      .select("id, subject, body, sent_at, received_at, created_at, direction, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .range(from, to)) : [];

    // Fetch vendor's own communications
    const vendorComms = vendorId ? await fetchAll<any>((from, to) => supabase
      .from("vendor_communications")
      .select("id, notes, comm_date, comm_type, subject")
      .eq("vendor_id", vendorId)
      .order("comm_date", { ascending: false })
      .range(from, to)) : [];

    // Fetch appointments for linked contacts
    const appts = contactIds.length > 0 ? await fetchAll<any>((from, to) => supabase
      .from("appointments")
      .select("id, start_time, guest_name, guest_email, status, client_id")
      .in("client_id", contactIds)
      .order("start_time", { ascending: false })
      .range(from, to)) : [];

    // Fetch payments for linked contacts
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
        date: c.created_at,
        icon_type: c.comm_type,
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
        date: dateStr,
        icon_type: "email",
      });
    });

    (vendorComms || []).forEach((c: any) => {
      timeline.push({
        id: `vcomm-${c.id}`,
        type: "note",
        contact_name: vendorName || "Vendor",
        client_id: vendorId || "",
        title: c.subject || (commTypeLabel[c.comm_type] || "Note"),
        subtitle: c.notes?.substring(0, 120) || null,
        date: c.comm_date,
        icon_type: c.comm_type,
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

  if (contactIds.length === 0 && entries.length === 0 && !loading) {
    return (
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
          </div>
          <p className="text-sm font-medium">Unified Timeline</p>
        </div>
        <div className="rounded-lg border-2 border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">No activity yet. Link contacts or log communications to populate.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
          <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
        </div>
        <div>
          <p className="text-sm font-medium">Unified Timeline</p>
          <p className="text-xs text-muted-foreground">{entries.length} entries across {contactIds.length} contact{contactIds.length !== 1 ? "s" : ""}</p>
        </div>
      </div>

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
            <div key={entry.id} className="p-3 rounded-lg border border-border bg-background hover:bg-muted/30 transition-colors">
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
    </div>
  );
};

export default VendorUnifiedTimeline;
