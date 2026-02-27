import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

interface OrgFees {
  id: string;
  org_id: string;
  tax_rate: number;
  management_fee_rate: number;
}

const FeeSettings = () => {
  const [fees, setFees] = useState<OrgFees | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [taxRate, setTaxRate] = useState("");
  const [mgmtRate, setMgmtRate] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);

  const fetchFees = async () => {
    setLoading(true);
    // Get the user's org_id
    const { data: orgData } = await supabase.rpc("get_user_org_id");
    const resolvedOrgId = orgData as string | null;
    setOrgId(resolvedOrgId);

    const { data } = await (supabase.from("org_fees" as any).select("*").maybeSingle() as any);
    const f = data as OrgFees | null;
    setFees(f);
    setTaxRate(f?.tax_rate?.toString() || "0");
    setMgmtRate(f?.management_fee_rate?.toString() || "0");
    setLoading(false);
  };

  useEffect(() => { fetchFees(); }, []);

  const save = async () => {
    setSaving(true);
    const payload = {
      tax_rate: parseFloat(taxRate) || 0,
      management_fee_rate: parseFloat(mgmtRate) || 0,
    };

    let error: any = null;
    if (fees) {
      const res = await (supabase.from("org_fees" as any) as any).update(payload).eq("id", fees.id);
      error = res.error;
    } else {
      if (!orgId) { toast.error("Could not determine your organization"); setSaving(false); return; }
      const res = await (supabase.from("org_fees" as any) as any).insert({ ...payload, org_id: orgId });
      error = res.error;
    }
    if (error) {
      toast.error("Failed to save fee settings");
      console.error(error);
    } else {
      toast.success("Fee settings saved");
    }
    setSaving(false);
    fetchFees();
  };

  if (loading) return <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-serif font-medium text-foreground mb-1">Fee Configuration</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Set your tax rate and management fee percentage. These will be applied to event vendor costs.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
        <div>
          <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Tax Rate (%)</label>
          <Input
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="e.g. 5"
            value={taxRate}
            onChange={(e) => setTaxRate(e.target.value)}
          />
          <p className="text-[10px] text-muted-foreground mt-1">Applied to vendor costs on invoices</p>
        </div>
        <div>
          <label className="text-xs font-sans font-medium text-muted-foreground mb-1.5 block">Management Fee (%)</label>
          <Input
            type="number"
            step="0.01"
            min="0"
            max="100"
            placeholder="e.g. 15"
            value={mgmtRate}
            onChange={(e) => setMgmtRate(e.target.value)}
          />
          <p className="text-[10px] text-muted-foreground mt-1">Your fee calculated on total vendor costs</p>
        </div>
      </div>

      <Button onClick={save} disabled={saving} className="gap-2">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        Save Fee Settings
      </Button>
    </div>
  );
};

export default FeeSettings;
