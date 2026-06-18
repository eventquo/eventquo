import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, Copy, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Vow {
  id: string;
  partner_label: string;
  submission_token: string;
  vow_text: string | null;
  submitted_at: string | null;
}

export default function VowVaultSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [vows, setVows] = useState<Vow[]>([]);
  const [newLabel, setNewLabel] = useState("");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const fetchVows = async () => {
    const { data } = await (supabase.from("vow_submissions" as any) as any)
      .select("id, partner_label, submission_token, vow_text, submitted_at")
      .eq("trip_id", tripId).order("created_at");
    setVows((data || []) as Vow[]);
  };

  useEffect(() => { fetchVows(); }, [tripId]);

  const addPartner = async () => {
    if (!newLabel.trim() || !orgId) return;
    await (supabase.from("vow_submissions" as any) as any).insert({
      org_id: orgId, trip_id: tripId, partner_label: newLabel.trim(),
    });
    setNewLabel("");
    fetchVows();
  };

  const removeVow = async (id: string) => {
    await (supabase.from("vow_submissions" as any) as any).delete().eq("id", id);
    fetchVows();
  };

  const copyLink = (token: string) => {
    const url = `${window.location.origin}/vows/${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Vow submission link copied");
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><Lock className="w-4 h-4 text-violet-500" /> Vow Vault</h3>
        <p className="text-xs text-muted-foreground">Send each partner a private link. Neither can see the other's vows.</p>
      </div>

      <div className="space-y-2">
        {vows.map((v) => {
          const isRevealed = revealed[v.id];
          return (
            <div key={v.id} className="rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <p className="text-sm font-medium">{v.partner_label}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {v.submitted_at ? `Submitted ${new Date(v.submitted_at).toLocaleDateString()}` : "Awaiting submission"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => copyLink(v.submission_token)} title="Copy link">
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  {v.vow_text && (
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setRevealed({ ...revealed, [v.id]: !isRevealed })}>
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => removeVow(v.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
              {v.vow_text && isRevealed && (
                <div className="rounded bg-muted/50 p-3 text-sm font-serif whitespace-pre-wrap">{v.vow_text}</div>
              )}
              {v.vow_text && !isRevealed && (
                <p className="text-xs text-muted-foreground italic">Hidden — click the eye to reveal</p>
              )}
            </div>
          );
        })}
        {vows.length === 0 && <p className="text-xs text-muted-foreground">No partners added yet.</p>}
      </div>

      <div className="flex gap-2 rounded-lg border border-dashed p-3">
        <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Partner name (e.g. Alex)" />
        <Button onClick={addPartner}><Plus className="w-4 h-4 mr-1" /> Add</Button>
      </div>
    </div>
  );
}
