import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, Loader2, DollarSign, CreditCard, Check, CheckCircle2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  package_type: string | null;
  stripe_session_id: string | null;
  created_at: string;
  trip_id: string | null;
  trips: { name: string } | null;
}

interface TripOption {
  id: string;
  name: string;
}

interface InvoiceLineItem {
  id: string;
  label: string;
  item_type: string;
  price: number;
  has_quantity: boolean;
  unit_label: string;
  is_active: boolean;
}

const ClientPayments = ({ clientId }: { clientId: string }) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [chargingCardFor, setChargingCardFor] = useState<string | null>(null);

  // Line items from DB
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);

  // Invoice dialog
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [trips, setTrips] = useState<TripOption[]>([]);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [invoicePackage, setInvoicePackage] = useState("");
  const [invoiceAddons, setInvoiceAddons] = useState<Record<string, number>>({});
  const [customLines, setCustomLines] = useState<{ desc: string; amount: string; saveToDb: boolean }[]>([{ desc: "", amount: "", saveToDb: false }]);
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<"etransfer" | "credit_card">("etransfer");
  const [creating, setCreating] = useState(false);

  // Card info
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const packages = lineItems.filter(i => i.item_type === "package" && i.is_active);
  const addons = lineItems.filter(i => i.item_type === "addon" && i.is_active);

  const fetchPayments = async () => {
    setLoading(true);
    // Direct payments
    const { data: directPayments } = await supabase
      .from("payments")
      .select("id, amount, currency, status, package_type, stripe_session_id, created_at, trip_id, trips(name)")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });

    // Payments for trips this client is linked to via trip_clients
    const { data: linkedRows } = await supabase
      .from("trip_clients")
      .select("trip_id")
      .eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map(r => r.trip_id);

    let linkedPayments: any[] = [];
    if (linkedTripIds.length > 0) {
      const { data } = await supabase
        .from("payments")
        .select("id, amount, currency, status, package_type, stripe_session_id, created_at, trip_id, trips(name)")
        .in("trip_id", linkedTripIds)
        .neq("client_id", clientId)
        .order("created_at", { ascending: false });
      linkedPayments = (data as any[]) || [];
    }

    // Combine and deduplicate
    const all = [...(directPayments || []), ...linkedPayments];
    const seen = new Set<string>();
    const unique = all.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true; });
    setPayments(unique);
    setLoading(false);
  };

  const fetchTrips = async () => {
    // Primary trips
    const { data: primaryTrips } = await supabase.from("trips").select("id, name").eq("client_id", clientId).order("start_date", { ascending: false });
    // Secondary trips via trip_clients
    const { data: linkedRows } = await supabase.from("trip_clients").select("trip_id").eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map(r => r.trip_id);
    const primaryIds = new Set((primaryTrips || []).map(t => t.id));
    const secondaryIds = linkedTripIds.filter(id => !primaryIds.has(id));
    let secondaryTrips: TripOption[] = [];
    if (secondaryIds.length > 0) {
      const { data } = await supabase.from("trips").select("id, name").in("id", secondaryIds);
      secondaryTrips = (data as TripOption[]) || [];
    }
    setTrips([...(primaryTrips as TripOption[] || []), ...secondaryTrips]);
  };

  const fetchCardInfo = async () => {
    setLoadingCard(true);
    try {
      const { data: keyData } = await supabase.from("org_stripe_keys").select("id").limit(1);
      if (!keyData || keyData.length === 0) { setLoadingCard(false); return; }
      const { data, error } = await supabase.functions.invoke("get-card-info", { body: { client_id: clientId } });
      if (!error && data) setCardInfo(data);
    } catch (e) { console.error(e); }
    setLoadingCard(false);
  };

  useEffect(() => { fetchPayments(); fetchTrips(); fetchCardInfo(); fetchLineItems(); }, [clientId]);

  const fetchLineItems = async () => {
    const { data: orgData } = await supabase.rpc("get_user_org_id");
    const { data } = await supabase.from("invoice_line_items").select("*").eq("org_id", orgData).eq("is_active", true).order("sort_order");
    setLineItems((data as InvoiceLineItem[]) || []);
  };
  const resetForm = () => {
    setSelectedTripId("");
    setInvoicePackage("");
    setInvoiceAddons({});
    setCustomLines([{ desc: "", amount: "", saveToDb: false }]);
    setInvoiceDueDate("");
    setInvoicePaymentMethod("etransfer");
  };

  const invoiceTotal = (() => {
    let total = 0;
    const pkg = packages.find(p => p.id === invoicePackage);
    if (pkg) total += pkg.price;
    for (const addon of addons) {
      if (addon.id in invoiceAddons) total += addon.price * (invoiceAddons[addon.id] || 1);
    }
    for (const line of customLines) {
      if (line.amount) total += parseFloat(line.amount) || 0;
    }
    return total;
  })();

  const invoiceDescription = (() => {
    const parts: string[] = [];
    const pkg = packages.find(p => p.id === invoicePackage);
    if (pkg) parts.push(pkg.label);
    for (const addon of addons) {
      if (addon.id in invoiceAddons) {
        const qty = invoiceAddons[addon.id] || 1;
        parts.push(`${addon.label}${qty > 1 ? ` x${qty}` : ""}`);
      }
    }
    for (const line of customLines) {
      if (line.desc.trim()) parts.push(line.desc.trim());
    }
    return parts.join(" + ");
  })();

  const handleEdit = (p: Payment) => {
    resetForm();
    setEditingId(p.id);
    const desc = p.package_type || "";
    const parts = desc.split(" + ").map(s => s.trim());
    let matchedTotal = 0;

    for (const pkg of packages) {
      if (parts.some(pt => pt === pkg.label)) {
        setInvoicePackage(pkg.id);
        matchedTotal += pkg.price;
        break;
      }
    }
    const restoredAddons: Record<string, number> = {};
    for (const addon of addons) {
      const match = parts.find(pt => pt.startsWith(addon.label));
      if (match) {
        const qtyMatch = match.match(/x(\d+)$/);
        restoredAddons[addon.id] = qtyMatch ? parseInt(qtyMatch[1]) : 1;
        matchedTotal += addon.price * restoredAddons[addon.id];
      }
    }
    setInvoiceAddons(restoredAddons);
    const matchedLabels = [
      ...packages.filter(pkg => parts.some(pt => pt === pkg.label)).map(pkg => pkg.label),
      ...addons.filter(a => parts.some(pt => pt.startsWith(a.label))).map(a => a.label),
    ];
    const customParts = parts.filter(pt => !matchedLabels.some(ml => pt.startsWith(ml)));
    const remainder = (p.amount || 0) - matchedTotal;
    const perLineAmount = customParts.length > 0 ? remainder / customParts.length : 0;
    setCustomLines(customParts.length > 0
      ? customParts.map(cp => ({ desc: cp, amount: perLineAmount > 0 ? String(perLineAmount) : "", saveToDb: false }))
      : [{ desc: "", amount: "", saveToDb: false }]);
    setSelectedTripId(p.trip_id || "");
    setInvoicePaymentMethod("etransfer");
    setShowDialog(true);
  };

  const handleSubmit = async () => {
    setCreating(true);
    if (editingId) {
      const { error } = await supabase.from("payments").update({
        trip_id: selectedTripId || null,
        amount: invoiceTotal,
        package_type: invoiceDescription,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update"); setCreating(false); return; }
      toast.success("Invoice updated");
    } else {
      const { error } = await supabase.from("payments").insert({
        client_id: clientId,
        trip_id: selectedTripId || null,
        amount: invoiceTotal,
        currency: "cad",
        status: "pending" as any,
        package_type: invoiceDescription,
        due_date: invoiceDueDate || null,
      } as any);
      if (error) { toast.error("Failed to create"); setCreating(false); return; }
      // Send email notification
      supabase.functions.invoke("notify-invoice", {
        body: {
          client_id: clientId,
          amount: invoiceTotal,
          currency: "cad",
          package_type: invoiceDescription,
          due_date: invoiceDueDate || null,
          trip_id: selectedTripId || null,
        },
      }).catch((e) => console.error("Invoice notification failed:", e));
      toast.success("Invoice created & notification sent");
    }

    // Save checked custom lines to invoice_line_items
    const linesToSave = customLines.filter(l => l.saveToDb && l.desc.trim() && l.amount);
    if (linesToSave.length > 0) {
      const { data: orgData } = await supabase.rpc("get_user_org_id");
      if (orgData) {
        const maxSort = lineItems.length > 0 ? Math.max(...lineItems.map(i => (i as any).sort_order || 0)) : 0;
        await supabase.from("invoice_line_items").insert(
          linesToSave.map((l, i) => ({
            org_id: orgData,
            label: l.desc.trim(),
            price: parseFloat(l.amount) || 0,
            item_type: "addon",
            sort_order: maxSort + i + 1,
          }))
        );
        fetchLineItems();
        toast.success(`${linesToSave.length} item(s) saved to Settings`);
      }
    }

    setCreating(false);
    setShowDialog(false);
    setEditingId(null);
    fetchPayments();
  };

  const handleChargeCard = async (p: Payment) => {
    if (!window.confirm(`Charge $${Number(p.amount).toFixed(2)} CAD to card on file?`)) return;
    setChargingCardFor(p.id);
    try {
      const { data, error } = await supabase.functions.invoke("charge-addon", {
        body: {
          client_id: clientId,
          trip_id: p.trip_id || null,
          addons: [{ id: "__custom", quantity: 1, custom_amount: Math.round(p.amount * 100), custom_label: p.package_type || "Payment" }],
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      await supabase.from("payments").update({ status: "paid" as any, stripe_session_id: data?.payment_intent_id || "card_charge" }).eq("id", p.id);
      toast.success(`Charged $${Number(p.amount).toFixed(2)} CAD`);
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || "Failed to charge card");
    }
    setChargingCardFor(null);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><DollarSign className="w-4 h-4 text-accent" /></span> Payments
          {payments.length > 0 && (
            <span className="bg-muted text-muted-foreground text-xs font-semibold px-2 py-0.5 rounded-full">{payments.length}</span>
          )}
        </h2>
        <Button size="sm" onClick={() => { resetForm(); setEditingId(null); setShowDialog(true); }} className="gap-2">
          <Plus className="w-4 h-4" /> Create Invoice
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</p>
      ) : payments.length === 0 ? (
        <p className="text-muted-foreground text-sm">No payments recorded yet.</p>
      ) : (
        <div className="space-y-2">
          {payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between bg-muted rounded-sm px-4 py-3 group">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground">${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}</span>
                  <span className={`text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                    p.status === "paid" ? "bg-green-100 text-green-700" :
                    p.status === "pending" ? "bg-yellow-100 text-yellow-700" :
                    p.status === "refunded" ? "bg-blue-100 text-blue-700" :
                    "bg-muted text-muted-foreground"
                  }`}>
                    {p.status}
                  </span>
                  <span className="text-xs text-muted-foreground">{p.stripe_session_id ? "Credit Card" : "eTransfer"}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{p.package_type || "—"}</p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  {p.trips?.name && <span>{p.trips.name}</span>}
                  <span>{new Date(p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 ml-3">
                {p.status === "pending" && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(p)} className="gap-1 text-xs h-7 px-2">
                      <Pencil className="w-3 h-3" /> Edit
                    </Button>
                    <Button size="sm" variant="outline" disabled={markingPaid === p.id} onClick={async () => {
                      setMarkingPaid(p.id);
                      await supabase.from("payments").update({ status: "paid" as any }).eq("id", p.id);
                      setMarkingPaid(null);
                      toast.success("Marked as paid");
                      fetchPayments();
                    }} className="gap-1 text-xs h-7 px-2">
                      {markingPaid === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />} Paid
                    </Button>
                    {cardInfo?.has_card && (
                      <Button size="sm" variant="default" disabled={chargingCardFor === p.id} onClick={() => handleChargeCard(p)} className="gap-1 text-xs h-7 px-2 bg-accent text-accent-foreground hover:bg-accent/90">
                        {chargingCardFor === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />} Run Card
                      </Button>
                    )}
                  </>
                )}
                <button onClick={async () => {
                  if (!window.confirm("Delete this payment?")) return;
                  await supabase.from("payments").delete().eq("id", p.id);
                  toast.success("Payment deleted");
                  fetchPayments();
                }} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Invoice Dialog */}
      <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) setEditingId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingId ? "Edit Invoice" : "Create Invoice"}</DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-5 px-6 -mx-6">
            {/* Event Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Event</label>
              {trips.length > 0 ? (
                <Select value={selectedTripId} onValueChange={setSelectedTripId}>
                  <SelectTrigger><SelectValue placeholder="Select an event" /></SelectTrigger>
                  <SelectContent>
                    {trips.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">No events for this contact.</p>
              )}
            </div>

            {/* Package */}
            {packages.length > 0 && (
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Package (optional)</label>
              <div className="space-y-2">
                {packages.map((pkg) => {
                  const isSelected = invoicePackage === pkg.id;
                  return (
                    <button key={pkg.id} type="button" onClick={() => setInvoicePackage(isSelected ? "" : pkg.id)}
                      className={`w-full text-left p-4 rounded-sm border-2 transition-all ${isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-sans font-semibold text-foreground">{pkg.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-accent">${Number(pkg.price).toFixed(2)} CAD</span>
                          {isSelected && <Check className="w-4 h-4 text-accent" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* Addons */}
            {addons.length > 0 && (
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Add-ons (optional)</label>
              <div className="space-y-2">
                {addons.map((addon) => {
                  const isSelected = addon.id in invoiceAddons;
                  const qty = invoiceAddons[addon.id] || 1;
                  return (
                    <div key={addon.id}>
                      <button type="button" onClick={() => {
                        setInvoiceAddons((prev) => {
                          const copy = { ...prev };
                          if (addon.id in copy) delete copy[addon.id]; else copy[addon.id] = 1;
                          return copy;
                        });
                      }} className={`w-full text-left p-4 rounded-sm border-2 transition-all ${isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-sans font-semibold text-foreground">{addon.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-accent">${Number(addon.price).toFixed(2)} CAD{addon.has_quantity ? addon.unit_label : ""}</span>
                            {isSelected && <Check className="w-4 h-4 text-accent" />}
                          </div>
                        </div>
                      </button>
                      {isSelected && addon.has_quantity && (
                        <div className="flex items-center gap-3 mt-2 ml-4">
                          <label className="text-xs font-sans text-muted-foreground">Qty:</label>
                          <button type="button" onClick={() => setInvoiceAddons(p => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                          <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                          <button type="button" onClick={() => setInvoiceAddons(p => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                          <span className="text-xs text-muted-foreground ml-auto">${Number(addon.price) * qty} CAD</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}

            {/* Custom Line Items */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Custom Line Items (optional)</label>
              <div className="space-y-2">
                {customLines.map((line, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="grid grid-cols-[1fr_100px_auto] gap-2 items-center">
                      <Input placeholder="Description" value={line.desc} onChange={(e) => setCustomLines(prev => prev.map((l, i) => i === idx ? { ...l, desc: e.target.value } : l))} className="text-sm" />
                      <Input type="number" step="0.01" min="0" placeholder="$ Amount" value={line.amount} onChange={(e) => setCustomLines(prev => prev.map((l, i) => i === idx ? { ...l, amount: e.target.value } : l))} className="text-sm" />
                      {customLines.length > 1 && (
                        <button type="button" onClick={() => setCustomLines(prev => prev.filter((_, i) => i !== idx))} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {line.desc.trim() && line.amount && (
                      <label className="flex items-center gap-2 ml-1 cursor-pointer">
                        <input type="checkbox" checked={line.saveToDb} onChange={(e) => setCustomLines(prev => prev.map((l, i) => i === idx ? { ...l, saveToDb: e.target.checked } : l))} className="rounded border-border" />
                        <span className="text-xs text-muted-foreground">Save as reusable add-on in Settings</span>
                      </label>
                    )}
                  </div>
                ))}
                <Button type="button" size="sm" variant="ghost" onClick={() => setCustomLines(prev => [...prev, { desc: "", amount: "", saveToDb: false }])} className="gap-1.5 text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add Another Line
                </Button>
              </div>
            </div>

            {/* Due Date */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Due Date (optional)</label>
              <Input type="date" value={invoiceDueDate} onChange={(e) => setInvoiceDueDate(e.target.value)} className="text-sm" />
            </div>


          </div>

          {/* Sticky footer */}
          <div className="border-t border-border pt-4 -mx-6 px-6">
            {invoiceTotal > 0 && (
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                <span className="text-lg font-semibold text-accent">${invoiceTotal.toFixed(2)} CAD</span>
              </div>
            )}
            {invoiceDescription && invoiceTotal > 0 && (
              <p className="text-xs text-muted-foreground mb-3 truncate">{invoiceDescription}</p>
            )}
            <Button
              disabled={creating || invoiceTotal <= 0 || !selectedTripId}
              onClick={handleSubmit}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
              {creating ? "Processing…" : editingId ? `Update Invoice — $${invoiceTotal.toFixed(2)} CAD` : `Create Invoice — $${invoiceTotal.toFixed(2)} CAD`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientPayments;
