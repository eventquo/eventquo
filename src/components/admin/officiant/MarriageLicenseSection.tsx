import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Stamp } from "lucide-react";
import { toast } from "sonner";

interface License {
  id?: string;
  obtained: boolean;
  obtained_date: string | null;
  bringer_name: string | null;
  witness_1_name: string | null;
  witness_2_name: string | null;
  registry_office: string | null;
  mailed_back_date: string | null;
  notes: string | null;
}

const EMPTY: License = {
  obtained: false, obtained_date: null, bringer_name: null,
  witness_1_name: null, witness_2_name: null, registry_office: null,
  mailed_back_date: null, notes: null,
};

export default function MarriageLicenseSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [data, setData] = useState<License>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: row } = await (supabase.from("marriage_license_checklists" as any) as any)
        .select("*").eq("trip_id", tripId).maybeSingle();
      if (row) setData(row as License);
      setLoading(false);
    })();
  }, [tripId]);

  const save = async (patch: Partial<License>) => {
    if (!orgId) return;
    const next = { ...data, ...patch };
    setData(next);
    if (data.id) {
      await (supabase.from("marriage_license_checklists" as any) as any).update(patch).eq("id", data.id);
    } else {
      const { data: row } = await (supabase.from("marriage_license_checklists" as any) as any).insert({
        org_id: orgId, trip_id: tripId, ...next,
      }).select("id").single();
      if (row) setData({ ...next, id: (row as any).id });
    }
  };

  const onBlur = (field: keyof License) => (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    save({ [field]: e.target.value || null } as any);

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><Stamp className="w-4 h-4 text-violet-500" /> License & Legal Tracker</h3>
        <p className="text-xs text-muted-foreground">Chain of custody for the marriage license.</p>
      </div>

      <div className="rounded-lg border bg-card divide-y">
        <div className="flex items-center justify-between p-3">
          <div>
            <Label className="text-sm">Couple has obtained the license</Label>
            <p className="text-xs text-muted-foreground">Required before the ceremony day</p>
          </div>
          <Switch checked={data.obtained} onCheckedChange={(v) => save({ obtained: v })} />
        </div>

        <div className="grid sm:grid-cols-2 gap-3 p-3">
          <div>
            <Label className="text-xs">Date obtained</Label>
            <Input type="date" defaultValue={data.obtained_date || ""} onBlur={onBlur("obtained_date")} />
          </div>
          <div>
            <Label className="text-xs">Registry office</Label>
            <Input defaultValue={data.registry_office || ""} onBlur={onBlur("registry_office")} placeholder="County clerk, etc." />
          </div>
          <div>
            <Label className="text-xs">Who is bringing it to the venue?</Label>
            <Input defaultValue={data.bringer_name || ""} onBlur={onBlur("bringer_name")} />
          </div>
          <div>
            <Label className="text-xs">Date mailed back</Label>
            <Input type="date" defaultValue={data.mailed_back_date || ""} onBlur={onBlur("mailed_back_date")} />
          </div>
          <div>
            <Label className="text-xs">Witness 1</Label>
            <Input defaultValue={data.witness_1_name || ""} onBlur={onBlur("witness_1_name")} />
          </div>
          <div>
            <Label className="text-xs">Witness 2</Label>
            <Input defaultValue={data.witness_2_name || ""} onBlur={onBlur("witness_2_name")} />
          </div>
        </div>

        <div className="p-3">
          <Label className="text-xs">Notes</Label>
          <Textarea defaultValue={data.notes || ""} onBlur={onBlur("notes") as any} placeholder="Anything to remember…" />
        </div>
      </div>
    </div>
  );
}
