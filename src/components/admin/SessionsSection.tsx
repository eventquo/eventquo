import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, Trash2, Pencil, Loader2, CalendarDays, MapPin, Clock } from "lucide-react";
import { toast } from "sonner";

interface Session {
  id: string;
  trip_id: string;
  session_type: string;
  title: string;
  description: string | null;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  status: string;
  notes: string | null;
  created_at: string;
}

const SESSION_TYPES = [
  { value: "meeting", label: "Meeting" },
  { value: "consultation", label: "Consultation" },
  { value: "engagement_shoot", label: "Engagement Shoot" },
  { value: "bridal_shoot", label: "Bridal Shoot" },
  { value: "wedding", label: "Wedding" },
  { value: "reception", label: "Reception" },
  { value: "rehearsal", label: "Rehearsal" },
  { value: "portrait", label: "Portrait Session" },
  { value: "family", label: "Family Session" },
  { value: "corporate", label: "Corporate Event" },
  { value: "other", label: "Other" },
];

const STATUS_OPTIONS = [
  { value: "scheduled", label: "Scheduled", color: "bg-blue-100 text-blue-800" },
  { value: "confirmed", label: "Confirmed", color: "bg-green-100 text-green-800" },
  { value: "in_progress", label: "In Progress", color: "bg-yellow-100 text-yellow-800" },
  { value: "completed", label: "Completed", color: "bg-emerald-100 text-emerald-800" },
  { value: "cancelled", label: "Cancelled", color: "bg-red-100 text-red-800" },
];

const emptyForm = {
  session_type: "meeting",
  title: "",
  description: "",
  session_date: "",
  start_time: "",
  end_time: "",
  location: "",
  status: "scheduled",
  notes: "",
};

interface Props {
  tripId: string;
}

const SessionsSection = ({ tripId }: Props) => {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const fetchSessions = async () => {
    const { data } = await (supabase.from("event_sessions" as any) as any)
      .select("*")
      .eq("trip_id", tripId)
      .order("session_date", { ascending: true, nullsFirst: false });
    setSessions((data || []) as Session[]);
    setLoading(false);
  };

  useEffect(() => { fetchSessions(); }, [tripId]);

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowDialog(true);
  };

  const openEdit = (s: Session) => {
    setEditingId(s.id);
    setForm({
      session_type: s.session_type,
      title: s.title,
      description: s.description || "",
      session_date: s.session_date || "",
      start_time: s.start_time || "",
      end_time: s.end_time || "",
      location: s.location || "",
      status: s.status,
      notes: s.notes || "",
    });
    setShowDialog(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);

    const payload = {
      trip_id: tripId,
      session_type: form.session_type,
      title: form.title.trim(),
      description: form.description.trim() || null,
      session_date: form.session_date || null,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      location: form.location.trim() || null,
      status: form.status,
      notes: form.notes.trim() || null,
      created_by: user.id,
    };

    if (editingId) {
      const { created_by, ...updatePayload } = payload;
      await (supabase.from("event_sessions" as any) as any).update(updatePayload).eq("id", editingId);
      toast.success("Session updated");
    } else {
      await (supabase.from("event_sessions" as any) as any).insert(payload);
      toast.success("Session created");
    }

    setSaving(false);
    setShowDialog(false);
    fetchSessions();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this session?")) return;
    await (supabase.from("event_sessions" as any) as any).delete().eq("id", id);
    toast.success("Session deleted");
    fetchSessions();
  };

  const getTypeLabel = (val: string) => SESSION_TYPES.find(t => t.value === val)?.label || val;
  const getStatusStyle = (val: string) => STATUS_OPTIONS.find(s => s.value === val)?.color || "bg-muted text-muted-foreground";
  const getStatusLabel = (val: string) => STATUS_OPTIONS.find(s => s.value === val)?.label || val;

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
            <CalendarDays className="w-4 h-4 text-primary" />
          </span>
          Sessions
        </h2>
        <Button size="sm" onClick={openNew} className="gap-2">
          <Plus className="w-4 h-4" /> Add Session
        </Button>
      </div>

      {sessions.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <CalendarDays className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No sessions yet — add your first one above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div key={s.id} className="rounded-lg border bg-card p-4 group hover:border-primary/30 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-sm font-semibold text-foreground">{s.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary">
                      {getTypeLabel(s.session_type)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${getStatusStyle(s.status)}`}>
                      {getStatusLabel(s.status)}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground mt-1">
                    {s.session_date && (
                      <span className="flex items-center gap-1">
                        <CalendarDays className="w-3 h-3" />
                        {new Date(s.session_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    )}
                    {s.start_time && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {s.start_time}{s.end_time ? ` – ${s.end_time}` : ""}
                      </span>
                    )}
                    {s.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {s.location}
                      </span>
                    )}
                  </div>
                  {s.description && <p className="text-xs text-muted-foreground mt-2">{s.description}</p>}
                  {s.notes && <p className="text-xs text-muted-foreground mt-1 italic">Note: {s.notes}</p>}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <Button size="sm" variant="ghost" onClick={() => openEdit(s)}><Pencil className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(s.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">{editingId ? "Edit Session" : "Add Session"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 mt-2">
            <Input placeholder="Session title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Session Type</label>
                <Select value={form.session_type} onValueChange={(v) => setForm({ ...form, session_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SESSION_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Date</label>
              <Input type="date" value={form.session_date} onChange={(e) => setForm({ ...form, session_date: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
                <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
              </div>
            </div>

            <Input placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            <Textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            <Textarea placeholder="Notes (internal)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />

            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              {editingId ? "Update Session" : "Create Session"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SessionsSection;
