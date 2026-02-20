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

const INVOICE_PACKAGES = [
  { id: "package-1", label: "Package 1: Custom Itinerary", price: 350 },
  { id: "package-2", label: "Package 2: Done-For-You", price: 500 },
  { id: "package-3", label: "Package 3: Big Bang Concierge", price: 750 },
];
const INVOICE_ADDONS = [
  { id: "accommodation", label: "Accommodation Sourcing", price: 300, hasQty: false, unit: "" },
  { id: "transportation", label: "Transportation Sourcing", price: 300, hasQty: false, unit: "" },
  { id: "extra_days", label: "Extra Days", price: 95, hasQty: true, unit: "/day" },
  { id: "extra_people", label: "Extra People", price: 15, hasQty: true, unit: "/guest" },
];

const ClientPayments = ({ clientId }: { clientId: string }) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [chargingCardFor, setChargingCardFor] = useState<string | null>(null);

  // Invoice dialog
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [trips, setTrips] = useState<TripOption[]>([]);
  const [selectedTripId, setSelectedTripId] = useState("");
  const [invoicePackage, setInvoicePackage] = useState("");
  const [invoiceAddons, setInvoiceAddons] = useState<Record<string, number>>({});
  const [invoiceCustomDesc, setInvoiceCustomDesc] = useState("");
  const [invoiceCustomAmount, setInvoiceCustomAmount] = useState("");
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<"etransfer" | "credit_card">("etransfer");
  const [creating, setCreating] = useState(false);

  // Card info
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const fetchPayments = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("payments")
      .select("id, amount, currency, status, package_type, stripe_session_id, created_at, trip_id, trips(name)")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    setPayments((data as any[]) || []);
    setLoading(false);
  };

  const fetchTrips = async () => {
    const { data } = await supabase.from("trips").select("id, name").eq("client_id", clientId).order("start_date", { ascending: false });
    setTrips((data as TripOption[]) || []);
  };

  const fetchCardInfo = async () => {
    setLoadingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-card-info", { body: { client_id: clientId } });
      if (!error && data) setCardInfo(data);
    } catch (e) { console.error(e); }
    setLoadingCard(false);
  };

  useEffect(() => { fetchPayments(); fetchTrips(); fetchCardInfo(); }, [clientId]);

  const resetForm = () => {
    setSelectedTripId("");
    setInvoicePackage("");
    setInvoiceAddons({});
    setInvoiceCustomDesc("");
    setInvoiceCustomAmount("");
    setInvoiceDueDate("");
    setInvoicePaymentMethod("etransfer");
  };

  const invoiceTotal = (() => {
    let total = 0;
    const pkg = INVOICE_PACKAGES.find(p => p.id === invoicePackage);
    if (pkg) total += pkg.price;
    for (const addon of INVOICE_ADDONS) {
      if (addon.id in invoiceAddons) total += addon.price * (invoiceAddons[addon.id] || 1);
    }
    if (invoiceCustomAmount) total += parseFloat(invoiceCustomAmount) || 0;
    return total;
  })();

  const invoiceDescription = (() => {
    const parts: string[] = [];
    const pkg = INVOICE_PACKAGES.find(p => p.id === invoicePackage);
    if (pkg) parts.push(pkg.label);
    for (const addon of INVOICE_ADDONS) {
      if (addon.id in invoiceAddons) {
        const qty = invoiceAddons[addon.id] || 1;
        parts.push(`${addon.label}${qty > 1 ? ` x${qty}` : ""}`);
      }
    }
    if (invoiceCustomDesc.trim()) parts.push(invoiceCustomDesc.trim());
    return parts.join(" + ");
  })();

  const handleEdit = (p: Payment) => {
    resetForm();
    setEditingId(p.id);
    const desc = p.package_type || "";
    const parts = desc.split(" + ").map(s => s.trim());
    let matchedTotal = 0;

    for (const pkg of INVOICE_PACKAGES) {
      if (parts.some(pt => pt === pkg.label)) {
        setInvoicePackage(pkg.id);
        matchedTotal += pkg.price;
        break;
      }
    }
    const restoredAddons: Record<string, number> = {};
    for (const addon of INVOICE_ADDONS) {
      const match = parts.find(pt => pt.startsWith(addon.label));
      if (match) {
        const qtyMatch = match.match(/x(\d+)$/);
        restoredAddons[addon.id] = qtyMatch ? parseInt(qtyMatch[1]) : 1;
        matchedTotal += addon.price * restoredAddons[addon.id];
      }
    }
    setInvoiceAddons(restoredAddons);
    const matchedLabels = [
      ...INVOICE_PACKAGES.filter(pkg => parts.some(pt => pt === pkg.label)).map(pkg => pkg.label),
      ...INVOICE_ADDONS.filter(a => parts.some(pt => pt.startsWith(a.label))).map(a => a.label),
    ];
    const customParts = parts.filter(pt => !matchedLabels.some(ml => pt.startsWith(ml)));
    setInvoiceCustomDesc(customParts.join(" + "));
    const remainder = (p.amount || 0) - matchedTotal;
    setInvoiceCustomAmount(remainder > 0 ? String(remainder) : "");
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
    } else if (invoicePaymentMethod === "credit_card") {
      try {
        const { data, error } = await supabase.functions.invoke("charge-addon", {
          body: {
            client_id: clientId,
            trip_id: selectedTripId || null,
            addons: [{ id: "__custom", quantity: 1, custom_amount: Math.round(invoiceTotal * 100), custom_label: invoiceDescription }],
          },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        toast.success(`Charged $${invoiceTotal.toFixed(2)} CAD`);
      } catch (err: any) {
        toast.error(err.message || "Failed to charge card");
        setCreating(false);
        return;
      }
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
    <div className="bg-background border border-border rounded-sm p-6 mb-6">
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
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingId ? "Edit Invoice" : "Create Invoice"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Trip Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Trip</label>
              {trips.length > 0 ? (
                <Select value={selectedTripId} onValueChange={setSelectedTripId}>
                  <SelectTrigger><SelectValue placeholder="Select a trip" /></SelectTrigger>
                  <SelectContent>
                    {trips.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">No trips for this contact.</p>
              )}
            </div>

            {/* Package */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Package (optional)</label>
              <div className="space-y-2">
                {INVOICE_PACKAGES.map((pkg) => {
                  const isSelected = invoicePackage === pkg.id;
                  return (
                    <button key={pkg.id} type="button" onClick={() => setInvoicePackage(isSelected ? "" : pkg.id)}
                      className={`w-full text-left p-4 rounded-sm border-2 transition-all ${isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-sans font-semibold text-foreground">{pkg.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-accent">${pkg.price} CAD</span>
                          {isSelected && <Check className="w-4 h-4 text-accent" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Addons */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Add-ons (optional)</label>
              <div className="space-y-2">
                {INVOICE_ADDONS.map((addon) => {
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
                            <span className="text-sm font-semibold text-accent">${addon.price} CAD{addon.hasQty ? addon.unit : ""}</span>
                            {isSelected && <Check className="w-4 h-4 text-accent" />}
                          </div>
                        </div>
                      </button>
                      {isSelected && addon.hasQty && (
                        <div className="flex items-center gap-3 mt-2 ml-4">
                          <label className="text-xs font-sans text-muted-foreground">Qty:</label>
                          <button type="button" onClick={() => setInvoiceAddons(p => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                          <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                          <button type="button" onClick={() => setInvoiceAddons(p => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                          <span className="text-xs text-muted-foreground ml-auto">${addon.price * qty} CAD</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Custom Line Item (optional)</label>
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Description" value={invoiceCustomDesc} onChange={e => setInvoiceCustomDesc(e.target.value)} className="col-span-2 text-sm" />
                <Input type="number" step="0.01" min="0" placeholder="$ Amount" value={invoiceCustomAmount} onChange={e => setInvoiceCustomAmount(e.target.value)} className="text-sm" />
              </div>
            </div>

            {/* Due Date */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Due Date (optional)</label>
              <Input type="date" value={invoiceDueDate} onChange={(e) => setInvoiceDueDate(e.target.value)} className="text-sm" />
            </div>

            {/* Payment Method - new only */}
            {!editingId && (
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Payment Method</label>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => setInvoicePaymentMethod("etransfer")}
                    className={`p-4 rounded-sm border-2 text-left transition-all ${invoicePaymentMethod === "etransfer" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}>
                    <DollarSign className="w-5 h-5 text-accent mb-1" />
                    <p className="font-sans font-semibold text-sm text-foreground">eTransfer</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Mark paid when received</p>
                  </button>
                  <button type="button" onClick={() => setInvoicePaymentMethod("credit_card")}
                    className={`p-4 rounded-sm border-2 text-left transition-all ${invoicePaymentMethod === "credit_card" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"}`}>
                    <CreditCard className="w-5 h-5 text-accent mb-1" />
                    <p className="font-sans font-semibold text-sm text-foreground">Credit Card</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Charge card on file</p>
                  </button>
                </div>
                {invoicePaymentMethod === "credit_card" && loadingCard && (
                  <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Checking card...</p>
                )}
                {invoicePaymentMethod === "credit_card" && !loadingCard && cardInfo?.has_card && (
                  <p className="text-xs text-muted-foreground mt-2">Card: {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}</p>
                )}
                {invoicePaymentMethod === "credit_card" && !loadingCard && !cardInfo?.has_card && (
                  <p className="text-xs text-destructive mt-2">⚠️ No card on file. Save a card first.</p>
                )}
              </div>
            )}

            {/* Total */}
            {invoiceTotal > 0 && selectedTripId && (
              <div className="pt-4 border-t border-border">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                  <span className="text-lg font-semibold text-accent">${invoiceTotal.toFixed(2)} CAD</span>
                </div>
                <p className="text-xs text-muted-foreground mb-4 truncate">{invoiceDescription}</p>
                <Button
                  disabled={creating || invoiceTotal <= 0 || !selectedTripId || (!editingId && invoicePaymentMethod === "credit_card" && !cardInfo?.has_card)}
                  onClick={handleSubmit}
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
                >
                  {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : editingId ? <DollarSign className="w-4 h-4" /> : invoicePaymentMethod === "credit_card" ? <CreditCard className="w-4 h-4" /> : <DollarSign className="w-4 h-4" />}
                  {creating ? "Processing…" : editingId ? `Update Invoice — $${invoiceTotal.toFixed(2)} CAD` : invoicePaymentMethod === "credit_card" ? `Charge $${invoiceTotal.toFixed(2)} CAD` : `Create Invoice — $${invoiceTotal.toFixed(2)} CAD`}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientPayments;
