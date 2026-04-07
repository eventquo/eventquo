import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Mic, Plus, Trash2, Star, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface EmceeEntry {
  id: string;
  person_name: string;
  phonetic: string | null;
  announcement_cue: string | null;
  block_id: string | null;
  sort_order: number;
  is_key_phrase: boolean;
}

interface EventItem {
  id: string;
  title: string;
  start_time: string | null;
  block_title: string | null;
}

const DjEmceeScript = ({ tripId }: { tripId: string }) => {
  const [entries, setEntries] = useState<EmceeEntry[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingEntry, setAddingEntry] = useState(false);
  const [newEntry, setNewEntry] = useState({ person_name: "", phonetic: "", announcement_cue: "", block_id: "", is_key_phrase: false });
  const [editingId, setEditingId] = useState<string | null>(null);

  const fetchAll = async () => {
    const [{ data: e }, { data: blocks }] = await Promise.all([
      (supabase.from("dj_emcee_entries" as any).select("*").eq("trip_id", tripId).order("sort_order") as any),
      (supabase.from("itinerary_blocks" as any).select("id, title, start_time").eq("trip_id", tripId).order("start_time") as any),
    ]);

    // Fetch block_events for all blocks
    const blockIds = (blocks || []).map((b: any) => b.id);
    let eventItems: EventItem[] = [];
    if (blockIds.length > 0) {
      const { data: be } = await (supabase.from("block_events" as any).select("id, title, start_time, block_id").in("block_id", blockIds).order("sort_order") as any);
      const blockMap = new Map((blocks || []).map((b: any) => [b.id, b.title]));
      eventItems = (be || []).map((ev: any) => ({
        id: ev.id,
        title: ev.title,
        start_time: ev.start_time,
        block_title: blockMap.get(ev.block_id) || null,
      }));
    }

    setEntries((e || []) as EmceeEntry[]);
    setEvents(eventItems);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  const addEntry = async () => {
    if (!newEntry.person_name.trim()) return;
    await (supabase.from("dj_emcee_entries" as any).insert({
      trip_id: tripId,
      person_name: newEntry.person_name,
      phonetic: newEntry.phonetic || null,
      announcement_cue: newEntry.announcement_cue || null,
      block_id: newEntry.block_id || null,
      is_key_phrase: newEntry.is_key_phrase,
      sort_order: entries.length,
    }) as any);
    setNewEntry({ person_name: "", phonetic: "", announcement_cue: "", block_id: "", is_key_phrase: false });
    setAddingEntry(false);
    fetchAll();
    toast.success("Entry added");
  };

  const updateEntry = async (id: string, updates: Partial<EmceeEntry>) => {
    await (supabase.from("dj_emcee_entries" as any).update(updates).eq("id", id) as any);
    fetchAll();
  };

  const deleteEntry = async (id: string) => {
    await (supabase.from("dj_emcee_entries" as any).delete().eq("id", id) as any);
    fetchAll();
    toast.success("Entry removed");
  };

  const getEventLabel = (eventId: string | null) => {
    if (!eventId) return null;
    const ev = events.find(e => e.id === eventId);
    if (!ev) return null;
    const time = ev.start_time ? ev.start_time.slice(0, 5) + " — " : "";
    return `${time}${ev.title}`;
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Mic className="w-4 h-4 text-accent" /></span>
          Emcee Script & Pronunciations
        </h2>
      </div>

      <p className="text-xs text-muted-foreground -mt-2">Add names with phonetic pronunciation guides and announcement cues for each moment.</p>

      <div className="space-y-2">
        {entries.length === 0 && !addingEntry && (
          <p className="text-sm text-muted-foreground py-4 text-center">No emcee entries yet. Add names, key phrases, and announcement cues.</p>
        )}

        {entries.map((entry) => {
          const isEditing = editingId === entry.id;
          const eventLabel = getEventLabel(entry.block_id);

          if (isEditing) {
            return (
              <div key={entry.id} className="p-4 rounded-lg border border-accent/30 bg-accent/5 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Name / Phrase</label>
                    <Input
                      value={entry.person_name}
                      onChange={(e) => setEntries(prev => prev.map(en => en.id === entry.id ? { ...en, person_name: e.target.value } : en))}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Sounds Like</label>
                    <Input
                      placeholder="e.g. Mah-REE-ah"
                      value={entry.phonetic || ""}
                      onChange={(e) => setEntries(prev => prev.map(en => en.id === entry.id ? { ...en, phonetic: e.target.value } : en))}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground mb-1 block">Announcement Cue</label>
                  <Textarea
                    placeholder="e.g. Introduce the Groom's parents first, then the Bride's"
                    value={entry.announcement_cue || ""}
                    onChange={(e) => setEntries(prev => prev.map(en => en.id === entry.id ? { ...en, announcement_cue: e.target.value } : en))}
                    rows={2}
                  />
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <label className="text-[11px] text-muted-foreground mb-1 block">Linked Event</label>
                    <select
                      value={entry.block_id || ""}
                      onChange={(e) => setEntries(prev => prev.map(en => en.id === entry.id ? { ...en, block_id: e.target.value || null } : en))}
                      className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
                    >
                      <option value="">None</option>
                      {events.map(ev => (
                        <option key={ev.id} value={ev.id}>
                          {ev.start_time ? `${ev.start_time.slice(0, 5)} — ` : ""}{ev.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={entry.is_key_phrase}
                      onChange={(e) => setEntries(prev => prev.map(en => en.id === entry.id ? { ...en, is_key_phrase: e.target.checked } : en))}
                      className="rounded"
                    />
                    <span className="text-xs text-muted-foreground">Key Phrase</span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { updateEntry(entry.id, { person_name: entry.person_name, phonetic: entry.phonetic, announcement_cue: entry.announcement_cue, block_id: entry.block_id, is_key_phrase: entry.is_key_phrase }); setEditingId(null); }}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEditingId(null); fetchAll(); }}>Cancel</Button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={entry.id}
              onClick={() => setEditingId(entry.id)}
              className={`p-3 rounded-lg border cursor-pointer transition-all hover:border-accent/40 ${entry.is_key_phrase ? "border-accent/30 bg-accent/5" : "border-border bg-card"}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm ${entry.is_key_phrase ? "font-bold text-accent" : "font-medium text-foreground"}`}>
                      {entry.is_key_phrase && <Star className="w-3 h-3 inline mr-1" />}
                      {entry.person_name}
                    </span>
                    {entry.phonetic && (
                      <span className="text-[11px] text-accent bg-accent/10 px-2 py-0.5 rounded-full font-mono italic">
                        <Volume2 className="w-2.5 h-2.5 inline mr-0.5" /> {entry.phonetic}
                      </span>
                    )}
                    {eventLabel && (
                      <Badge variant="outline" className="text-[10px]">{eventLabel}</Badge>
                    )}
                  </div>
                  {entry.announcement_cue && (
                    <p className="text-[11px] text-muted-foreground mt-1">{entry.announcement_cue}</p>
                  )}
                </div>
                <button onClick={(e) => { e.stopPropagation(); deleteEntry(entry.id); }} className="text-muted-foreground hover:text-destructive transition-colors shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {addingEntry ? (
          <div className="p-4 rounded-lg border border-accent/30 bg-accent/5 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Name / Key Phrase *</label>
                <Input placeholder="e.g. Maria Rodriguez" value={newEntry.person_name} onChange={(e) => setNewEntry({ ...newEntry, person_name: e.target.value })} autoFocus />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Sounds Like</label>
                <Input placeholder="e.g. Mah-REE-ah" value={newEntry.phonetic} onChange={(e) => setNewEntry({ ...newEntry, phonetic: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground mb-1 block">Announcement Cue</label>
              <Textarea
                placeholder="e.g. 'Please welcome, for the first time as a married couple…'"
                value={newEntry.announcement_cue}
                onChange={(e) => setNewEntry({ ...newEntry, announcement_cue: e.target.value })}
                rows={2}
              />
            </div>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <select
                  value={newEntry.block_id}
                  onChange={(e) => setNewEntry({ ...newEntry, block_id: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
                >
                  <option value="">Link to event…</option>
                  {events.map(ev => (
                    <option key={ev.id} value={ev.id}>
                      {ev.start_time ? `${ev.start_time.slice(0, 5)} — ` : ""}{ev.title}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={newEntry.is_key_phrase} onChange={(e) => setNewEntry({ ...newEntry, is_key_phrase: e.target.checked })} className="rounded" />
                <span className="text-xs text-muted-foreground">Key Phrase</span>
              </label>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={addEntry} disabled={!newEntry.person_name.trim()}>Add Entry</Button>
              <Button size="sm" variant="ghost" onClick={() => setAddingEntry(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAddingEntry(true)} className="gap-1.5 w-full mt-2">
            <Plus className="w-3.5 h-3.5" /> Add Entry
          </Button>
        )}
      </div>
    </div>
  );
};

export default DjEmceeScript;
