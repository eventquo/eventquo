import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Plus, Upload, Trash2, Pencil, Users, CheckCircle2, Clock, XCircle, Link as LinkIcon, Copy, Settings2, X, UserPlus, Download, CheckSquare, Check, Mail, MessageSquare } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import GuestBulkMessageDialog from "@/components/admin/GuestBulkMessageDialog";

const CATEGORIES = ["General", "Family", "VIP", "Child", "Company", "Friend", "Colleague", "Accessibility"];

const CATEGORY_COLORS: Record<string, string> = {
  VIP: "#eab308",
  Family: "#3b82f6",
  Child: "#f59e0b",
  Vendor: "#8b5cf6",
  Friend: "#10b981",
  General: "#6b7280",
  Colleague: "#06b6d4",
  "Plus One": "#ec4899",
  Accessibility: "#0ea5e9",
};

interface PartyMember { name: string; category: string; }

interface Guest {
  id: string;
  event_id: string;
  name: string;
  email: string | null;
  phone?: string | null;
  category: string;
  status: "confirmed" | "pending" | "declined";
  notes: string | null;
  mailing_address?: string | null;
  custom_fields: Record<string, string>;
  table_assignment_id: string | null;
  seat_index: number | null;
  plus_one_allowed?: boolean;
  plus_one_name?: string | null;
  party_size?: number;
  party_members?: PartyMember[];
}

interface GuestField {
  id: string;
  event_id: string;
  field_name: string;
  field_type: string;
  field_options: string[];
  sort_order: number;
}

const STATUS_COLORS: Record<string, string> = {
  confirmed: "bg-emerald-500",
  pending: "bg-slate-400",
  declined: "bg-red-400",
};

const StatusAvatar = ({ name, status, selected, onClick }: { name: string; status: string; selected?: boolean; onClick?: () => void }) => {
  const initials = name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 transition-colors ${selected ? "bg-primary text-primary-foreground" : (STATUS_COLORS[status] || "bg-slate-400")} ${onClick ? "cursor-pointer hover:opacity-90" : ""}`}
      aria-label={selected ? `Deselect ${name}` : `Select ${name}`}
    >
      {selected ? <Check className="w-4 h-4" /> : initials}
    </button>
  );
};

const StatusPill = ({ status }: { status: string }) => {
  const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    confirmed: { label: "Confirmed", variant: "default" },
    pending: { label: "Pending", variant: "secondary" },
    declined: { label: "Declined", variant: "destructive" },
  };
  const { label, variant } = map[status] || { label: status, variant: "outline" as const };
  return <Badge variant={variant} className="text-[11px] capitalize">{label}</Badge>;
};

interface Props {
  tripId: string;
  orgSlug?: string;
}

const GuestListSection = ({ tripId, orgSlug }: Props) => {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [fields, setFields] = useState<GuestField[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showCsv, setShowCsv] = useState(false);
  const [showFieldManager, setShowFieldManager] = useState(false);
  const [editGuest, setEditGuest] = useState<Guest | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", category: "General", notes: "", mailing_address: "", status: "pending" as string, custom_fields: {} as Record<string, string>, party_members: [] as PartyMember[], max_party_size: null as number | null });
  const [bulkMode, setBulkMode] = useState<"email" | "message" | null>(null);
  const [saving, setSaving] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [newFieldName, setNewFieldName] = useState("");
  const [newFieldType, setNewFieldType] = useState("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const fetchGuests = useCallback(async () => {
    const { data } = await (supabase.from("event_guests" as any).select("*").eq("event_id", tripId).order("created_at") as any);
    setGuests((data as Guest[]) || []);
    setLoading(false);
  }, [tripId]);

  const fetchFields = useCallback(async () => {
    const { data } = await (supabase.from("event_guest_fields" as any).select("*").eq("event_id", tripId).order("sort_order") as any);
    setFields((data || []).map((f: any) => ({ ...f, field_options: Array.isArray(f.field_options) ? f.field_options : [] })));
  }, [tripId]);

  useEffect(() => {
    fetchGuests();
    fetchFields();
  }, [fetchGuests, fetchFields]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`event-guests-${tripId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_guests", filter: `event_id=eq.${tripId}` }, () => fetchGuests())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [tripId, fetchGuests]);

  const resetForm = () => setForm({ name: "", email: "", phone: "", category: "General", notes: "", mailing_address: "", status: "pending", custom_fields: {}, party_members: [], max_party_size: null });

  const openEdit = (g: Guest) => {
    setEditGuest(g);
    setForm({
      name: g.name,
      email: g.email || "",
      phone: g.phone || "",
      category: g.category,
      notes: g.notes || "",
      mailing_address: (g as any).mailing_address || "",
      status: g.status,
      custom_fields: g.custom_fields || {},
      party_members: Array.isArray(g.party_members) ? g.party_members : [],
      max_party_size: (g as any).max_party_size ?? null,
    });
    setShowAdd(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Name is required"); return; }
    setSaving(true);
    const cleanMembers = form.party_members.filter(m => m.name.trim()).map(m => ({ name: m.name.trim(), category: m.category || "General" }));
    const payload: any = {
      event_id: tripId,
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      category: form.category,
      notes: form.notes.trim() || null,
      mailing_address: form.mailing_address.trim() || null,
      status: form.status,
      custom_fields: form.custom_fields,
      party_members: cleanMembers,
      party_size: 1 + cleanMembers.length,
      max_party_size: form.max_party_size,
    };
    if (editGuest) {
      await (supabase.from("event_guests" as any).update(payload).eq("id", editGuest.id) as any);
      toast.success("Guest updated");
    } else {
      await (supabase.from("event_guests" as any).insert(payload) as any);
      toast.success("Guest added");
    }
    setSaving(false);
    setShowAdd(false);
    setEditGuest(null);
    resetForm();
    fetchGuests();
  };

  const deleteGuest = async (id: string) => {
    if (!window.confirm("Remove this guest?")) return;
    await (supabase.from("event_guests" as any).delete().eq("id", id) as any);
    toast.success("Guest removed");
    fetchGuests();
  };

  // CSV mapping state
  const [csvStep, setCsvStep] = useState<"paste" | "map">("paste");
  const [pendingRows, setPendingRows] = useState<any[]>([]);
  const [pendingCustomMap, setPendingCustomMap] = useState<Record<number, string>>({}); // colIndex -> existing field_name (already matched)
  const [unknownCols, setUnknownCols] = useState<Array<{ header: string; index: number; samples: string[] }>>([]);
  const [colDecisions, setColDecisions] = useState<Record<number, { action: "skip" | "existing" | "new"; existingFieldId?: string; newName?: string; newType?: "text" | "select"; newOptions?: string }>>({});

  const parseCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else { inQ = !inQ; }
      } else if (ch === "," && !inQ) { out.push(cur.trim()); cur = ""; }
      else { cur += ch; }
    }
    out.push(cur.trim());
    return out;
  };

  const normalizeStatus = (val: string | null): "pending" | "confirmed" | "declined" => {
    const v = (val || "").toLowerCase().trim();
    if (["confirmed", "confirm", "yes", "y", "attending", "going", "accepted", "accept", "rsvp'd"].includes(v)) return "confirmed";
    if (["declined", "decline", "no", "n", "not attending", "regrets", "rejected"].includes(v)) return "declined";
    return "pending";
  };

  const handleCsvImport = async () => {
    const rawLines = csvText.replace(/\r\n/g, "\n").split("\n").filter(l => l.trim().length > 0);
    if (rawLines.length === 0) { toast.error("No data found"); return; }

    // Detect header
    const first = rawLines[0];
    const isIndented = /^[\s\t+\-]/.test(first);
    const firstLower = first.toLowerCase();
    const hasHeader = !isIndented && firstLower.includes("name") && (firstLower.includes("email") || firstLower.includes("category") || firstLower.includes("rsvp"));

    const colIdx: Record<string, number> = { name: 0, email: 1, category: 2, rsvp: -1, notes: 3, mailing_address: 4, phone: -1 };
    const customColMap: Record<number, string> = {}; // colIndex -> existing field_name
    const unknown: Array<{ header: string; index: number }> = [];

    if (hasHeader) {
      const headerCols = parseCsvLine(first).map(h => h.trim());
      Object.keys(colIdx).forEach(k => { colIdx[k] = -1; });
      const fieldByLower = new Map(fields.map(f => [f.field_name.toLowerCase().trim(), f]));
      headerCols.forEach((rawH, i) => {
        const h = rawH.toLowerCase();
        if (!rawH) return;
        if (h === "name" || h === "full name" || h === "guest" || h === "guest name") colIdx.name = i;
        else if (h === "email" || h === "email address") colIdx.email = i;
        else if (h === "phone" || h === "phone number" || h === "mobile" || h === "cell") colIdx.phone = i;
        else if (h === "category" || h === "type" || h === "group") colIdx.category = i;
        else if (h === "rsvp" || h === "status" || h === "rsvp status") colIdx.rsvp = i;
        else if (h === "notes" || h === "note" || h === "comments") colIdx.notes = i;
        else if (h.includes("mailing") || h === "address") colIdx.mailing_address = i;
        else if (fieldByLower.has(h)) customColMap[i] = fieldByLower.get(h)!.field_name;
        else unknown.push({ header: rawH, index: i });
      });
      if (colIdx.name === -1) colIdx.name = 0;
    }
    const lines = hasHeader ? rawLines.slice(1) : rawLines;

    type Row = { event_id: string; name: string; email: string | null; phone: string | null; category: string; status: "pending" | "confirmed" | "declined"; notes: string | null; mailing_address: string | null; custom_fields: any; party_members: PartyMember[]; party_size: number; _parts: string[] };
    const rows: Row[] = [];
    let orphanWarn = false;
    const get = (parts: string[], idx: number) => idx >= 0 && idx < parts.length ? parts[idx] : "";
    for (const raw of lines) {
      const isMember = /^[\s\t]/.test(raw) || /^\s*[+\-]/.test(raw);
      const cleaned = raw.replace(/^[\s\t]+/, "").replace(/^[+\-]\s*/, "");
      const parts = parseCsvLine(cleaned);
      if (isMember) {
        if (rows.length === 0) { orphanWarn = true; continue; }
        const last = rows[rows.length - 1];
        const memberName = parts[0];
        if (!memberName) continue;
        const memberCat = parts[1] || last.category || "General";
        last.party_members.push({ name: memberName, category: memberCat });
        last.party_size = 1 + last.party_members.length;
      } else {
        const name = get(parts, colIdx.name);
        if (!name) continue;
        rows.push({
          event_id: tripId,
          name,
          email: get(parts, colIdx.email) || null,
          category: get(parts, colIdx.category) || "General",
          status: normalizeStatus(get(parts, colIdx.rsvp)),
          notes: get(parts, colIdx.notes) || null,
          mailing_address: get(parts, colIdx.mailing_address) || null,
          phone: get(parts, colIdx.phone) || null,
          custom_fields: {},
          party_members: [],
          party_size: 1,
          _parts: parts,
        });
      }
    }
    if (orphanWarn) toast.warning("Some group-member rows appeared before a primary guest and were skipped");

    // If unknown columns exist, prompt mapping step
    if (unknown.length > 0) {
      const enriched = unknown.map(u => ({
        ...u,
        samples: rows.map(r => r._parts[u.index]).filter(Boolean).slice(0, 3),
      }));
      const decisions: typeof colDecisions = {};
      enriched.forEach(u => { decisions[u.index] = { action: "new", newName: u.header, newType: "text", newOptions: "" }; });
      setPendingRows(rows);
      setPendingCustomMap(customColMap);
      setUnknownCols(enriched);
      setColDecisions(decisions);
      setCsvStep("map");
      return;
    }

    // No unknowns — apply already-matched custom fields and insert
    await finalizeCsvImport(rows, customColMap, []);
  };

  const finalizeCsvImport = async (
    rows: Array<{ _parts: string[]; custom_fields: any; [k: string]: any }>,
    customColMap: Record<number, string>,
    newFieldRecords: Array<{ index: number; field_name: string }>,
  ) => {
    setSaving(true);
    const fullMap: Record<number, string> = { ...customColMap };
    newFieldRecords.forEach(n => { fullMap[n.index] = n.field_name; });

    const cleaned = rows.map(r => {
      const cf: Record<string, string> = {};
      Object.entries(fullMap).forEach(([idxStr, fieldName]) => {
        const v = r._parts[Number(idxStr)];
        if (v && v.trim()) cf[fieldName] = v.trim();
      });
      const { _parts, ...rest } = r;
      return { ...rest, custom_fields: cf };
    });

    if (cleaned.length > 0) {
      const { error } = await (supabase.from("event_guests" as any).insert(cleaned) as any);
      if (error) {
        toast.error("Import failed: " + error.message);
        setSaving(false);
        return;
      }
      const totalMembers = cleaned.reduce((s: number, r: any) => s + (r.party_members?.length || 0), 0);
      const newCount = newFieldRecords.length;
      toast.success(
        `${cleaned.length} guest${cleaned.length === 1 ? "" : "s"} imported` +
        (totalMembers ? ` (+${totalMembers} group members)` : "") +
        (newCount ? ` · ${newCount} new field${newCount === 1 ? "" : "s"}` : ""),
      );
    }
    setSaving(false);
    setShowCsv(false);
    setCsvText("");
    setCsvStep("paste");
    setPendingRows([]);
    setPendingCustomMap({});
    setUnknownCols([]);
    setColDecisions({});
    fetchFields();
    fetchGuests();
  };

  const confirmCsvMapping = async () => {
    setSaving(true);
    const newFieldRecords: Array<{ index: number; field_name: string }> = [];
    const existingByLower = new Map(fields.map(f => [f.field_name.toLowerCase().trim(), f]));
    const customColMap = { ...pendingCustomMap };

    // Process decisions
    for (const u of unknownCols) {
      const dec = colDecisions[u.index];
      if (!dec || dec.action === "skip") continue;
      if (dec.action === "existing") {
        if (dec.existingFieldId) {
          const f = fields.find(x => x.id === dec.existingFieldId);
          if (f) customColMap[u.index] = f.field_name;
        }
      } else if (dec.action === "new") {
        const name = (dec.newName || u.header).trim();
        if (!name) continue;
        // Reuse if name already exists
        const existing = existingByLower.get(name.toLowerCase());
        if (existing) {
          customColMap[u.index] = existing.field_name;
          continue;
        }
        const opts = dec.newType === "select" ? (dec.newOptions || "").split(",").map(s => s.trim()).filter(Boolean) : [];
        const { data, error } = await (supabase.from("event_guest_fields" as any).insert({
          event_id: tripId,
          field_name: name,
          field_type: dec.newType || "text",
          field_options: opts,
          sort_order: fields.length + newFieldRecords.length,
        }).select().single() as any);
        if (error) {
          toast.error(`Failed to create field "${name}": ${error.message}`);
          setSaving(false);
          return;
        }
        existingByLower.set(name.toLowerCase(), data);
        newFieldRecords.push({ index: u.index, field_name: data.field_name });
      }
    }

    await finalizeCsvImport(pendingRows, customColMap, newFieldRecords);
  };


  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { setCsvText(ev.target?.result as string || ""); };
    reader.readAsText(file);
    e.target.value = "";
  };

  const addCustomField = async () => {
    if (!newFieldName.trim()) return;
    const payload: any = { event_id: tripId, field_name: newFieldName.trim(), field_type: newFieldType, field_options: newFieldType === "select" ? newFieldOptions.split(",").map(s => s.trim()).filter(Boolean) : [], sort_order: fields.length };
    const { error } = await (supabase.from("event_guest_fields" as any).insert(payload) as any);
    if (error) {
      console.error("Failed to add custom field:", error);
      toast.error("Failed to add custom field");
      return;
    }
    setNewFieldName("");
    setNewFieldOptions("");
    fetchFields();
    toast.success("Custom field added");
  };

  const deleteField = async (id: string) => {
    await (supabase.from("event_guest_fields" as any).delete().eq("id", id) as any);
    fetchFields();
    toast.success("Field removed");
  };

  const copyRsvpLink = () => {
    // Build RSVP link
    const link = `${window.location.origin}/rsvp/${tripId}`;
    navigator.clipboard.writeText(link);
    toast.success("RSVP link copied");
  };

  const partySize = (g: Guest) => Math.max(1, g.party_size || (1 + (Array.isArray(g.party_members) ? g.party_members.length : 0)));
  const totalPeople = guests.reduce((acc, g) => acc + partySize(g), 0);
  const confirmed = guests.filter(g => g.status === "confirmed").reduce((a, g) => a + partySize(g), 0);
  const declined = guests.filter(g => g.status === "declined").reduce((a, g) => a + partySize(g), 0);
  const pending = guests.filter(g => g.status === "pending").reduce((a, g) => a + partySize(g), 0);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const toggleSelectAll = () => {
    if (selectedIds.size === guests.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(guests.map(g => g.id)));
  };
  const bulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Remove ${selectedIds.size} guest${selectedIds.size === 1 ? "" : "s"}?`)) return;
    const ids = [...selectedIds];
    const { error } = await (supabase.from("event_guests" as any).delete().in("id", ids) as any);
    if (error) toast.error("Delete failed: " + error.message);
    else toast.success(`${ids.length} guest${ids.length === 1 ? "" : "s"} removed`);
    setSelectedIds(new Set());
    fetchGuests();
  };
  const bulkSetStatus = async (status: "pending" | "confirmed" | "declined") => {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    const { error } = await (supabase.from("event_guests" as any).update({ status }).in("id", ids) as any);
    if (error) toast.error("Update failed: " + error.message);
    else toast.success(`Marked ${ids.length} as ${status}`);
    setSelectedIds(new Set());
    fetchGuests();
  };
  const bulkSetCategory = async (category: string) => {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    const { error } = await (supabase.from("event_guests" as any).update({ category }).in("id", ids) as any);
    if (error) toast.error("Update failed: " + error.message);
    else toast.success(`Updated ${ids.length} to ${category}`);
    setSelectedIds(new Set());
    fetchGuests();
  };

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Guests", value: totalPeople, icon: Users, color: "text-foreground" },
          { label: "Confirmed", value: confirmed, icon: CheckCircle2, color: "text-emerald-600" },
          { label: "Pending", value: pending, icon: Clock, color: "text-muted-foreground" },
          { label: "Declined", value: declined, icon: XCircle, color: "text-red-500" },
        ].map(s => (
          <div key={s.label} className="rounded-xl border bg-card p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-muted">
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{s.value}</p>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" onClick={() => { resetForm(); setEditGuest(null); setShowAdd(true); }} className="gap-2">
          <Plus className="w-4 h-4" /> Add Guest
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowCsv(true)} className="gap-2">
          <Upload className="w-4 h-4" /> CSV Import
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowFieldManager(true)} className="gap-2">
          <Settings2 className="w-4 h-4" /> Custom Fields
        </Button>
        <Button size="sm" variant="outline" onClick={copyRsvpLink} className="gap-2">
          <Copy className="w-4 h-4" /> Copy RSVP Link
        </Button>
      </div>

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="rounded-xl border bg-card p-3 flex items-center gap-2 flex-wrap sticky top-2 z-20 shadow-sm">
          <div className="flex items-center gap-2 mr-auto">
            <CheckSquare className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">{selectedIds.size} selected</span>
            <button onClick={() => setSelectedIds(new Set())} className="text-xs underline text-muted-foreground hover:text-foreground">Clear</button>
          </div>
          <Select onValueChange={(v) => bulkSetStatus(v as any)}>
            <SelectTrigger className="w-[150px] h-8 text-xs"><SelectValue placeholder="Set RSVP…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="declined">Declined</SelectItem>
            </SelectContent>
          </Select>
          <Select onValueChange={(v) => bulkSetCategory(v)}>
            <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue placeholder="Set Category…" /></SelectTrigger>
            <SelectContent>
              {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setBulkMode("email")}>
            <Mail className="w-3.5 h-3.5" /> Email All
          </Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setBulkMode("message")}>
            <MessageSquare className="w-3.5 h-3.5" /> Message All
          </Button>
          <Button size="sm" variant="outline" className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5" onClick={bulkDelete}>
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </Button>
        </div>
      )}
      <GuestBulkMessageDialog
        open={bulkMode !== null}
        onOpenChange={(o) => { if (!o) setBulkMode(null); }}
        mode={bulkMode || "email"}
        recipients={guests.filter(g => selectedIds.has(g.id)).map(g => ({ name: g.name, email: g.email, phone: g.phone || null }))}
      />
      {guests.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <Users className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No guests yet. Add your first guest to get started.</p>
        </div>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">
                  <Checkbox
                    checked={guests.length > 0 && selectedIds.size === guests.length}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Select all"
                  />
                </TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>RSVP</TableHead>
                {fields.map(f => <TableHead key={f.id}>{f.field_name}</TableHead>)}
                <TableHead>Notes</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {guests.map(g => (
                <TableRow key={g.id} className="group" data-state={selectedIds.has(g.id) ? "selected" : undefined}>
                  <TableCell><StatusAvatar name={g.name} status={g.status} selected={selectedIds.has(g.id)} onClick={() => toggleSelect(g.id)} /></TableCell>
                  <TableCell className="font-medium text-foreground">
                    <div className="flex items-center gap-2">
                      <span>{g.name}</span>
                      {partySize(g) > 1 && (
                        <Badge variant="secondary" className="text-[10px] gap-1" title={(g.party_members || []).map(m => `${m.name} (${m.category})`).join(", ")}>
                          <Users className="w-3 h-3" /> Party of {partySize(g)}
                        </Badge>
                      )}
                    </div>
                    {partySize(g) > 1 && (g.party_members || []).length > 0 && (
                      <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[280px]">
                        + {(g.party_members || []).map(m => m.name).join(", ")}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{g.email || "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{g.phone || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[11px] capitalize gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[g.category] || "#6b7280" }} />
                      {g.category}
                    </Badge>
                  </TableCell>
                  <TableCell><StatusPill status={g.status} /></TableCell>
                  {fields.map(f => (
                    <TableCell key={f.id} className="text-sm text-muted-foreground">
                      {g.custom_fields?.[f.field_name] || "—"}
                    </TableCell>
                  ))}
                  <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate">{g.notes || "—"}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(g)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteGuest(g.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add/Edit Guest Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editGuest ? "Edit Guest" : "Add Guest"}</DialogTitle>
            <DialogDescription>Enter guest details below.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Name *</label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Full name" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Email</label>
              <Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" type="email" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Phone</label>
              <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="(555) 123-4567" type="tel" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Mailing Address</label>
              <Textarea value={form.mailing_address} onChange={e => setForm({ ...form, mailing_address: e.target.value })} rows={2} placeholder="Street, City, State, Zip, Country" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Category</label>
              <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">RSVP Status</label>
              <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="declined">Declined</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {fields.map(f => (
              <div key={f.id}>
                <label className="text-sm font-medium text-foreground">{f.field_name}</label>
                {f.field_type === "select" ? (
                  <Select value={form.custom_fields[f.field_name] || ""} onValueChange={v => setForm({ ...form, custom_fields: { ...form.custom_fields, [f.field_name]: v } })}>
                    <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                    <SelectContent>{f.field_options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input value={form.custom_fields[f.field_name] || ""} onChange={e => setForm({ ...form, custom_fields: { ...form.custom_fields, [f.field_name]: e.target.value } })} placeholder={f.field_name} />
                )}
              </div>
            ))}
            <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Group / Plus Ones</p>
                  <p className="text-[11px] text-muted-foreground">Add additional people in this party. They count toward totals and can be tagged.</p>
                </div>
                <Badge variant="secondary" className="text-[10px]">Party of {1 + form.party_members.length}</Badge>
              </div>
              {form.party_members.map((m, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    value={m.name}
                    onChange={e => setForm({ ...form, party_members: form.party_members.map((mm, ii) => ii === i ? { ...mm, name: e.target.value } : mm) })}
                    placeholder="Member name"
                    className="flex-1"
                  />
                  <Select value={m.category} onValueChange={v => setForm({ ...form, party_members: form.party_members.map((mm, ii) => ii === i ? { ...mm, category: v } : mm) })}>
                    <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
                    <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => setForm({ ...form, party_members: form.party_members.filter((_, ii) => ii !== i) })}>
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
              <Button size="sm" variant="outline" className="gap-1.5 w-full" onClick={() => setForm({ ...form, party_members: [...form.party_members, { name: "", category: form.category }] })}>
                <UserPlus className="w-3.5 h-3.5" /> Add Member
              </Button>
              <div className="flex items-center gap-2 pt-2 border-t">
                <label className="text-[11px] text-muted-foreground flex-1">
                  Max group size <span className="text-muted-foreground/70">(lets the main contact add up to this many on the RSVP page; leave blank to lock)</span>
                </label>
                <Input
                  type="number"
                  min={1}
                  className="w-20 h-8 text-sm"
                  value={form.max_party_size ?? ""}
                  onChange={e => setForm({ ...form, max_party_size: e.target.value ? Math.max(1, parseInt(e.target.value)) : null })}
                  placeholder="—"
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Notes</label>
              <Textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowAdd(false); setEditGuest(null); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving…" : editGuest ? "Update" : "Add Guest"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={showCsv} onOpenChange={(o) => { setShowCsv(o); if (!o) { setCsvStep("paste"); setPendingRows([]); setUnknownCols([]); setColDecisions({}); } }}>
        <DialogContent className={csvStep === "map" ? "max-w-2xl" : "max-w-md"}>
          <DialogHeader>
            <DialogTitle>{csvStep === "map" ? "Unrecognized Columns" : "Import Guests from CSV"}</DialogTitle>
            <DialogDescription>
              {csvStep === "map"
                ? "Some CSV columns don't match standard guest fields. For each one, map to an existing custom field, create a new one, or skip it."
                : <>One row per primary guest: <code>Name, Email, Category, Notes, Mailing Address</code>. Wrap any field that contains commas in double quotes. To add group members, indent (or prefix with <code>+</code>) on lines under the primary: <code>+ Member Name, Category</code>.</>}
            </DialogDescription>
          </DialogHeader>

          {csvStep === "paste" ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="gap-2">
                  <Upload className="w-4 h-4" /> Choose File
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2"
                  onClick={() => {
                    const sample = [
                      `Name, Email, Category, RSVP, Notes, Mailing Address`,
                      `Chris Stewart, chris@email.com, Family, Confirmed, Allergies: peanuts, "123 Main St, Apt 4, Brooklyn, NY 11201, USA"`,
                      `+ Sarah Stewart, Family`,
                      `+ Kid 1, Child`,
                      `+ Kid 2, Child`,
                      `Jane Doe, jane@email.com, VIP, Pending, , "500 Park Ave, New York, NY 10022, USA"`,
                      `Shona Welsh, , A List, Confirmed, ,`,
                      `Mark Lee, mark@email.com, Friend, Declined, ,`,
                    ].join("\n");
                    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "guest-list-example.csv";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="w-4 h-4" /> Download example
                </Button>
              </div>
              <input ref={fileInputRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleFileUpload} />
              <Textarea value={csvText} onChange={e => setCsvText(e.target.value)} rows={10} placeholder={`Name, Email, Category, RSVP, Notes, Mailing Address\nChris Stewart, chris@email.com, Family, Confirmed, Allergies: peanuts, "123 Main St, Brooklyn, NY 11201"\n+ Sarah Stewart, Family\n+ Kid 1, Child\nJane Doe, jane@email.com, VIP, Pending, , "500 Park Ave, New York, NY 10022"`} className="font-mono text-xs" />
            </div>
          ) : (
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              {unknownCols.map(u => {
                const dec = colDecisions[u.index] || { action: "new", newName: u.header, newType: "text" as const, newOptions: "" };
                return (
                  <div key={u.index} className="border rounded-lg p-3 space-y-3 bg-muted/20">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">"{u.header}"</p>
                        {u.samples.length > 0 && (
                          <p className="text-[11px] text-muted-foreground truncate">e.g. {u.samples.join(", ")}</p>
                        )}
                      </div>
                      <Select value={dec.action} onValueChange={(v: any) => setColDecisions(p => ({ ...p, [u.index]: { ...dec, action: v } }))}>
                        <SelectTrigger className="w-36 h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new">Create new field</SelectItem>
                          <SelectItem value="existing" disabled={fields.length === 0}>Map to existing</SelectItem>
                          <SelectItem value="skip">Skip</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {dec.action === "existing" && (
                      <Select value={dec.existingFieldId || ""} onValueChange={(v) => setColDecisions(p => ({ ...p, [u.index]: { ...dec, existingFieldId: v } }))}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Pick a field…" /></SelectTrigger>
                        <SelectContent>
                          {fields.map(f => <SelectItem key={f.id} value={f.id}>{f.field_name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    )}

                    {dec.action === "new" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input className="h-8 text-xs" value={dec.newName ?? u.header} onChange={e => setColDecisions(p => ({ ...p, [u.index]: { ...dec, newName: e.target.value } }))} placeholder="Field name" />
                        <Select value={dec.newType || "text"} onValueChange={(v: any) => setColDecisions(p => ({ ...p, [u.index]: { ...dec, newType: v } }))}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="text">Text</SelectItem>
                            <SelectItem value="select">Dropdown</SelectItem>
                          </SelectContent>
                        </Select>
                        {dec.newType === "select" && (
                          <Input className="h-8 text-xs sm:col-span-2" value={dec.newOptions || ""} onChange={e => setColDecisions(p => ({ ...p, [u.index]: { ...dec, newOptions: e.target.value } }))} placeholder="Options (comma-separated)" />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter>
            {csvStep === "map" ? (
              <>
                <Button variant="outline" onClick={() => setCsvStep("paste")}>Back</Button>
                <Button onClick={confirmCsvMapping} disabled={saving}>{saving ? "Importing…" : "Confirm & Import"}</Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => setShowCsv(false)}>Cancel</Button>
                <Button onClick={handleCsvImport} disabled={saving || !csvText.trim()}>{saving ? "Importing…" : "Import"}</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Custom Fields Manager */}
      <Dialog open={showFieldManager} onOpenChange={setShowFieldManager}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Custom Guest Fields</DialogTitle>
            <DialogDescription>Add dynamic fields for this event (e.g., Meal Choice, Allergies).</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {fields.map(f => (
              <div key={f.id} className="flex items-center justify-between gap-2 p-2 border rounded-lg">
                <div>
                  <p className="text-sm font-medium">{f.field_name}</p>
                  <p className="text-[11px] text-muted-foreground capitalize">{f.field_type}{f.field_options.length > 0 ? `: ${f.field_options.join(", ")}` : ""}</p>
                </div>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteField(f.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
            <div className="border-t pt-4 space-y-3">
              <Input value={newFieldName} onChange={e => setNewFieldName(e.target.value)} placeholder="Field name (e.g. Meal Choice)" />
              <Select value={newFieldType} onValueChange={setNewFieldType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="select">Dropdown</SelectItem>
                </SelectContent>
              </Select>
              {newFieldType === "select" && (
                <Input value={newFieldOptions} onChange={e => setNewFieldOptions(e.target.value)} placeholder="Options (comma-separated)" />
              )}
              <Button size="sm" onClick={addCustomField} disabled={!newFieldName.trim()} className="gap-2">
                <Plus className="w-4 h-4" /> Add Field
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GuestListSection;
