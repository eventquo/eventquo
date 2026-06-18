import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Users } from "lucide-react";

interface Rehearsal {
  id?: string;
  processional_order: any[];
  seating_notes: string | null;
  handoffs: any[];
  general_notes: string | null;
}

const EMPTY: Rehearsal = { processional_order: [], seating_notes: "", handoffs: [], general_notes: "" };

export default function RehearsalBlockingSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [data, setData] = useState<Rehearsal>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [processionalText, setProcessionalText] = useState("");
  const [handoffsText, setHandoffsText] = useState("");

  useEffect(() => {
    (async () => {
      const { data: row } = await (supabase.from("rehearsal_notes" as any) as any)
        .select("*").eq("trip_id", tripId).maybeSingle();
      if (row) {
        setData(row as Rehearsal);
        setProcessionalText((((row as any).processional_order) || []).join("\n"));
        setHandoffsText((((row as any).handoffs) || []).map((h: any) => typeof h === "string" ? h : `${h.item || ""} — ${h.person || ""}`).join("\n"));
      }
      setLoading(false);
    })();
  }, [tripId]);

  const save = async (patch: Partial<Rehearsal>) => {
    if (!orgId) return;
    const next = { ...data, ...patch };
    setData(next);
    if (data.id) {
      await (supabase.from("rehearsal_notes" as any) as any).update(patch).eq("id", data.id);
    } else {
      const { data: row } = await (supabase.from("rehearsal_notes" as any) as any).insert({
        org_id: orgId, trip_id: tripId, ...next,
      }).select("id").single();
      if (row) setData({ ...next, id: (row as any).id });
    }
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><Users className="w-4 h-4 text-violet-500" /> Rehearsal Blocking</h3>
        <p className="text-xs text-muted-foreground">Standing order, seating, and hand-offs.</p>
      </div>

      <div className="rounded-lg border bg-card p-4 space-y-4">
        <div>
          <Label className="text-xs">Processional order (one per line)</Label>
          <Textarea
            value={processionalText}
            onChange={(e) => setProcessionalText(e.target.value)}
            onBlur={() => save({ processional_order: processionalText.split("\n").map(s => s.trim()).filter(Boolean) })}
            placeholder={"Grandparents\nParents\nBridesmaids…"}
            className="min-h-[140px]"
          />
        </div>

        <div>
          <Label className="text-xs">Seating notes (parents, VIPs)</Label>
          <Textarea
            defaultValue={data.seating_notes || ""}
            onBlur={(e) => save({ seating_notes: e.target.value })}
            placeholder="Front row left: bride's parents…"
          />
        </div>

        <div>
          <Label className="text-xs">Hand-offs (one per line)</Label>
          <Textarea
            value={handoffsText}
            onChange={(e) => setHandoffsText(e.target.value)}
            onBlur={() => save({ handoffs: handoffsText.split("\n").map(s => s.trim()).filter(Boolean) })}
            placeholder={"Bouquet — Maid of Honor\nRings — Best Man"}
          />
        </div>

        <div>
          <Label className="text-xs">General notes</Label>
          <Textarea
            defaultValue={data.general_notes || ""}
            onBlur={(e) => save({ general_notes: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
