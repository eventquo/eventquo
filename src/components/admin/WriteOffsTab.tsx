import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Loader2, Home, Car, Plus, Trash2, TrendingDown, Save, Calculator } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface OtherItem {
  label: string;
  monthly_cost: number;
  business_pct: number;
}

interface WriteoffSettings {
  id?: string;
  org_id?: string;
  home_enabled: boolean;
  home_office_sqft: number | null;
  home_total_sqft: number | null;
  home_rent_monthly: number;
  home_utilities_monthly: number;
  home_insurance_monthly: number;
  home_other_monthly: number;
  vehicle_enabled: boolean;
  vehicle_business_miles: number | null;
  vehicle_total_miles: number | null;
  vehicle_gas_monthly: number;
  vehicle_insurance_monthly: number;
  vehicle_maintenance_monthly: number;
  vehicle_payment_monthly: number;
  other_items: OtherItem[];
}

const empty: WriteoffSettings = {
  home_enabled: false,
  home_office_sqft: null,
  home_total_sqft: null,
  home_rent_monthly: 0,
  home_utilities_monthly: 0,
  home_insurance_monthly: 0,
  home_other_monthly: 0,
  vehicle_enabled: false,
  vehicle_business_miles: null,
  vehicle_total_miles: null,
  vehicle_gas_monthly: 0,
  vehicle_insurance_monthly: 0,
  vehicle_maintenance_monthly: 0,
  vehicle_payment_monthly: 0,
  other_items: [],
};

const fmt = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const num = (v: any) => (v === "" || v == null || isNaN(parseFloat(v)) ? 0 : parseFloat(v));

const WriteOffsTab = () => {
  const { orgId } = useOrgId();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<WriteoffSettings>(empty);

  useEffect(() => {
    if (!orgId) return;
    setLoading(true);
    supabase
      .from("writeoff_settings" as any)
      .select("*")
      .eq("org_id", orgId)
      .maybeSingle()
      .then(({ data: row }: any) => {
        if (row) {
          setData({
            ...empty,
            ...row,
            other_items: Array.isArray(row.other_items) ? row.other_items : [],
          });
        }
        setLoading(false);
      });
  }, [orgId]);

  /* ---------- Calculations ---------- */
  const homePct = useMemo(() => {
    const o = num(data.home_office_sqft);
    const t = num(data.home_total_sqft);
    if (!o || !t) return 0;
    return Math.min(o / t, 1);
  }, [data.home_office_sqft, data.home_total_sqft]);

  const homeMonthlyTotal = useMemo(
    () =>
      num(data.home_rent_monthly) +
      num(data.home_utilities_monthly) +
      num(data.home_insurance_monthly) +
      num(data.home_other_monthly),
    [data]
  );
  const homeWriteoffMonthly = data.home_enabled ? homeMonthlyTotal * homePct : 0;

  const vehiclePct = useMemo(() => {
    const b = num(data.vehicle_business_miles);
    const t = num(data.vehicle_total_miles);
    if (!b || !t) return 0;
    return Math.min(b / t, 1);
  }, [data.vehicle_business_miles, data.vehicle_total_miles]);

  const vehicleMonthlyTotal = useMemo(
    () =>
      num(data.vehicle_gas_monthly) +
      num(data.vehicle_insurance_monthly) +
      num(data.vehicle_maintenance_monthly) +
      num(data.vehicle_payment_monthly),
    [data]
  );
  const vehicleWriteoffMonthly = data.vehicle_enabled ? vehicleMonthlyTotal * vehiclePct : 0;

  const otherWriteoffMonthly = useMemo(
    () =>
      data.other_items.reduce(
        (acc, it) => acc + (num(it.monthly_cost) * num(it.business_pct)) / 100,
        0
      ),
    [data.other_items]
  );

  const monthlyTotal = homeWriteoffMonthly + vehicleWriteoffMonthly + otherWriteoffMonthly;
  const annualTotal = monthlyTotal * 12;

  /* ---------- Save ---------- */
  const handleSave = async () => {
    if (!orgId) return;
    setSaving(true);
    const payload = {
      org_id: orgId,
      ...data,
      home_office_sqft: data.home_office_sqft ?? null,
      home_total_sqft: data.home_total_sqft ?? null,
      vehicle_business_miles: data.vehicle_business_miles ?? null,
      vehicle_total_miles: data.vehicle_total_miles ?? null,
      other_items: data.other_items as any,
    };
    const { error } = await (supabase.from("writeoff_settings" as any) as any).upsert(payload, {
      onConflict: "org_id",
    });
    setSaving(false);
    if (error) {
      console.error(error);
      toast.error("Failed to save write-offs");
    } else {
      toast.success("Write-offs saved");
    }
  };

  /* ---------- Other items helpers ---------- */
  const addOther = () =>
    setData((d) => ({
      ...d,
      other_items: [...d.other_items, { label: "", monthly_cost: 0, business_pct: 100 }],
    }));
  const updateOther = (i: number, patch: Partial<OtherItem>) =>
    setData((d) => ({
      ...d,
      other_items: d.other_items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)),
    }));
  const removeOther = (i: number) =>
    setData((d) => ({ ...d, other_items: d.other_items.filter((_, idx) => idx !== i) }));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard
          label="Monthly Write-Off"
          value={fmt(monthlyTotal)}
          subtitle="Estimated deduction per month"
          icon={TrendingDown}
        />
        <SummaryCard
          label="Annual Write-Off"
          value={fmt(annualTotal)}
          subtitle="Projected yearly deduction"
          icon={Calculator}
          highlight
        />
        <SummaryCard
          label="Categories Active"
          value={`${[data.home_enabled, data.vehicle_enabled, data.other_items.length > 0].filter(Boolean).length} / 3`}
          subtitle="Home · Vehicle · Other"
          icon={TrendingDown}
        />
      </div>

      <Card className="border-dashed bg-muted/30">
        <CardContent className="p-4 text-xs text-muted-foreground">
          <strong className="text-foreground">Note:</strong> This calculator is a planning tool.
          Numbers shown here are not added to your monthly Expenses ledger automatically — review
          the totals here when preparing tax documents and confirm with your accountant.
        </CardContent>
      </Card>

      {/* Home Office */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Home className="w-4 h-4 text-primary" /> Home Office
            </CardTitle>
            <CardDescription className="mt-1">
              Allocate a % of home expenses based on office sqft vs. total home sqft.
            </CardDescription>
          </div>
          <Switch
            checked={data.home_enabled}
            onCheckedChange={(v) => setData((d) => ({ ...d, home_enabled: v }))}
          />
        </CardHeader>
        {data.home_enabled && (
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field
                label="Office sqft"
                value={data.home_office_sqft}
                onChange={(v) => setData((d) => ({ ...d, home_office_sqft: v }))}
              />
              <Field
                label="Total home sqft"
                value={data.home_total_sqft}
                onChange={(v) => setData((d) => ({ ...d, home_total_sqft: v }))}
              />
              <PctReadout label="Business use %" pct={homePct} />
            </div>
            <Separator />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="Rent / Mortgage (monthly)"
                value={data.home_rent_monthly}
                onChange={(v) => setData((d) => ({ ...d, home_rent_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Utilities (monthly)"
                value={data.home_utilities_monthly}
                onChange={(v) => setData((d) => ({ ...d, home_utilities_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Insurance (monthly)"
                value={data.home_insurance_monthly}
                onChange={(v) => setData((d) => ({ ...d, home_insurance_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Other home (monthly)"
                value={data.home_other_monthly}
                onChange={(v) => setData((d) => ({ ...d, home_other_monthly: v ?? 0 }))}
                prefix="$"
              />
            </div>
            <SubTotal monthly={homeWriteoffMonthly} label="Home office write-off" />
          </CardContent>
        )}
      </Card>

      {/* Vehicle */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Car className="w-4 h-4 text-primary" /> Vehicle
            </CardTitle>
            <CardDescription className="mt-1">
              Allocate a % of vehicle expenses based on business miles vs. total miles.
            </CardDescription>
          </div>
          <Switch
            checked={data.vehicle_enabled}
            onCheckedChange={(v) => setData((d) => ({ ...d, vehicle_enabled: v }))}
          />
        </CardHeader>
        {data.vehicle_enabled && (
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field
                label="Business miles"
                value={data.vehicle_business_miles}
                onChange={(v) => setData((d) => ({ ...d, vehicle_business_miles: v }))}
              />
              <Field
                label="Total miles"
                value={data.vehicle_total_miles}
                onChange={(v) => setData((d) => ({ ...d, vehicle_total_miles: v }))}
              />
              <PctReadout label="Business use %" pct={vehiclePct} />
            </div>
            <Separator />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="Gas / Fuel (monthly)"
                value={data.vehicle_gas_monthly}
                onChange={(v) => setData((d) => ({ ...d, vehicle_gas_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Insurance (monthly)"
                value={data.vehicle_insurance_monthly}
                onChange={(v) => setData((d) => ({ ...d, vehicle_insurance_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Maintenance (monthly)"
                value={data.vehicle_maintenance_monthly}
                onChange={(v) => setData((d) => ({ ...d, vehicle_maintenance_monthly: v ?? 0 }))}
                prefix="$"
              />
              <Field
                label="Loan / Lease (monthly)"
                value={data.vehicle_payment_monthly}
                onChange={(v) => setData((d) => ({ ...d, vehicle_payment_monthly: v ?? 0 }))}
                prefix="$"
              />
            </div>
            <SubTotal monthly={vehicleWriteoffMonthly} label="Vehicle write-off" />
          </CardContent>
        )}
      </Card>

      {/* Other */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingDown className="w-4 h-4 text-primary" /> Other Allocations
            </CardTitle>
            <CardDescription className="mt-1">
              Internet, cell phone, software — anything used partially for business.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={addOther} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.other_items.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No allocations yet. Add internet, cell phone, or any other expense used partially for
              business.
            </p>
          )}
          {data.other_items.map((it, i) => {
            const monthly = (num(it.monthly_cost) * num(it.business_pct)) / 100;
            return (
              <div
                key={i}
                className="grid grid-cols-12 gap-2 items-end bg-muted/30 rounded-md p-3"
              >
                <div className="col-span-12 sm:col-span-4">
                  <Label className="text-xs text-muted-foreground">Label</Label>
                  <Input
                    value={it.label}
                    onChange={(e) => updateOther(i, { label: e.target.value })}
                    placeholder="Internet, Cell Phone..."
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <Label className="text-xs text-muted-foreground">Monthly cost</Label>
                  <Input
                    type="number"
                    value={it.monthly_cost}
                    onChange={(e) => updateOther(i, { monthly_cost: num(e.target.value) })}
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Business %</Label>
                  <Input
                    type="number"
                    value={it.business_pct}
                    onChange={(e) => updateOther(i, { business_pct: num(e.target.value) })}
                  />
                </div>
                <div className="col-span-2 sm:col-span-2 text-right">
                  <Label className="text-xs text-muted-foreground">Monthly</Label>
                  <div className="text-sm font-semibold tabular-nums">{fmt(monthly)}</div>
                </div>
                <div className="col-span-12 sm:col-span-1 flex justify-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeOther(i)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            );
          })}
          {data.other_items.length > 0 && (
            <SubTotal monthly={otherWriteoffMonthly} label="Other write-offs" />
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end sticky bottom-4 z-10">
        <Button onClick={handleSave} disabled={saving} className="gap-2 shadow-lg">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Write-Offs
        </Button>
      </div>
    </div>
  );
};

/* ---------- Sub-components ---------- */
const SummaryCard = ({
  label,
  value,
  subtitle,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: string;
  subtitle: string;
  icon: any;
  highlight?: boolean;
}) => (
  <Card className={cn(highlight && "border-primary/40 bg-primary/5")}>
    <CardContent className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wide mb-2">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <div className={cn("text-2xl font-semibold tabular-nums", highlight && "text-primary")}>
        {value}
      </div>
      <div className="text-xs text-muted-foreground mt-1">{subtitle}</div>
    </CardContent>
  </Card>
);

const Field = ({
  label,
  value,
  onChange,
  prefix,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  prefix?: string;
}) => (
  <div>
    <Label className="text-xs text-muted-foreground">{label}</Label>
    <div className="relative">
      {prefix && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
          {prefix}
        </span>
      )}
      <Input
        type="number"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : num(e.target.value))}
        className={prefix ? "pl-7" : ""}
        placeholder="0"
      />
    </div>
  </div>
);

const PctReadout = ({ label, pct }: { label: string; pct: number }) => (
  <div>
    <Label className="text-xs text-muted-foreground">{label}</Label>
    <div className="h-10 flex items-center px-3 rounded-md border border-input bg-muted/40 text-sm font-semibold tabular-nums">
      {(pct * 100).toFixed(1)}%
    </div>
  </div>
);

const SubTotal = ({ monthly, label }: { monthly: number; label: string }) => (
  <div className="flex items-center justify-between bg-primary/5 border border-primary/20 rounded-md px-4 py-3">
    <span className="text-sm font-medium">{label}</span>
    <div className="text-right">
      <div className="text-base font-semibold tabular-nums text-primary">{fmt(monthly)}/mo</div>
      <div className="text-xs text-muted-foreground tabular-nums">
        {fmt(monthly * 12)} per year
      </div>
    </div>
  </div>
);

export default WriteOffsTab;
