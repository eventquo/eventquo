import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Plus, Pencil, Trash2, Voicemail, Upload, Play, Pause, Clock, Globe2, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface VoicemailSchedule {
  id?: string;
  name: string;
  audio_url?: string | null;
  audio_path?: string | null;
  ring_phones: boolean;
  timezone: string;
  days_of_week: number[];
  start_time: string;
  end_time: string;
  priority: number;
  is_active: boolean;
  is_default: boolean;
}

const DAYS = [
  { v: 1, s: "Mon", l: "Monday" },
  { v: 2, s: "Tue", l: "Tuesday" },
  { v: 3, s: "Wed", l: "Wednesday" },
  { v: 4, s: "Thu", l: "Thursday" },
  { v: 5, s: "Fri", l: "Friday" },
  { v: 6, s: "Sat", l: "Saturday" },
  { v: 0, s: "Sun", l: "Sunday" },
];

const TIMEZONES = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "America/Vancouver",
  "Europe/London",
  "Europe/Paris",
  "Australia/Sydney",
  "UTC",
];

const empty = (): VoicemailSchedule => ({
  name: "",
  audio_url: null,
  audio_path: null,
  ring_phones: true,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Los_Angeles",
  days_of_week: [1, 2, 3, 4, 5],
  start_time: "09:00",
  end_time: "17:00",
  priority: 100,
  is_active: true,
  is_default: false,
});

const formatTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
};

const formatDays = (days: number[]) => {
  if (days.length === 7) return "Every day";
  const sorted = [...days].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
  if (JSON.stringify(sorted) === JSON.stringify([1, 2, 3, 4, 5])) return "Mon–Fri";
  if (JSON.stringify(sorted) === JSON.stringify([0, 6])) return "Weekends";
  return sorted.map((d) => DAYS.find((x) => x.v === d)?.s).join(", ");
};

const VoicemailSchedulesManager = () => {
  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState<VoicemailSchedule[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<VoicemailSchedule>(empty());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "list_schedules" },
      });
      if (error) throw error;
      setSchedules(data?.schedules || []);
    } catch (e: any) {
      toast.error(e.message || "Failed to load schedules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const openNew = () => {
    setEditing(empty());
    setDialogOpen(true);
  };
  const openEdit = (s: VoicemailSchedule) => {
    setEditing({ ...s });
    setDialogOpen(true);
  };

  const handleUpload = async (file: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File must be under 5 MB");
      return;
    }
    setUploading(true);
    try {
      const base64 = await fileToBase64(file);
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: {
          action: "upload_schedule_audio",
          filename: file.name,
          content_type: file.type || "audio/mpeg",
          base64,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setEditing((p) => ({ ...p, audio_url: data.audio_url, audio_path: data.audio_path }));
      toast.success("Recording uploaded");
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!editing.name.trim()) {
      toast.error("Give the schedule a name");
      return;
    }
    if (editing.days_of_week.length === 0) {
      toast.error("Pick at least one day");
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "save_schedule", schedule: editing },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Schedule saved");
      setDialogOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id?: string) => {
    if (!id) return;
    if (!confirm("Delete this schedule?")) return;
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "delete_schedule", id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Deleted");
      await load();
    } catch (e: any) {
      toast.error(e.message || "Failed");
    }
  };

  const togglePlay = (s: VoicemailSchedule) => {
    if (!s.audio_url) return;
    if (playingId === s.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const a = new Audio(s.audio_url);
    audioRef.current = a;
    a.onended = () => setPlayingId(null);
    a.play().catch(() => toast.error("Could not play audio"));
    setPlayingId(s.id || null);
  };

  const toggleDay = (d: number) => {
    setEditing((p) => ({
      ...p,
      days_of_week: p.days_of_week.includes(d) ? p.days_of_week.filter((x) => x !== d) : [...p.days_of_week, d],
    }));
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-sans font-semibold flex items-center gap-2">
            <Voicemail className="w-4 h-4 text-accent" /> Voicemail Schedules
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Play different greetings (and skip ringing) based on day & time.
          </p>
        </div>
        <Button size="sm" onClick={openNew}><Plus className="w-3.5 h-3.5 mr-1.5" /> Add Schedule</Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      ) : schedules.length === 0 ? (
        <div className="text-center py-8 px-4 rounded-sm border border-dashed border-border bg-muted/30">
          <Voicemail className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
          <p className="text-sm font-medium text-foreground">No schedules yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Add one for business hours, after hours, weekends, holidays, and more.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {schedules.map((s) => (
            <div
              key={s.id}
              className={`flex items-center gap-3 p-3 rounded-sm border ${
                s.is_active ? "border-border bg-background" : "border-dashed border-border bg-muted/20 opacity-70"
              }`}
            >
              <button
                type="button"
                onClick={() => togglePlay(s)}
                disabled={!s.audio_url}
                className="w-9 h-9 rounded-full bg-accent/10 hover:bg-accent/20 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label={playingId === s.id ? "Pause" : "Play"}
              >
                {playingId === s.id ? (
                  <Pause className="w-4 h-4 text-accent" />
                ) : (
                  <Play className="w-4 h-4 text-accent ml-0.5" />
                )}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground truncate">{s.name}</span>
                  {s.is_default && <Badge variant="secondary" className="text-[10px] py-0">Default</Badge>}
                  {!s.is_active && <Badge variant="outline" className="text-[10px] py-0">Off</Badge>}
                  {!s.ring_phones && <Badge variant="outline" className="text-[10px] py-0 border-amber-500/40 text-amber-600 dark:text-amber-400">Straight to VM</Badge>}
                </div>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDays(s.days_of_week)} · {formatTime(s.start_time)}–{formatTime(s.end_time)}</span>
                  <span className="flex items-center gap-1"><Globe2 className="w-3 h-3" /> {s.timezone.replace(/_/g, " ")}</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(s)}>
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(s.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing.id ? "Edit Schedule" : "New Voicemail Schedule"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs">Name</Label>
              <Input
                value={editing.name}
                onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Business Hours"
                className="mt-1"
              />
            </div>

            <div>
              <Label className="text-xs">Recording (MP3 or WAV, max 5 MB)</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/mpeg,audio/wav,audio/mp3,audio/x-wav,.mp3,.wav"
                hidden
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
              />
              <div className="flex items-center gap-2 mt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Uploading…</> : <><Upload className="w-3.5 h-3.5 mr-1.5" /> {editing.audio_url ? "Replace" : "Upload"} audio</>}
                </Button>
                {editing.audio_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const a = new Audio(editing.audio_url!);
                      a.play().catch(() => toast.error("Cannot play"));
                    }}
                  >
                    <Play className="w-3.5 h-3.5 mr-1.5" /> Preview
                  </Button>
                )}
                {editing.audio_url && (
                  <span className="text-[11px] text-muted-foreground">Audio attached</span>
                )}
              </div>
              {!editing.audio_url && (
                <p className="text-[10px] text-muted-foreground mt-1">No audio yet — fallback text greeting will be used.</p>
              )}
            </div>

            <div>
              <Label className="text-xs">Days</Label>
              <div className="flex gap-1 mt-1 flex-wrap">
                {DAYS.map((d) => (
                  <button
                    key={d.v}
                    type="button"
                    onClick={() => toggleDay(d.v)}
                    className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                      editing.days_of_week.includes(d.v)
                        ? "bg-accent text-accent-foreground border-accent"
                        : "bg-background text-muted-foreground border-border hover:border-accent/50"
                    }`}
                  >
                    {d.s}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Start time</Label>
                <Input
                  type="time"
                  value={editing.start_time.slice(0, 5)}
                  onChange={(e) => setEditing((p) => ({ ...p, start_time: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">End time</Label>
                <Input
                  type="time"
                  value={editing.end_time.slice(0, 5)}
                  onChange={(e) => setEditing((p) => ({ ...p, end_time: e.target.value }))}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs">Timezone</Label>
              <Select value={editing.timezone} onValueChange={(v) => setEditing((p) => ({ ...p, timezone: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz} value={tz}>{tz.replace(/_/g, " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between p-3 rounded-sm border border-border bg-muted/20">
                <div>
                  <p className="text-sm font-medium flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Ring phones first</p>
                  <p className="text-[11px] text-muted-foreground">If off, calls go straight to voicemail during this window.</p>
                </div>
                <Switch checked={editing.ring_phones} onCheckedChange={(v) => setEditing((p) => ({ ...p, ring_phones: v }))} />
              </div>

              <div className="flex items-center justify-between p-3 rounded-sm border border-border bg-muted/20">
                <div>
                  <p className="text-sm font-medium">Default fallback</p>
                  <p className="text-[11px] text-muted-foreground">Used when no other schedule's window matches the current time.</p>
                </div>
                <Switch checked={editing.is_default} onCheckedChange={(v) => setEditing((p) => ({ ...p, is_default: v }))} />
              </div>

              <div className="flex items-center justify-between p-3 rounded-sm border border-border bg-muted/20">
                <div>
                  <p className="text-sm font-medium">Active</p>
                  <p className="text-[11px] text-muted-foreground">Disable temporarily without deleting.</p>
                </div>
                <Switch checked={editing.is_active} onCheckedChange={(v) => setEditing((p) => ({ ...p, is_active: v }))} />
              </div>

              <div>
                <Label className="text-xs">Priority (lower = checked first)</Label>
                <Input
                  type="number"
                  value={editing.priority}
                  onChange={(e) => setEditing((p) => ({ ...p, priority: Number(e.target.value) || 100 }))}
                  className="mt-1"
                />
                <p className="text-[10px] text-muted-foreground mt-1">e.g. Holidays = 10, Business Hours = 100, After Hours = 200.</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Saving…</> : "Save Schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const result = String(r.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });

export default VoicemailSchedulesManager;
