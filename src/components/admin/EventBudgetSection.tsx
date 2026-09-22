import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Plus, Trash2, Pencil, Wallet, Tag, ChevronDown, ChevronRight, Link2, Unlink, Settings2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useOrgId } from "@/hooks/useOrgId";
import VendorPaymentsManager from "./VendorPaymentsManager";
import BudgetCsvImportDialog from "./BudgetCsvImportDialog";

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  vendor_type: string;
}

interface BudgetItem {
  id: string;
  trip_id: string;
  vendor_id: string | null;
  item_name: string | null;
  category: string | null;
  estimated_budget: number | null;
  cost: number | null;
  extras: number | null;
  confirmation_number: string | null;
  notes: string | null;
  charge_mgmt_fee: boolean;
  deposit_amount: number | null;
  balance_due_date: string | null;
}

interface CategoryRow {
  id: string;
  name: string;
  sort_order: number;
}

interface CategoryTarget {
  id?: string;
  category: string;
  target_amount: number;
}

interface PaymentSummary {
  trip_vendor_id: string;
  total_paid: number;
}

interface Props {
  tripId: string;
  onVendorsChange?: () => void;
  onTotalsChange?: (total: number, count: number, paid: number, estimated: number) => void;
}

const UNCATEGORIZED = "Uncategorized";

const fmt = (n: number) => `$${(n || 0).toFixed(2)}`;

const EventBudgetSection = ({ tripId, onVendorsChange, onTotalsChange }: Props) => {
  const { orgId } = useOrgId();
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [targets, setTargets] = useState<CategoryTarget[]>([]);
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingTargetFor, setEditingTargetFor] = useState<string | null>(null);
  const [targetDraft, setTargetDraft] = useState("");
  const [showCatManager, setShowCatManager] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showQuickVendor, setShowQuickVendor] = useState(false);
  const [quickVendor, setQuickVendor] = useState({ name: "", category: "", vendor_type: "service" });
  const [savingVendor, setSavingVendor] = useState(false);

  const createQuickVendor = async () => {
    if (!quickVendor.name.trim()) { toast.error("Company name is required"); return; }
    setSavingVendor(true);
    const { data, error } = await (supabase.from("vendors") as any).insert({
      name: quickVendor.name.trim(),
      category: quickVendor.category.trim() || null,
      vendor_type: quickVendor.vendor_type,
      org_id: orgId,
    }).select("id, name, category, vendor_type").single();
    setSavingVendor(false);
    if (error || !data) { toast.error(`Failed: ${error?.message || "Unknown"}`); return; }
    setVendors(prev => [...prev, data as Vendor].sort((a, b) => a.name.localeCompare(b.name)));
    setForm(f => ({ ...f, vendor_id: data.id }));
    setQuickVendor({ name: "", category: "", vendor_type: "service" });
    setShowQuickVendor(false);
    toast.success("Company added");
  };

  const blank = {
    item_name: "",
    category: "",
    estimated_budget: "",
    cost: "",
    extras: "",
    deposit_amount: "",
    balance_due_date: "",
    vendor_id: "",
    confirmation_number: "",
    notes: "",
    charge_mgmt_fee: true,
  };
  const [form, setForm] = useState(blank);

  const fetchAll = async () => {
    if (!orgId) return;
    setLoading(true);

    const [itemsRes, vendorsRes, catsRes, targetsRes] = await Promise.all([
      supabase.from("trip_vendors" as any).select("*").eq("trip_id", tripId).order("created_at"),
      supabase.from("vendors").select("id, name, category, vendor_type").eq("org_id", orgId).order("name"),
      (supabase.from("event_budget_categories" as any) as any).select("id, name, sort_order").eq("org_id", orgId).order("sort_order"),
      (supabase.from("trip_category_targets" as any) as any).select("id, category, target_amount").eq("trip_id", tripId),
    ]);

    let cats = (catsRes.data as any[]) || [];
    if (cats.length === 0) {
      // Seed defaults for this org
      await (supabase.rpc as any)("seed_default_budget_categories", { _org_id: orgId });
      const reread = await (supabase.from("event_budget_categories" as any) as any)
        .select("id, name, sort_order").eq("org_id", orgId).order("sort_order");
      cats = (reread.data as any[]) || [];
    }
    setCategories(cats as CategoryRow[]);

    const its = ((itemsRes.data as any[]) || []) as BudgetItem[];
    setItems(its);
    setVendors(((vendorsRes.data as any[]) || []) as Vendor[]);
    setTargets(((targetsRes.data as any[]) || []) as CategoryTarget[]);

    let paidTotal = 0;
    if (its.length > 0) {
      const ids = its.map(i => i.id);
      const { data: pays } = await (supabase.from("trip_vendor_payments" as any) as any)
        .select("trip_vendor_id, amount").in("trip_vendor_id", ids);
      const map = new Map<string, number>();
      ((pays as any[]) || []).forEach(p => {
        const amt = p.amount || 0;
        map.set(p.trip_vendor_id, (map.get(p.trip_vendor_id) || 0) + amt);
        paidTotal += amt;
      });
      setPayments(Array.from(map.entries()).map(([trip_vendor_id, total_paid]) => ({ trip_vendor_id, total_paid })));
    } else {
      setPayments([]);
    }

    const total = its.reduce((s, t) => s + (t.cost || 0) + (t.extras || 0), 0);
    const estimatedTotal = its.reduce((s, t) => s + (t.estimated_budget || 0), 0);
    const count = its.filter(t => (t.cost && t.cost > 0) || (t.extras && t.extras > 0)).length;
    onTotalsChange?.(total, count, paidTotal, estimatedTotal);

    setLoading(false);
  };

  useEffect(() => { fetchAll(); /* eslint-disable-next-line */ }, [tripId, orgId]);

  const getPaid = (id: string) => payments.find(p => p.trip_vendor_id === id)?.total_paid || 0;
  const getVendor = (vid: string | null) => (vid ? vendors.find(v => v.id === vid) : null);

  // Group by category
  const grouped = useMemo(() => {
    const map = new Map<string, BudgetItem[]>();
    items.forEach(it => {
      const c = (it.category || "").trim() || UNCATEGORIZED;
      if (!map.has(c)) map.set(c, []);
      map.get(c)!.push(it);
    });
    // Order: known categories first by sort_order, then unknown alpha, then Uncategorized last
    const knownNames = categories.map(c => c.name);
    const knownEntries: [string, BudgetItem[]][] = [];
    knownNames.forEach(n => {
      if (map.has(n)) knownEntries.push([n, map.get(n)!]);
    });
    const extras = Array.from(map.entries())
      .filter(([n]) => !knownNames.includes(n) && n !== UNCATEGORIZED)
      .sort(([a], [b]) => a.localeCompare(b));
    const uncat = map.has(UNCATEGORIZED) ? [[UNCATEGORIZED, map.get(UNCATEGORIZED)!] as [string, BudgetItem[]]] : [];
    return [...knownEntries, ...extras, ...uncat];
  }, [items, categories]);

  const targetFor = (cat: string) => targets.find(t => t.category === cat)?.target_amount || 0;

  const totals = useMemo(() => {
    let estimated = 0, actual = 0, paid = 0;
    items.forEach(i => {
      estimated += i.estimated_budget || 0;
      actual += (i.cost || 0) + (i.extras || 0);
      paid += getPaid(i.id);
    });
    return { estimated, actual, paid, balance: actual - paid };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, payments]);

  const openAdd = (presetCategory?: string) => {
    setEditing(null);
    setForm({ ...blank, category: presetCategory || "" });
    setShowForm(true);
  };

  const openEdit = (it: BudgetItem) => {
    setEditing(it);
    setForm({
      item_name: it.item_name || "",
      category: it.category || "",
      estimated_budget: it.estimated_budget?.toString() || "",
      cost: it.cost?.toString() || "",
      extras: it.extras?.toString() || "",
      deposit_amount: it.deposit_amount?.toString() || "",
      balance_due_date: it.balance_due_date || "",
      vendor_id: it.vendor_id || "",
      confirmation_number: it.confirmation_number || "",
      notes: it.notes || "",
      charge_mgmt_fee: it.charge_mgmt_fee ?? true,
    });
    setShowForm(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.item_name.trim()) { toast.error("Item name is required"); return; }
    setSaving(true);
    const payload = {
      item_name: form.item_name.trim(),
      category: form.category.trim() || null,
      estimated_budget: form.estimated_budget ? parseFloat(form.estimated_budget) : 0,
      cost: form.cost ? parseFloat(form.cost) : null,
      extras: form.extras ? parseFloat(form.extras) : 0,
      deposit_amount: form.deposit_amount ? parseFloat(form.deposit_amount) : 0,
      balance_due_date: form.balance_due_date || null,
      vendor_id: form.vendor_id || null,
      confirmation_number: form.confirmation_number.trim() || null,
      notes: form.notes.trim() || null,
      charge_mgmt_fee: form.charge_mgmt_fee,
    };
    if (editing) {
      const { error } = await (supabase.from("trip_vendors" as any) as any).update(payload).eq("id", editing.id);
      if (error) { toast.error("Failed to save"); setSaving(false); return; }
      toast.success("Item updated");
    } else {
      const { error } = await (supabase.from("trip_vendors" as any) as any).insert({ ...payload, trip_id: tripId });
      if (error) { toast.error("Failed to add item"); setSaving(false); return; }
      toast.success("Item added");
    }
    setSaving(false);
    setShowForm(false);
    setEditing(null);
    setForm(blank);
    fetchAll();
    onVendorsChange?.();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this budget item? Linked payments will also be removed.")) return;
    await (supabase.from("trip_vendors" as any) as any).delete().eq("id", id);
    toast.success("Item deleted");
    fetchAll();
    onVendorsChange?.();
  };

  const saveTarget = async (category: string) => {
    const amt = parseFloat(targetDraft || "0") || 0;
    const existing = targets.find(t => t.category === category);
    if (existing?.id) {
      await (supabase.from("trip_category_targets" as any) as any)
        .update({ target_amount: amt }).eq("id", existing.id);
    } else if (amt > 0) {
      await (supabase.from("trip_category_targets" as any) as any)
        .insert({ trip_id: tripId, category, target_amount: amt });
    }
    setEditingTargetFor(null);
    setTargetDraft("");
    fetchAll();
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
            <Wallet className="w-4 h-4 text-primary" />
          </span>
          Event Budget
        </h2>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setShowCatManager(true)} className="gap-1.5 text-xs">
            <Settings2 className="w-3.5 h-3.5" /> Categories
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShowCsvImport(true)} className="gap-1.5 text-xs">
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </Button>
          <Button size="sm" variant="ghost" onClick={() => openAdd()} className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Item
          </Button>
        </div>
      </div>

      <BudgetCsvImportDialog
        open={showCsvImport}
        onOpenChange={setShowCsvImport}
        onImported={() => { fetchAll(); onVendorsChange?.(); }}
        tripId={tripId}
        categories={categories}
        vendors={vendors}
      />

      {items.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-10 text-center">
          <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-3">
            <Wallet className="w-5 h-5 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">No budget items yet.</p>
          <p className="text-muted-foreground text-xs mb-4">Add line items for venues, attire, companies, and more.</p>
          <Button size="sm" variant="outline" className="gap-2" onClick={() => openAdd()}>
            <Plus className="w-4 h-4" /> Add First Item
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([cat, list]) => {
            const subEst = list.reduce((s, i) => s + (i.estimated_budget || 0), 0);
            const subAct = list.reduce((s, i) => s + (i.cost || 0) + (i.extras || 0), 0);
            const subPaid = list.reduce((s, i) => s + getPaid(i.id), 0);
            const target = targetFor(cat);
            const isCollapsed = collapsed[cat];

            return (
              <div key={cat} className="bg-card border border-border rounded-xl overflow-hidden">
                {/* Category header */}
                <div className="flex items-center justify-between gap-2 px-4 py-3 bg-muted/30 border-b border-border">
                  <button
                    onClick={() => setCollapsed(prev => ({ ...prev, [cat]: !prev[cat] }))}
                    className="flex items-center gap-2 min-w-0 hover:opacity-80"
                  >
                    {isCollapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-sm font-semibold text-foreground truncate">{cat}</span>
                    <span className="text-[10px] text-muted-foreground">({list.length})</span>
                  </button>
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    {editingTargetFor === cat ? (
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">Target $</span>
                        <Input
                          type="number"
                          step="0.01"
                          autoFocus
                          value={targetDraft}
                          onChange={(e) => setTargetDraft(e.target.value)}
                          onBlur={() => saveTarget(cat)}
                          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                          className="h-7 w-24 text-xs"
                        />
                      </div>
                    ) : (
                      <button
                        onClick={() => { setEditingTargetFor(cat); setTargetDraft(target.toString()); }}
                        className={`px-2 py-1 rounded-md font-mono ${target > 0 ? (subAct > target ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary') : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}
                        title="Click to set target"
                      >
                        Target: {target > 0 ? fmt(target) : "—"}
                      </button>
                    )}
                    <span className="px-2 py-1 rounded-md bg-muted/50 text-muted-foreground font-mono">Est {fmt(subEst)}</span>
                    <span className="px-2 py-1 rounded-md bg-foreground/5 text-foreground font-mono">Actual {fmt(subAct)}</span>
                    <span className="px-2 py-1 rounded-md bg-action/10 text-action font-mono font-semibold">Paid {fmt(subPaid)}</span>
                    <Button size="sm" variant="ghost" onClick={() => openAdd(cat === UNCATEGORIZED ? "" : cat)} className="h-7 px-2 text-xs">
                      <Plus className="w-3 h-3" />
                    </Button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-border">
                    {list.map(it => {
                      const v = getVendor(it.vendor_id);
                      const paid = getPaid(it.id);
                      const actual = (it.cost || 0) + (it.extras || 0);
                      const balance = actual - paid;
                      const today = new Date().toISOString().slice(0, 10);
                      const isOverdue = it.balance_due_date && it.balance_due_date < today && balance > 0;

                      return (
                        <div key={it.id} className="group p-3 hover:bg-muted/20 transition-colors">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-medium text-foreground truncate">{it.item_name || "Untitled item"}</p>
                                {v && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">
                                    <Link2 className="w-2.5 h-2.5" /> {v.name}
                                  </span>
                                )}
                                {isOverdue && (
                                  <span className="text-[10px] font-semibold text-destructive bg-destructive/10 px-1.5 py-0.5 rounded-md">Overdue</span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 mt-1.5 text-[11px] font-mono">
                                <div className="flex justify-between sm:block">
                                  <span className="text-muted-foreground">Est</span>
                                  <span className="sm:ml-1 text-foreground">{fmt(it.estimated_budget || 0)}</span>
                                </div>
                                <div className="flex justify-between sm:block">
                                  <span className="text-muted-foreground">Actual</span>
                                  <span className="sm:ml-1 text-foreground font-semibold">{fmt(actual)}</span>
                                </div>
                                <div className="flex justify-between sm:block">
                                  <span className="text-muted-foreground">Paid</span>
                                  <span className="sm:ml-1 text-action font-semibold">{fmt(paid)}</span>
                                </div>
                                <div className="flex justify-between sm:block">
                                  <span className="text-muted-foreground">Balance</span>
                                  <span className={`sm:ml-1 font-semibold ${balance <= 0 ? 'text-action' : isOverdue ? 'text-destructive' : 'text-foreground'}`}>{fmt(balance)}</span>
                                </div>
                              </div>
                              {it.balance_due_date && (
                                <p className="text-[10px] text-muted-foreground mt-1">
                                  Due {new Date(it.balance_due_date + 'T00:00:00').toLocaleDateString()}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => openEdit(it)} className="text-muted-foreground hover:text-accent transition-colors p-1.5 rounded-lg hover:bg-accent/10">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => remove(it.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Grand total */}
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2">Event Totals</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div>
                <p className="text-muted-foreground">Estimated</p>
                <p className="text-base font-semibold text-foreground">{fmt(totals.estimated)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Actual</p>
                <p className="text-base font-semibold text-foreground">{fmt(totals.actual)}</p>
                {totals.estimated > 0 && (
                  <p className={`text-[10px] mt-0.5 ${totals.actual > totals.estimated ? 'text-destructive' : 'text-action'}`}>
                    {totals.actual > totals.estimated
                      ? `${fmt(totals.actual - totals.estimated)} over`
                      : `${fmt(totals.estimated - totals.actual)} under`}
                  </p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground">Paid</p>
                <p className="text-base font-semibold text-action">{fmt(totals.paid)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Balance</p>
                <p className={`text-base font-semibold ${totals.balance <= 0 ? 'text-action' : 'text-foreground'}`}>{fmt(totals.balance)}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Item Dialog */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) { setShowForm(false); setEditing(null); setForm(blank); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif">{editing ? "Edit Budget Item" : "Add Budget Item"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Item Name *</label>
              <Input
                placeholder="e.g. Wedding Dress, Photography Package"
                value={form.item_name}
                onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Category</label>
                <Select value={form.category || "__none__"} onValueChange={(v) => setForm({ ...form, category: v === "__none__" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Uncategorized —</SelectItem>
                    {categories.map(c => (
                      <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Link Company (optional)</label>
                <div className="flex gap-1">
                  <Select value={form.vendor_id || "__none__"} onValueChange={(v) => setForm({ ...form, vendor_id: v === "__none__" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— None —</SelectItem>
                      {vendors.map(v => (
                        <SelectItem key={v.id} value={v.id}>{v.name}{v.category ? ` (${v.category})` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => setShowQuickVendor(true)} title="Add new company">
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                  {form.vendor_id && (
                    <Button type="button" size="icon" variant="ghost" className="h-9 w-9 shrink-0" onClick={() => setForm({ ...form, vendor_id: "" })} title="Unlink">
                      <Unlink className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Estimated Budget</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.estimated_budget} onChange={(e) => setForm({ ...form, estimated_budget: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Contract / Actual Price</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Extras</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.extras} onChange={(e) => setForm({ ...form, extras: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Deposit Amount</label>
                <Input placeholder="0.00" type="number" step="0.01" value={form.deposit_amount} onChange={(e) => setForm({ ...form, deposit_amount: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Balance Due Date</label>
                <Input type="date" value={form.balance_due_date} onChange={(e) => setForm({ ...form, balance_due_date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Confirmation #</label>
                <Input placeholder="ABC123" value={form.confirmation_number} onChange={(e) => setForm({ ...form, confirmation_number: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Notes</label>
              <Input placeholder="Optional notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            {form.cost && parseFloat(form.cost) > 0 && (
              <div className="flex items-center justify-between py-1">
                <label className="text-xs text-muted-foreground">Charge management fee on this item</label>
                <Switch checked={form.charge_mgmt_fee} onCheckedChange={(v) => setForm({ ...form, charge_mgmt_fee: v })} />
              </div>
            )}
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editing ? "Save Changes" : "Add Item"}
            </Button>
          </form>

          {editing && (
            <div className="border-t border-border pt-4 mt-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-2">Payments</p>
              <VendorPaymentsManager tripVendorId={editing.id} onChange={fetchAll} />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Categories manager */}
      <CategoryManager
        open={showCatManager}
        onOpenChange={setShowCatManager}
        orgId={orgId || ""}
        categories={categories}
        onChange={fetchAll}
      />

      <Dialog open={showQuickVendor} onOpenChange={setShowQuickVendor}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Company</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Name *</label>
              <Input value={quickVendor.name} onChange={(e) => setQuickVendor({ ...quickVendor, name: e.target.value })} autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Category</label>
                <Input value={quickVendor.category} onChange={(e) => setQuickVendor({ ...quickVendor, category: e.target.value })} placeholder="e.g. Catering" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Type</label>
                <Select value={quickVendor.vendor_type} onValueChange={(v) => setQuickVendor({ ...quickVendor, vendor_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="service">Service</SelectItem>
                    <SelectItem value="location">Location</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowQuickVendor(false)} disabled={savingVendor}>Cancel</Button>
              <Button onClick={createQuickVendor} disabled={savingVendor || !quickVendor.name.trim()}>
                {savingVendor ? "Saving…" : "Add Company"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// --- Inline categories manager dialog ---
const CategoryManager = ({
  open, onOpenChange, orgId, categories, onChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orgId: string;
  categories: CategoryRow[];
  onChange: () => void;
}) => {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const name = newName.trim();
    if (!name || !orgId) return;
    setBusy(true);
    const nextSort = (categories[categories.length - 1]?.sort_order || 0) + 10;
    const { error } = await (supabase.from("event_budget_categories" as any) as any)
      .insert({ org_id: orgId, name, sort_order: nextSort });
    setBusy(false);
    if (error) { toast.error(error.message.includes("unique") ? "Category already exists" : "Failed to add"); return; }
    setNewName("");
    onChange();
  };

  const rename = async (id: string, currentName: string) => {
    const next = window.prompt("Rename category", currentName);
    if (!next || next.trim() === currentName) return;
    const { error } = await (supabase.from("event_budget_categories" as any) as any)
      .update({ name: next.trim() }).eq("id", id);
    if (error) { toast.error("Failed to rename"); return; }
    onChange();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this category? Existing items keep the name as text.")) return;
    await (supabase.from("event_budget_categories" as any) as any).delete().eq("id", id);
    onChange();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-serif">Budget Categories</DialogTitle></DialogHeader>
        <div className="space-y-2">
          {categories.map(c => (
            <div key={c.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-border">
              <span className="text-sm">{c.name}</span>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => rename(c.id, c.name)}>Rename</Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => remove(c.id)}>Delete</Button>
              </div>
            </div>
          ))}
          <div className="flex gap-2 pt-2">
            <Input placeholder="New category name" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
            <Button onClick={add} disabled={busy || !newName.trim()}>Add</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EventBudgetSection;
