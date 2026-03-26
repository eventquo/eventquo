import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, Trash2, Pencil, Users, MapPin, User, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useOrgId } from "@/hooks/useOrgId";
import VendorPaymentsManager from "./VendorPaymentsManager";

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  vendor_type: string;
  email: string | null;
  phone: string | null;
}

interface TripVendor {
  id: string;
  trip_id: string;
  vendor_id: string;
  cost: number | null;
  extras: number | null;
  confirmation_number: string | null;
  notes: string | null;
  charge_mgmt_fee: boolean;
  deposit_amount: number | null;
  balance_due_date: string | null;
}

interface TripVendorPaymentSummary {
  trip_vendor_id: string;
  total_paid: number;
}

interface Props {
  tripId: string;
  onVendorsChange?: () => void;
  onTotalsChange?: (total: number, count: number) => void;
}

const TripVendorsSection = ({ tripId, onVendorsChange, onTotalsChange }: Props) => {
  const { orgId } = useOrgId();
  const [tripVendors, setTripVendors] = useState<TripVendor[]>([]);
  const [allVendors, setAllVendors] = useState<Vendor[]>([]);
  const [paymentSummaries, setPaymentSummaries] = useState<TripVendorPaymentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTv, setEditingTv] = useState<TripVendor | null>(null);
  const [form, setForm] = useState({ vendor_id: "", cost: "", extras: "", confirmation_number: "", notes: "", charge_mgmt_fee: true, deposit_amount: "", balance_due_date: "" });
  const [saving, setSaving] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newVendor, setNewVendor] = useState({ name: "", category: "", vendor_type: "service" });
  const [savingNewVendor, setSavingNewVendor] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: tv }, { data: v }] = await Promise.all([
      supabase.from("trip_vendors" as any).select("*").eq("trip_id", tripId).order("created_at") as any,
      supabase.from("vendors").select("id, name, category, vendor_type").eq("org_id", orgId).order("name"),
    ]);
    const vendors = (tv as TripVendor[]) || [];
    setTripVendors(vendors);
    setAllVendors((v as Vendor[]) || []);
    setLoading(false);

    // Fetch payment summaries
    if (vendors.length > 0) {
      const ids = vendors.map(v => v.id);
      const { data: payments } = await (supabase.from("trip_vendor_payments" as any) as any)
        .select("trip_vendor_id, amount")
        .in("trip_vendor_id", ids);
      if (payments) {
        const map = new Map<string, number>();
        (payments as any[]).forEach(p => {
          map.set(p.trip_vendor_id, (map.get(p.trip_vendor_id) || 0) + (p.amount || 0));
        });
        setPaymentSummaries(Array.from(map.entries()).map(([trip_vendor_id, total_paid]) => ({ trip_vendor_id, total_paid })));
      }
    }

    const total = vendors.reduce((s, t) => s + (t.cost || 0) + (t.extras || 0), 0);
    const count = vendors.filter(t => (t.cost && t.cost > 0) || (t.extras && t.extras > 0)).length;
    onTotalsChange?.(total, count);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  const getPaidTotal = (tvId: string) => paymentSummaries.find(p => p.trip_vendor_id === tvId)?.total_paid || 0;

  const resetForm = () => {
    setForm({ vendor_id: "", cost: "", extras: "", confirmation_number: "", notes: "", charge_mgmt_fee: true, deposit_amount: "", balance_due_date: "" });
    setCreatingNew(false);
    setNewVendor({ name: "", category: "", vendor_type: "service" });
  };

  const openAdd = () => {
    resetForm();
    setEditingTv(null);
    setShowForm(true);
  };

  const createAndSelectVendor = async () => {
    if (!newVendor.name.trim()) { toast.error("Vendor name is required"); return; }
    setSavingNewVendor(true);
    const { data, error } = await supabase.from("vendors").insert({
      name: newVendor.name.trim(),
      category: newVendor.category.trim() || null,
      vendor_type: newVendor.vendor_type as any,
      org_id: orgId,
    } as any).select("id, name, category, vendor_type").single();
    setSavingNewVendor(false);
    if (error || !data) { toast.error("Failed to create vendor"); return; }
    const created = data as unknown as Vendor;
    setAllVendors(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setForm(prev => ({ ...prev, vendor_id: created.id }));
    setCreatingNew(false);
    setNewVendor({ name: "", category: "", vendor_type: "service" });
    toast.success(`"${created.name}" created`);
  };

  const openEdit = (tv: TripVendor) => {
    setEditingTv(tv);
    setForm({
      vendor_id: tv.vendor_id,
      cost: tv.cost?.toString() || "",
      extras: tv.extras?.toString() || "",
      confirmation_number: tv.confirmation_number || "",
      notes: tv.notes || "",
      charge_mgmt_fee: tv.charge_mgmt_fee ?? true,
      deposit_amount: tv.deposit_amount?.toString() || "",
      balance_due_date: tv.balance_due_date || "",
    });
    setShowForm(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vendor_id) { toast.error("Please select a vendor"); return; }
    setSaving(true);
    const payload = {
      vendor_id: form.vendor_id,
      cost: form.cost ? parseFloat(form.cost) : null,
      extras: form.extras ? parseFloat(form.extras) : 0,
      confirmation_number: form.confirmation_number.trim() || null,
      notes: form.notes.trim() || null,
      charge_mgmt_fee: form.charge_mgmt_fee,
      deposit_amount: form.deposit_amount ? parseFloat(form.deposit_amount) : 0,
      balance_due_date: form.balance_due_date || null,
    };

    if (editingTv) {
      await (supabase.from("trip_vendors" as any) as any).update(payload).eq("id", editingTv.id);
      toast.success("Vendor updated");
    } else {
      await (supabase.from("trip_vendors" as any) as any).insert({ ...payload, trip_id: tripId });
      toast.success("Vendor added to event");
    }
    setSaving(false);
    setShowForm(false);
    resetForm();
    setEditingTv(null);
    fetchAll();
    onVendorsChange?.();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Remove this vendor from the event?")) return;
    await (supabase.from("trip_vendors" as any) as any).delete().eq("id", id);
    toast.success("Vendor removed");
    fetchAll();
    onVendorsChange?.();
  };

  const getVendor = (vendorId: string) => allVendors.find(v => v.id === vendorId);

  const assignedVendorIds = new Set(tripVendors.map(tv => tv.vendor_id));
  const availableVendors = allVendors.filter(v =>
    !assignedVendorIds.has(v.id) || (editingTv && editingTv.vendor_id === v.id)
  );

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Users className="w-4 h-4 text-accent" />
          </span>
          Event Vendors
        </h2>
        <Button size="sm" variant="ghost" onClick={openAdd} className="gap-1.5 text-xs">
          <Plus className="w-3.5 h-3.5" /> Add Vendor
        </Button>
      </div>

      {tripVendors.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">No vendors assigned yet.</p>
          <p className="text-muted-foreground text-xs mb-4">Add vendors and their pricing before building the day plan.</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add First Vendor
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {tripVendors.map((tv) => {
            const vendor = getVendor(tv.vendor_id);
            if (!vendor) return null;
            const isLocation = vendor.vendor_type === "location";
            const contractPrice = tv.cost || 0;
            const extras = tv.extras || 0;
            const paid = getPaidTotal(tv.id);
            const balance = contractPrice + extras - paid;

            return (
              <div key={tv.id} className="group relative bg-card border border-border rounded-xl p-4 hover:border-accent/30 hover:shadow-md transition-all duration-300">
                {/* Top row: icon + name + actions */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${isLocation ? 'bg-primary/10' : 'bg-accent/10'}`}>
                      {isLocation ? <MapPin className="w-4 h-4 text-primary" /> : <User className="w-4 h-4 text-accent" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{vendor.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md ${isLocation ? 'bg-primary/10 text-primary' : 'bg-accent/10 text-accent'}`}>
                          {isLocation ? "Venue" : "Service"}
                        </span>
                        {vendor.category && (
                          <span className="text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded-md">{vendor.category}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => openEdit(tv)} className="text-muted-foreground hover:text-accent transition-colors p-1.5 rounded-lg hover:bg-accent/10">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => remove(tv.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Financial summary */}
                <div className="space-y-1 text-xs font-mono">
                  {contractPrice > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Contract Price</span>
                      <span className="text-foreground font-semibold">${contractPrice.toFixed(2)}</span>
                    </div>
                  )}
                  {extras > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">+ Extras</span>
                      <span className="text-foreground">${extras.toFixed(2)}</span>
                    </div>
                  )}
                  {paid > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">− Payments</span>
                      <span className="text-accent">${paid.toFixed(2)}</span>
                    </div>
                  )}
                  {(contractPrice > 0 || extras > 0) && (
                    <div className="flex justify-between pt-1 border-t border-border">
                      <span className="text-muted-foreground font-medium">Balance Owing</span>
                      <span className={`font-semibold ${balance <= 0 ? 'text-accent' : 'text-foreground'}`}>
                        ${balance.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Detail chips */}
                <div className="flex items-center gap-2 flex-wrap mt-2">
                  {tv.deposit_amount && tv.deposit_amount > 0 ? (
                    <span className="text-[10px] font-medium text-primary bg-primary/10 px-2 py-1 rounded-lg">Deposit: ${tv.deposit_amount.toFixed(2)}</span>
                  ) : null}
                  {tv.balance_due_date && (
                    <span className="text-[10px] font-medium text-foreground bg-muted/50 px-2 py-1 rounded-lg">Due: {new Date(tv.balance_due_date + 'T00:00:00').toLocaleDateString()}</span>
                  )}
                  {tv.charge_mgmt_fee && contractPrice > 0 && (
                    <span className="text-[10px] font-medium text-accent bg-accent/10 px-2 py-1 rounded-lg">Mgmt Fee</span>
                  )}
                  {tv.confirmation_number && (
                    <span className="text-[10px] text-muted-foreground bg-muted/30 px-2 py-1 rounded-lg">Conf: {tv.confirmation_number}</span>
                  )}
                </div>
                {tv.notes && (
                  <p className="text-[11px] text-muted-foreground italic mt-2 line-clamp-2">{tv.notes}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) { setShowForm(false); setEditingTv(null); resetForm(); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif">{editingTv ? "Edit Vendor" : "Add Vendor to Event"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Vendor *</label>
              {!creatingNew ? (
                <Select value={form.vendor_id} onValueChange={(v) => {
                  if (v === "__create_new__") {
                    setCreatingNew(true);
                  } else {
                    setForm({ ...form, vendor_id: v });
                  }
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__create_new__" className="text-accent font-medium">
                      <span className="flex items-center gap-1.5"><PlusCircle className="w-3.5 h-3.5" /> Create New Vendor</span>
                    </SelectItem>
                    {availableVendors.map(v => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name} {v.category ? `(${v.category})` : ""} — {v.vendor_type === "location" ? "Venue" : "Service"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="space-y-2 p-3 border border-accent/30 rounded-lg bg-accent/5">
                  <p className="text-xs font-medium text-accent flex items-center gap-1.5 mb-2">
                    <PlusCircle className="w-3.5 h-3.5" /> New Vendor
                  </p>
                  <Input placeholder="Vendor name *" value={newVendor.name} onChange={(e) => setNewVendor({ ...newVendor, name: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Category (optional)" value={newVendor.category} onChange={(e) => setNewVendor({ ...newVendor, category: e.target.value })} />
                    <Select value={newVendor.vendor_type} onValueChange={(v) => setNewVendor({ ...newVendor, vendor_type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="service">Service</SelectItem>
                        <SelectItem value="location">Venue</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={createAndSelectVendor} disabled={savingNewVendor} className="gap-1">
                      {savingNewVendor ? "Creating…" : "Create & Select"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setCreatingNew(false); setNewVendor({ name: "", category: "", vendor_type: "service" }); }}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Contract Price</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Extras</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.extras} onChange={(e) => setForm({ ...form, extras: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Confirmation #</label>
              <Input placeholder="ABC123" value={form.confirmation_number} onChange={(e) => setForm({ ...form, confirmation_number: e.target.value })} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Notes</label>
              <Input placeholder="Optional notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Deposit Amount</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.deposit_amount} onChange={(e) => setForm({ ...form, deposit_amount: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Balance Due Date</label>
                <Input type="date" value={form.balance_due_date} onChange={(e) => setForm({ ...form, balance_due_date: e.target.value })} />
              </div>
            </div>
            {form.cost && parseFloat(form.cost) > 0 && (
              <div className="flex items-center justify-between py-1">
                <label className="text-xs text-muted-foreground">Charge management fee on this vendor</label>
                <Switch checked={form.charge_mgmt_fee} onCheckedChange={(v) => setForm({ ...form, charge_mgmt_fee: v })} />
              </div>
            )}
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingTv ? "Save Changes" : "Add Vendor"}
            </Button>
          </form>

          {/* Payments section — only when editing */}
          {editingTv && (
            <div className="border-t border-border pt-4 mt-2">
              <VendorPaymentsManager tripVendorId={editingTv.id} onChange={fetchAll} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TripVendorsSection;
