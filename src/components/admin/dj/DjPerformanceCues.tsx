import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Radio, Plus, Trash2, Mic, Music, ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface Cue {
  id: string;
  cue_type: string;
  title: string;
  description: string | null;
  linked_song: string | null;
  song_start_time: string | null;
  block_id: string | null;
  sort_order: number;
}

interface EventItem {
  id: string;
  title: string;
  start_time: string | null;
}

const CUE_TYPES: Record<string, { label: string; icon: typeof ArrowRightLeft; color: string }> = {
  transition: { label: "Transition", icon: ArrowRightLeft, color: "bg-purple-100 text-purple-800 border-purple-200" },
  song_trigger: { label: "Song Trigger", icon: Music, color: "bg-green-100 text-green-800 border-green-200" },
  mic_cue: { label: "Mic Cue", icon: Mic, color: "bg-blue-100 text-blue-800 border-blue-200" },
};

const DjPerformanceCues = ({ tripId }: { tripId: string }) => {
  const [cues, setCues] = useState<Cue[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingCue, setAddingCue] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCue, setNewCue] = useState({ cue_type: "transition", title: "", description: "", linked_song: "", song_start_time: "", block_id: "" });

  const fetchAll = async () => {
    const [{ data: c }, { data: blocks }] = await Promise.all([
      (supabase.from("dj_performance_cues" as any).select("*").eq("trip_id", tripId).order("sort_order") as any),
      (supabase.from("itinerary_blocks" as any).select("id, title, start_time").eq("trip_id", tripId).order("start_time") as any),
    ]);

    const blockIds = (blocks || []).map((b: any) => b.id);
    let eventItems: EventItem[] = [];
    if (blockIds.length > 0) {
      const { data: be } = await (supabase.from("block_events" as any).select("id, title, start_time, block_id").in("block_id", blockIds).order("sort_order") as any);
      eventItems = (be || []).map((ev: any) => ({
        id: ev.id,
        title: ev.title,
        start_time: ev.start_time,
      }));
    }

    setCues((c || []) as Cue[]);
    setEvents(eventItems);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  const addCue = async () => {
    if (!newCue.title.trim()) return;
    await (supabase.from("dj_performance_cues" as any).insert({
      trip_id: tripId,
      cue_type: newCue.cue_type,
      title: newCue.title,
      description: newCue.description || null,
      linked_song: newCue.linked_song || null,
      song_start_time: newCue.song_start_time || null,
      block_id: newCue.block_id || null,
      sort_order: cues.length,
    }) as any);
    setNewCue({ cue_type: "transition", title: "", description: "", linked_song: "", song_start_time: "", block_id: "" });
    setAddingCue(false);
    fetchAll();
    toast.success("Cue added");
  };

  const updateCue = async (id: string, updates: Partial<Cue>) => {
    await (supabase.from("dj_performance_cues" as any).update(updates).eq("id", id) as any);
    fetchAll();
    setEditingId(null);
  };

  const deleteCue = async (id: string) => {
    await (supabase.from("dj_performance_cues" as any).delete().eq("id", id) as any);
    fetchAll();
    toast.success("Cue removed");
  };

  const getEventLabel = (eventId: string | null) => {
    if (!eventId) return null;
    const ev = events.find(e => e.id === eventId);
    if (!ev) return null;
    return `${ev.start_time ? ev.start_time.slice(0, 5) + " — " : ""}${ev.title}`;
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  const renderCueForm = (formState: typeof newCue, onChange: (updates: Partial<typeof newCue>) => void, onSave: () => void, onCancel: () => void, saveLabel: string) => (
    <div className="p-4 rounded-lg border border-accent/30 bg-accent/5 space-y-3">
      <div className="flex gap-1 bg-muted/50 rounded-lg p-1">
        {Object.entries(CUE_TYPES).map(([key, cfg]) => (
          <button
            key={key}
            onClick={() => onChange({ cue_type: key })}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-all ${
              formState.cue_type === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <cfg.icon className="w-3 h-3" />
            {cfg.label}
          </button>
        ))}
      </div>
      <Input placeholder="Cue title *" value={formState.title} onChange={(e) => onChange({ title: e.target.value })} autoFocus />
      {(formState.cue_type === "song_trigger") && (
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Song name" value={formState.linked_song} onChange={(e) => onChange({ linked_song: e.target.value })} />
          <Input placeholder="Start at (e.g. 0:45)" value={formState.song_start_time} onChange={(e) => onChange({ song_start_time: e.target.value })} />
        </div>
      )}
      <Textarea
        placeholder={formState.cue_type === "transition" ? "e.g. Fade from ceremony to cocktail hour…" : formState.cue_type === "mic_cue" ? "e.g. Hand wireless mic to best man…" : "Notes…"}
        value={formState.description}
        onChange={(e) => onChange({ description: e.target.value })}
        rows={2}
      />
      <select
        value={formState.block_id}
        onChange={(e) => onChange({ block_id: e.target.value })}
        className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
      >
        <option value="">Link to event…</option>
        {events.map(ev => (
          <option key={ev.id} value={ev.id}>
            {ev.start_time ? `${ev.start_time.slice(0, 5)} — ` : ""}{ev.title}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <Button size="sm" onClick={onSave} disabled={!formState.title.trim()}>{saveLabel}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Radio className="w-4 h-4 text-accent" /></span>
          Performance Cues
        </h2>
      </div>

      <p className="text-xs text-muted-foreground -mt-2">Audio-visual triggers, transition points, and mic cues linked to your events.</p>

      <div className="space-y-2">
        {cues.length === 0 && !addingCue && (
          <p className="text-sm text-muted-foreground py-4 text-center">No performance cues yet. Add transitions, song triggers, and mic cues.</p>
        )}

        {cues.map((cue) => {
          const typeConfig = CUE_TYPES[cue.cue_type] || CUE_TYPES.transition;
          const TypeIcon = typeConfig.icon;
          const eventLabel = getEventLabel(cue.block_id);

          if (editingId === cue.id) {
            const editState = {
              cue_type: cue.cue_type,
              title: cue.title,
              description: cue.description || "",
              linked_song: cue.linked_song || "",
              song_start_time: cue.song_start_time || "",
              block_id: cue.block_id || "",
            };
            return (
              <div key={cue.id}>
                {renderCueForm(
                  editState,
                  (updates) => setCues(prev => prev.map(c => c.id === cue.id ? { ...c, ...updates } as any : c)),
                  () => updateCue(cue.id, { cue_type: cue.cue_type, title: cue.title, description: cue.description, linked_song: cue.linked_song, song_start_time: cue.song_start_time, block_id: cue.block_id }),
                  () => { setEditingId(null); fetchAll(); },
                  "Save"
                )}
              </div>
            );
          }

          return (
            <div
              key={cue.id}
              onClick={() => setEditingId(cue.id)}
              className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card cursor-pointer transition-all hover:border-accent/40"
            >
              <div className={`shrink-0 mt-0.5 w-8 h-8 rounded-full flex items-center justify-center ${typeConfig.color}`}>
                <TypeIcon className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground">{cue.title}</span>
                  <Badge variant="outline" className={`text-[10px] ${typeConfig.color}`}>{typeConfig.label}</Badge>
                  {eventLabel && <Badge variant="outline" className="text-[10px]">{eventLabel}</Badge>}
                </div>
                {cue.linked_song && (
                  <p className="text-[11px] text-accent mt-0.5 flex items-center gap-1">
                    <Music className="w-2.5 h-2.5" />
                    {cue.linked_song}{cue.song_start_time ? ` — start at ${cue.song_start_time}` : ""}
                  </p>
                )}
                {cue.description && <p className="text-[11px] text-muted-foreground mt-0.5">{cue.description}</p>}
              </div>
              <button onClick={(e) => { e.stopPropagation(); deleteCue(cue.id); }} className="text-muted-foreground hover:text-destructive transition-colors shrink-0">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}

        {addingCue ? (
          renderCueForm(
            newCue,
            (updates) => setNewCue(prev => ({ ...prev, ...updates })),
            addCue,
            () => { setAddingCue(false); setNewCue({ cue_type: "transition", title: "", description: "", linked_song: "", song_start_time: "", block_id: "" }); },
            "Add Cue"
          )
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAddingCue(true)} className="gap-1.5 w-full mt-2">
            <Plus className="w-3.5 h-3.5" /> Add Cue
          </Button>
        )}
      </div>
    </div>
  );
};

export default DjPerformanceCues;
