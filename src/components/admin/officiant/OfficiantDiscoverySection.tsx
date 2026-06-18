import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Sparkles } from "lucide-react";
import { toast } from "sonner";

interface Response {
  id: string;
  partner: "couple" | "partner_a" | "partner_b";
  question: string;
  answer: string | null;
}

const STARTER_QUESTIONS = [
  "How did the two of you meet?",
  "What is your favorite memory together?",
  "What do you love most about your partner?",
  "What's a quirky habit that makes you smile?",
  "What does marriage mean to you?",
];

const PARTNER_LABEL: Record<Response["partner"], string> = {
  couple: "Couple (together)",
  partner_a: "Partner A",
  partner_b: "Partner B",
};

export default function OfficiantDiscoverySection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [rows, setRows] = useState<Response[]>([]);
  const [loading, setLoading] = useState(true);
  const [newQ, setNewQ] = useState("");
  const [newPartner, setNewPartner] = useState<Response["partner"]>("couple");

  const fetchRows = async () => {
    const { data } = await (supabase.from("officiant_discovery_responses" as any) as any)
      .select("id, partner, question, answer")
      .eq("trip_id", tripId)
      .order("created_at");
    setRows((data || []) as Response[]);
    setLoading(false);
  };

  useEffect(() => { fetchRows(); }, [tripId]);

  const seedStarters = async () => {
    if (!orgId) return;
    const payload = STARTER_QUESTIONS.map((q) => ({
      org_id: orgId, trip_id: tripId, partner: "couple", question: q,
    }));
    await (supabase.from("officiant_discovery_responses" as any) as any).insert(payload);
    fetchRows();
  };

  const addQuestion = async () => {
    if (!newQ.trim() || !orgId) return;
    await (supabase.from("officiant_discovery_responses" as any) as any).insert({
      org_id: orgId, trip_id: tripId, partner: newPartner, question: newQ.trim(),
    });
    setNewQ("");
    fetchRows();
  };

  const updateAnswer = async (id: string, answer: string) => {
    await (supabase.from("officiant_discovery_responses" as any) as any)
      .update({ answer, submitted_at: new Date().toISOString() }).eq("id", id);
  };

  const removeRow = async (id: string) => {
    await (supabase.from("officiant_discovery_responses" as any) as any).delete().eq("id", id);
    setRows(rows.filter(r => r.id !== id));
    toast.success("Question removed");
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4 text-violet-500" /> Discovery</h3>
          <p className="text-xs text-muted-foreground">Gather the couple's story to craft a personalized ceremony.</p>
        </div>
        {rows.length === 0 && (
          <Button size="sm" variant="outline" onClick={seedStarters}>Load starter questions</Button>
        )}
      </div>

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="rounded-lg border bg-card p-3">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <p className="text-sm font-medium">{r.question}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">{PARTNER_LABEL[r.partner]}</p>
              </div>
              <Button size="icon" variant="ghost" onClick={() => removeRow(r.id)} className="h-7 w-7"><Trash2 className="w-3.5 h-3.5" /></Button>
            </div>
            <Textarea
              defaultValue={r.answer || ""}
              placeholder="Their answer…"
              className="text-sm"
              onBlur={(e) => updateAnswer(r.id, e.target.value)}
            />
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-dashed p-3 space-y-2">
        <p className="text-xs font-medium">Add a question</p>
        <div className="flex gap-2">
          <Select value={newPartner} onValueChange={(v) => setNewPartner(v as Response["partner"])}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="couple">Couple</SelectItem>
              <SelectItem value="partner_a">Partner A</SelectItem>
              <SelectItem value="partner_b">Partner B</SelectItem>
            </SelectContent>
          </Select>
          <Input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Question…" />
          <Button onClick={addQuestion}><Plus className="w-4 h-4" /></Button>
        </div>
      </div>
    </div>
  );
}
