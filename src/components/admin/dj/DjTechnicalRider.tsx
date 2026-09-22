import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Zap, Volume2, Truck, Radio, Save, Pencil } from "lucide-react";
import { toast } from "sonner";

interface RiderData {
  id?: string;
  power_source_notes: string;
  rig_configuration: string;
  load_in_access: string;
  db_limit: number | null;
  hard_stop_time: string;
  sound_restriction_notes: string;
}

const RIG_OPTIONS = [
  { value: "standard", label: "Standard Setup", desc: "Full PA + booth monitor + basic lighting" },
  { value: "minimalist", label: "Minimalist / Cocktail", desc: "Compact speaker setup, no subs" },
  { value: "full_club", label: "Full Club Lighting", desc: "Full PA + subs + intelligent lighting rig" },
];

const DjTechnicalRider = ({ tripId }: { tripId: string }) => {
  const [rider, setRider] = useState<RiderData>({
    power_source_notes: "",
    rig_configuration: "standard",
    load_in_access: "",
    db_limit: null,
    hard_stop_time: "",
    sound_restriction_notes: "",
  });
  const [riderId, setRiderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("dj_technical_rider" as any).select("*").eq("trip_id", tripId).maybeSingle() as any);
      if (data) {
        setRiderId(data.id);
        setRider({
          power_source_notes: data.power_source_notes || "",
          rig_configuration: data.rig_configuration || "standard",
          load_in_access: data.load_in_access || "",
          db_limit: data.db_limit,
          hard_stop_time: data.hard_stop_time || "",
          sound_restriction_notes: data.sound_restriction_notes || "",
        });
      } else {
        setEditing(true);
      }
      setLoading(false);
    })();
  }, [tripId]);

  const save = async () => {
    setSaving(true);
    const payload = { ...rider, trip_id: tripId };
    if (riderId) {
      await (supabase.from("dj_technical_rider" as any).update(payload).eq("id", riderId) as any);
    } else {
      const { data } = await (supabase.from("dj_technical_rider" as any).insert(payload).select("id").single() as any);
      if (data) setRiderId(data.id);
    }
    setSaving(false);
    setEditing(false);
    toast.success("Technical rider saved");
  };

  if (loading) return <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Radio className="w-4 h-4 text-accent" /></span>
          Technical Rider
        </h2>
        {!editing && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)} className="gap-1.5 text-xs">
            <Pencil className="w-3.5 h-3.5" /> Edit
          </Button>
        )}
      </div>

      {/* Rig Configuration */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 mb-2">
          <Zap className="w-3.5 h-3.5" /> Rig Configuration
        </label>
        {editing ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {RIG_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setRider({ ...rider, rig_configuration: opt.value })}
                className={`text-left p-3 rounded-lg border-2 transition-all ${
                  rider.rig_configuration === opt.value
                    ? "border-accent bg-accent/5"
                    : "border-border hover:border-accent/40"
                }`}
              >
                <p className="text-sm font-semibold text-foreground">{opt.label}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-foreground">{RIG_OPTIONS.find(o => o.value === rider.rig_configuration)?.label || rider.rig_configuration}</p>
        )}
      </div>

      {/* Power Source Map */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 mb-2">
          <Zap className="w-3.5 h-3.5" /> Power Source Map
        </label>
        {editing ? (
          <Textarea
            placeholder="Exact outlet locations, distance from booth, dedicated circuits…"
            value={rider.power_source_notes}
            onChange={(e) => setRider({ ...rider, power_source_notes: e.target.value })}
            rows={3}
          />
        ) : (
          <p className="text-sm text-foreground whitespace-pre-wrap">{rider.power_source_notes || <span className="text-muted-foreground italic">Not specified</span>}</p>
        )}
      </div>

      {/* Load-In / Load-Out Access */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 mb-2">
          <Truck className="w-3.5 h-3.5" /> Load-In / Load-Out Access
        </label>
        {editing ? (
          <Textarea
            placeholder="Freight elevator, stairs, company parking, dock access…"
            value={rider.load_in_access}
            onChange={(e) => setRider({ ...rider, load_in_access: e.target.value })}
            rows={3}
          />
        ) : (
          <p className="text-sm text-foreground whitespace-pre-wrap">{rider.load_in_access || <span className="text-muted-foreground italic">Not specified</span>}</p>
        )}
      </div>

      {/* Sound Restrictions */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 mb-2">
          <Volume2 className="w-3.5 h-3.5" /> Venue Sound Restrictions
        </label>
        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">dB Limit</label>
                <Input
                  type="number"
                  placeholder="e.g. 95"
                  value={rider.db_limit ?? ""}
                  onChange={(e) => setRider({ ...rider, db_limit: e.target.value ? parseInt(e.target.value) : null })}
                />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Hard Stop Time</label>
                <Input
                  type="time"
                  value={rider.hard_stop_time}
                  onChange={(e) => setRider({ ...rider, hard_stop_time: e.target.value })}
                />
              </div>
            </div>
            <Textarea
              placeholder="Additional sound restriction notes…"
              value={rider.sound_restriction_notes}
              onChange={(e) => setRider({ ...rider, sound_restriction_notes: e.target.value })}
              rows={2}
            />
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex gap-4 text-sm">
              {rider.db_limit && <span className="text-foreground"><span className="text-muted-foreground">dB Limit:</span> {rider.db_limit} dB</span>}
              {rider.hard_stop_time && <span className="text-foreground"><span className="text-muted-foreground">Hard Stop:</span> {rider.hard_stop_time}</span>}
            </div>
            {rider.sound_restriction_notes && <p className="text-sm text-foreground whitespace-pre-wrap">{rider.sound_restriction_notes}</p>}
            {!rider.db_limit && !rider.hard_stop_time && !rider.sound_restriction_notes && <p className="text-sm text-muted-foreground italic">No restrictions specified</p>}
          </div>
        )}
      </div>

      {editing && (
        <Button onClick={save} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Rider
        </Button>
      )}
    </div>
  );
};

export default DjTechnicalRider;
