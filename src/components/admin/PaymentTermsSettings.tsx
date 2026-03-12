import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, Loader2, Star } from "lucide-react";
import { toast } from "sonner";

interface PaymentTerm {
  id: string;
  label: string;
  deposit_percent: number;
  balance_due_days: number;
  description: string | null;
  is_default: boolean;
  sort_order: number;
}

const PaymentTermsSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [terms, setTerms] = useState<PaymentTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ label: "", deposit_percent: "30", balance_due_days: "30", description: "" });
  const [saving, setSaving] = useState(false);

  const fetchTerms = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("payment_terms" as any).select("*").eq("org_id", orgId).order("sort_order") as any);
    setTerms((data as PaymentTerm[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTerms(); }, [orgId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await (supabase.from("payment_terms" as any) as any).insert({
      label: form.label.trim(),
      deposit_percent: parseFloat(form.deposit_percent) || 30,
      balance_due_days: parseInt(form.balance_due_days) || 30,
      description: form.description.trim() || null,
      org_id: orgId,
    });
    setSaving(false);
    if (error) { toast.error("Failed to add payment term"); return; }
    toast.success("Payment term added");
    setShowAdd(false);
    setForm({ label: "", deposit_percent: "30", balance_due_days: "30", description: "" });
    fetchTerms();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this payment term?")) return;
    await (supabase.from("payment_terms" as any) as any).delete().eq("id", id);
    toast.success("Payment term deleted");
    fetchTerms();
  };

  const handleSetDefault = async (id: string) => {
    // Clear all defaults first
    await (supabase.from("payment_terms" as any) as any).update({ is_default: false }).neq("id", "00000000-0000-0000-0000-000000000000");
    await (supabase.from("payment_terms" as any) as any).update({ is_default: true }).eq("id", id);
    toast.success("Default payment term updated");
    fetchTerms();
  };

  if (loading || orgLoading) return <div className="flex items-center gap-2 text-muted-foreground py-8"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-serif font-semibold text-foreground">Payment Terms</h2>
          <p className="text-sm text-muted-foreground">Define payment term templates for booking links.</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)} className="gap-1.5">
          <Plus className="w-4 h-4" /> Add Term
        </Button>
      </div>

      {terms.length === 0 && !showAdd && (
        <div className="text-center py-10 border border-dashed border-border rounded-sm">
          <p className="text-sm text-muted-foreground mb-3">No payment terms defined yet.</p>
          <Button size="sm" variant="outline" onClick={() => setShowAdd(true)} className="gap-1.5">
            <Plus className="w-4 h-4" /> Create your first term
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {terms.map((term) => (
          <div key={term.id} className="flex items-center justify-between p-4 border border-border rounded-sm bg-card">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">{term.label}</p>
                {term.is_default && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-accent/10 text-accent rounded-full border border-accent/20">
                    <Star className="w-3 h-3" /> Default
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {term.deposit_percent}% deposit · Balance due {term.balance_due_days} days before event
              </p>
              {term.description && <p className="text-xs text-muted-foreground mt-1 italic">{term.description}</p>}
            </div>
            <div className="flex items-center gap-2 ml-4 shrink-0">
              {!term.is_default && (
                <Button size="sm" variant="ghost" onClick={() => handleSetDefault(term.id)} className="text-xs gap-1">
                  <Star className="w-3.5 h-3.5" /> Set Default
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => handleDelete(term.id)} className="text-destructive hover:text-destructive">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="mt-4 p-4 border border-border rounded-sm bg-card space-y-3">
          <Input placeholder="e.g. 30% Deposit / Balance 30 days before" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Deposit %</label>
              <Input type="number" min="0" max="100" value={form.deposit_percent} onChange={(e) => setForm({ ...form, deposit_percent: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Balance due (days before)</label>
              <Input type="number" min="0" value={form.balance_due_days} onChange={(e) => setForm({ ...form, balance_due_days: e.target.value })} />
            </div>
          </div>
          <Textarea placeholder="Optional description…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />} Save
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};

export default PaymentTermsSettings;
