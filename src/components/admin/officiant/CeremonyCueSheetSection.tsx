import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ListOrdered, GripVertical } from "lucide-react";

interface Cue {
  id: string;
  sort_order: number;
  time_offset_seconds: number | null;
  title: string;
  cue_type: string;
  notes: string | null;
  assigned_to: string | null;
}

const CUE_TYPES = ["processional","reading","music","vow","ring","pronouncement","recessional","other"];

const fmtTime = (s: number | null) => {
  if (s == null) return "";
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
};
const parseTime = (v: string): number | null => {
  if (!v) return null;
  const parts = v.split(":");
  if (parts.length === 2) return parseInt(parts[0]) * 60 + parseInt(parts[1] || "0");
  return parseInt(v) || null;
};

export default function CeremonyCueSheetSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [cues, setCues] = useState<Cue[]>([]);
  const [newTitle, setNewTitle] = useState("");

  const fetchCues = async () => {
    const { data } = await (supabase.from("ceremony_cue_sheet_items" as any) as any)
      .select("*").eq("trip_id", tripId).order("sort_order");
    setCues((data || []) as Cue[]);
  };

  useEffect(() => { fetchCues(); }, [tripId]);

  const addCue = async () => {
    if (!newTitle.trim() || !orgId) return;
    await (supabase.from("ceremony_cue_sheet_items" as any) as any).insert({
      org_id: orgId, trip_id: tripId, title: newTitle.trim(),
      sort_order: cues.length, cue_type: "other",
    });
    setNewTitle("");
    fetchCues();
  };

  const updateCue = async (id: string, patch: Partial<Cue>) => {
    await (supabase.from("ceremony_cue_sheet_items" as any) as any).update(patch).eq("id", id);
    setCues(cues.map(c => c.id === id ? { ...c, ...patch } as Cue : c));
  };

  const removeCue = async (id: string) => {
    await (supabase.from("ceremony_cue_sheet_items" as any) as any).delete().eq("id", id);
    setCues(cues.filter(c => c.id !== id));
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><ListOrdered className="w-4 h-4 text-violet-500" /> Cue Sheet</h3>
        <p className="text-xs text-muted-foreground">Minute-by-minute ceremony breakdown.</p>
      </div>

      <div className="rounded-lg border bg-card divide-y">
        {cues.map((c, i) => (
          <div key={c.id} className="grid grid-cols-[auto_70px_1fr_140px_1fr_auto] gap-2 items-center p-2">
            <GripVertical className="w-4 h-4 text-muted-foreground" />
            <Input
              defaultValue={fmtTime(c.time_offset_seconds)}
              onBlur={(e) => updateCue(c.id, { time_offset_seconds: parseTime(e.target.value) })}
              placeholder="0:00" className="text-xs"
            />
            <Input
              defaultValue={c.title}
              onBlur={(e) => updateCue(c.id, { title: e.target.value })}
              className="text-sm"
            />
            <Select value={c.cue_type} onValueChange={(v) => updateCue(c.id, { cue_type: v })}>
              <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CUE_TYPES.map(t => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input
              defaultValue={c.notes || ""}
              onBlur={(e) => updateCue(c.id, { notes: e.target.value })}
              placeholder="Notes / who's cueing" className="text-xs"
            />
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => removeCue(c.id)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
        {cues.length === 0 && <p className="text-xs text-muted-foreground p-3">No cues yet.</p>}
      </div>

      <div className="flex gap-2 rounded-lg border border-dashed p-3">
        <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Processional begins" />
        <Button onClick={addCue}><Plus className="w-4 h-4 mr-1" /> Add cue</Button>
      </div>
    </div>
  );
}
