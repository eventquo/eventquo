import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Trash2, Plus, Loader2, DollarSign, CreditCard, Check, CheckCircle2, Pencil } from "lucide-react";
import { toast } from "sonner";
import AddTripDialog from "@/components/admin/AddTripDialog";

interface PaymentRow {
  id: string;
  amount: number;
  currency: string;
  status: string;
  package_type: string | null;
  stripe_session_id: string | null;
  created_at: string;
  trip_id: string | null;
  client_id: string;
  clients: { first_name: string; last_name: string; stripe_customer_id: string | null } | null;
  trips: { name: string } | null;
}

interface ClientOption {
  id: string;
  first_name: string;
  last_name: string;
}

interface TripOption {
  id: string;
  name: string;
  client_id: string;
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

const AdminPayments = () => {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [chargingCardFor, setChargingCardFor] = useState<string | null>(null);

  // Invoice dialog state
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [clientTrips, setClientTrips] = useState<TripOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [invoicePackage, setInvoicePackage] = useState("");
  const [invoiceAddons, setInvoiceAddons] = useState<Record<string, number>>({});
  const [invoiceCustomDesc, setInvoiceCustomDesc] = useState("");
  const [invoiceCustomAmount, setInvoiceCustomAmount] = useState("");
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<"etransfer" | "credit_card">("etransfer");
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [showAddTrip, setShowAddTrip] = useState(false);

  // Card info for selected client
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const fetchPayments = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("payments")
      .select("id, amount, currency, status, package_type, stripe_session_id, created_at, trip_id, client_id, clients(first_name, last_name, stripe_customer_id), trips(name)")
      .order("created_at", { ascending: false });
    setPayments((data as any[]) || []);
    setLoading(false);
  };

  const fetchClients = async () => {
    const { data } = await supabase.from("clients").select("id, first_name, last_name").order("first_name");
    setClients((data as ClientOption[]) || []);
  };

  useEffect(() => { fetchPayments(); fetchClients(); }, []);

  const fetchClientTrips = async (clientId: string) => {
    const { data } = await supabase.from("trips").select("id, name, client_id").eq("client_id", clientId).order("start_date", { ascending: false });
    setClientTrips((data as TripOption[]) || []);
  };

  // Fetch trips when client changes
  useEffect(() => {
    if (!selectedClientId) { setClientTrips([]); setSelectedTripId(""); return; }
    fetchClientTrips(selectedClientId);
    setSelectedTripId("");
    // Fetch card info
    fetchCardInfo(selectedClientId);
  }, [selectedClientId]);

  const fetchCardInfo = async (clientId: string) => {
    setLoadingCard(true);
    setCardInfo(null);
    try {
      const { data, error } = await supabase.functions.invoke("get-card-info", { body: { client_id: clientId } });
      if (!error && data) setCardInfo(data);
    } catch (e) { console.error("Failed to fetch card info:", e); }
    setLoadingCard(false);
  };

  const deletePayment = async (id: string) => {
    if (!window.confirm("Delete this payment record?")) return;
    await supabase.from("payments").delete().eq("id", id);
    fetchPayments();
    toast.success("Payment deleted");
  };

  const handleChargeCard = async (payment: PaymentRow) => {
    if (!window.confirm(`Charge $${Number(payment.amount).toFixed(2)} CAD to ${payment.clients?.first_name} ${payment.clients?.last_name}'s card on file?`)) return;
    setChargingCardFor(payment.id);
    try {
      const { data, error } = await supabase.functions.invoke("charge-addon", {
        body: {
          client_id: payment.client_id,
          trip_id: payment.trip_id || null,
          addons: [{ id: "__custom", quantity: 1, custom_amount: Math.round(payment.amount * 100), custom_label: payment.package_type || "Payment" }],
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      // Mark the pending payment as paid
      await supabase.from("payments").update({ status: "paid" as any, stripe_session_id: data?.payment_intent_id || "card_charge" }).eq("id", payment.id);
      toast.success(`Charged $${Number(payment.amount).toFixed(2)} CAD to card`);
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || "Failed to charge card");
    }
    setChargingCardFor(null);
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

  const resetInvoiceForm = () => {
    setSelectedClientId("");
    setSelectedTripId("");
    setInvoicePackage("");
    setInvoiceAddons({});
    setInvoiceCustomDesc("");
    setInvoiceCustomAmount("");
    setInvoiceDueDate("");
    setInvoicePaymentMethod("etransfer");
    setCardInfo(null);
  };

  const handleEditPayment = (p: PaymentRow) => {
    resetInvoiceForm();
    setEditingPaymentId(p.id);
    (async () => {
      const { data } = await supabase.from("payments").select("client_id, trip_id, amount, package_type").eq("id", p.id).single();
      if (!data) return;
      setSelectedClientId(data.client_id);

      // Reverse-parse the package_type description to restore checkboxes
      const desc = data.package_type || "";
      const parts = desc.split(" + ").map((s: string) => s.trim());
      let matchedTotal = 0;

      // Match package
      for (const pkg of INVOICE_PACKAGES) {
        if (parts.some((p: string) => p === pkg.label)) {
          setInvoicePackage(pkg.id);
          matchedTotal += pkg.price;
          break;
        }
      }

      // Match addons
      const restoredAddons: Record<string, number> = {};
      for (const addon of INVOICE_ADDONS) {
        const match = parts.find((p: string) => p.startsWith(addon.label));
        if (match) {
          const qtyMatch = match.match(/x(\d+)$/);
          const qty = qtyMatch ? parseInt(qtyMatch[1]) : 1;
          restoredAddons[addon.id] = qty;
          matchedTotal += addon.price * qty;
        }
      }
      setInvoiceAddons(restoredAddons);

      // Anything left over goes into custom
      const matchedLabels = [
        ...INVOICE_PACKAGES.filter(pkg => parts.some((p: string) => p === pkg.label)).map(pkg => pkg.label),
        ...INVOICE_ADDONS.filter(a => parts.some((p: string) => p.startsWith(a.label))).map(a => a.label),
      ];
      const customParts = parts.filter((p: string) => !matchedLabels.some(ml => p.startsWith(ml)));
      setInvoiceCustomDesc(customParts.join(" + "));
      const remainder = (data.amount || 0) - matchedTotal;
      setInvoiceCustomAmount(remainder > 0 ? String(remainder) : "");

      setInvoicePaymentMethod("etransfer");
      setShowInvoiceDialog(true);
      if (data.trip_id) {
        setTimeout(() => setSelectedTripId(data.trip_id || ""), 500);
      }
    })();
  };

  const handleCreateInvoice = async () => {
    if (!selectedClientId) { toast.error("Select a contact"); return; }
    setCreatingInvoice(true);

    if (editingPaymentId) {
      // Update existing pending payment
      const { error } = await supabase.from("payments").update({
        client_id: selectedClientId,
        trip_id: selectedTripId || null,
        amount: invoiceTotal,
        package_type: invoiceDescription,
      }).eq("id", editingPaymentId);
      if (error) {
        toast.error("Failed to update invoice");
        setCreatingInvoice(false);
        return;
      }
      toast.success("Invoice updated");
    } else if (invoicePaymentMethod === "credit_card") {
      try {
        const { data, error } = await supabase.functions.invoke("charge-addon", {
          body: {
            client_id: selectedClientId,
            trip_id: selectedTripId || null,
            addons: [{ id: "__custom", quantity: 1, custom_amount: Math.round(invoiceTotal * 100), custom_label: invoiceDescription }],
          },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        toast.success(`Charged $${invoiceTotal.toFixed(2)} CAD to card`);
      } catch (err: any) {
        toast.error(err.message || "Failed to charge card");
        setCreatingInvoice(false);
        return;
      }
    } else {
      const { error } = await supabase.from("payments").insert({
        client_id: selectedClientId,
        trip_id: selectedTripId || null,
        amount: invoiceTotal,
        currency: "cad",
        status: "pending" as any,
        package_type: invoiceDescription,
        due_date: invoiceDueDate || null,
      } as any);
      if (error) {
        toast.error("Failed to create invoice");
        setCreatingInvoice(false);
        return;
      }
      // Send email notification
      supabase.functions.invoke("notify-invoice", {
        body: {
          client_id: selectedClientId,
          amount: invoiceTotal,
          currency: "cad",
          package_type: invoiceDescription,
          due_date: invoiceDueDate || null,
          trip_id: selectedTripId || null,
        },
      }).catch((e) => console.error("Invoice notification failed:", e));
      toast.success("Invoice created & notification sent");
    }

    setCreatingInvoice(false);
    setShowInvoiceDialog(false);
    setEditingPaymentId(null);
    fetchPayments();
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Payments</h1>
        <Button size="sm" onClick={() => { resetInvoiceForm(); setEditingPaymentId(null); setShowInvoiceDialog(true); }} className="gap-2">
          <Plus className="w-4 h-4" /> Create Invoice
        </Button>
      </div>

      {payments.length === 0 ? (
        <p className="text-muted-foreground text-sm">No payments recorded yet.</p>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Contact</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Trip</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Description</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Method</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Status</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Date</th>
                <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-sans text-foreground">

                    {p.clients ? `${p.clients.first_name} ${p.clients.last_name}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {p.trips?.name ? (
                      <Link to={`/admin/trips/${p.trip_id}`} className="hover:text-accent transition-colors">{p.trips.name}</Link>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{p.package_type || "—"}</td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    ${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs hidden md:table-cell">
                    {p.stripe_session_id ? "Credit Card" : "eTransfer"}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <span className={`text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                      p.status === "paid" ? "bg-green-100 text-green-700" :
                      p.status === "pending" ? "bg-yellow-100 text-yellow-700" :
                      p.status === "refunded" ? "bg-blue-100 text-blue-700" :
                      "bg-muted text-muted-foreground"
                    }`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs hidden md:table-cell">
                    {new Date(p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center gap-2 justify-end">
                      {p.status === "pending" && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleEditPayment(p)}
                            className="gap-1.5 text-xs"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={markingPaid === p.id}
                            onClick={async () => {
                              setMarkingPaid(p.id);
                              const { error } = await supabase.from("payments").update({ status: "paid" as any }).eq("id", p.id);
                              setMarkingPaid(null);
                              if (error) { toast.error("Failed to update"); return; }
                              toast.success("Payment marked as paid");
                              fetchPayments();
                            }}
                            className="gap-1.5 text-xs"
                          >
                            {markingPaid === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                            Mark Paid
                          </Button>
                          {p.clients?.stripe_customer_id && (
                          <Button
                            size="sm"
                            variant="default"
                            disabled={chargingCardFor === p.id}
                            onClick={() => handleChargeCard(p)}
                            className="gap-1.5 text-xs bg-accent text-accent-foreground hover:bg-accent/90"
                          >
                            {chargingCardFor === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
                            Run Card
                          </Button>
                          )}
                        </>
                      )}
                      <button onClick={() => deletePayment(p.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Invoice Dialog */}
      <Dialog open={showInvoiceDialog} onOpenChange={(open) => { setShowInvoiceDialog(open); if (!open) setEditingPaymentId(null); }}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingPaymentId ? "Edit Invoice" : "Create Invoice"}</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">{editingPaymentId ? "Update the invoice details below." : "Select a contact and trip, then build the invoice."}</p>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Contact Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Contact *</label>
              <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a contact" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Trip Selection (required) */}
            {selectedClientId && (
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Trip *</label>
                {clientTrips.length > 0 ? (
                  <Select value={selectedTripId} onValueChange={setSelectedTripId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a trip" />
                    </SelectTrigger>
                    <SelectContent>
                      {clientTrips.map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="border border-dashed border-border rounded-sm p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-2">No trips found for this contact.</p>
                    <Button size="sm" variant="outline" onClick={() => setShowAddTrip(true)} className="gap-2">
                      <Plus className="w-3.5 h-3.5" /> Create Trip
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Package Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Package (optional)</label>
              <div className="space-y-2">
                {INVOICE_PACKAGES.map((pkg) => {
                  const isSelected = invoicePackage === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setInvoicePackage(isSelected ? "" : pkg.id)}
                      className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                        isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                      }`}
                    >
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

            {/* Add-ons Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Add-ons (optional)</label>
              <div className="space-y-2">
                {INVOICE_ADDONS.map((addon) => {
                  const isSelected = addon.id in invoiceAddons;
                  const qty = invoiceAddons[addon.id] || 1;
                  return (
                    <div key={addon.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceAddons((prev) => {
                            const copy = { ...prev };
                            if (addon.id in copy) { delete copy[addon.id]; } else { copy[addon.id] = 1; }
                            return copy;
                          });
                        }}
                        className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                          isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                        }`}
                      >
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
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                          <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                          <span className="text-xs text-muted-foreground ml-auto">${addon.price * qty} CAD</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Due Date */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Due Date (optional)</label>
              <Input type="date" value={invoiceDueDate} onChange={(e) => setInvoiceDueDate(e.target.value)} className="text-sm" />
            </div>

            {/* Custom Line Item */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Custom Line Item (optional)</label>
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Description" value={invoiceCustomDesc} onChange={(e) => setInvoiceCustomDesc(e.target.value)} className="col-span-2 text-sm" />
                <Input type="number" step="0.01" min="0" placeholder="$ Amount" value={invoiceCustomAmount} onChange={(e) => setInvoiceCustomAmount(e.target.value)} className="text-sm" />
              </div>
            </div>

            {/* Payment Method - only show for new invoices */}
            {!editingPaymentId && (
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Payment Method</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setInvoicePaymentMethod("etransfer")}
                  className={`p-4 rounded-sm border-2 text-left transition-all ${
                    invoicePaymentMethod === "etransfer" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                  }`}
                >
                  <DollarSign className="w-5 h-5 text-accent mb-1" />
                  <p className="font-sans font-semibold text-sm text-foreground">eTransfer</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Mark paid when received</p>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoicePaymentMethod("credit_card")}
                  className={`p-4 rounded-sm border-2 text-left transition-all ${
                    invoicePaymentMethod === "credit_card" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                  }`}
                >
                  <CreditCard className="w-5 h-5 text-accent mb-1" />
                  <p className="font-sans font-semibold text-sm text-foreground">Credit Card</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Charge card on file</p>
                </button>
              </div>
              {invoicePaymentMethod === "credit_card" && loadingCard && (
                <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Checking card...</p>
              )}
              {invoicePaymentMethod === "credit_card" && !loadingCard && cardInfo?.has_card && (
                <p className="text-xs text-muted-foreground mt-2">
                  Card: {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}
                  {cardInfo.exp_month && ` — ${cardInfo.exp_month}/${cardInfo.exp_year}`}
                </p>
              )}
              {invoicePaymentMethod === "credit_card" && !loadingCard && !cardInfo?.has_card && selectedClientId && (
                <p className="text-xs text-destructive mt-2">⚠️ No card on file for this contact. Save a card from their profile first.</p>
              )}
            </div>
            )}

            {/* Total & Submit */}
            {invoiceTotal > 0 && selectedClientId && selectedTripId && (
              <div className="pt-4 border-t border-border">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                  <span className="text-lg font-semibold text-accent">${invoiceTotal.toFixed(2)} CAD</span>
                </div>
                <p className="text-xs text-muted-foreground mb-4 truncate">{invoiceDescription}</p>
                <Button
                  disabled={creatingInvoice || invoiceTotal <= 0 || !selectedClientId || !selectedTripId || (!editingPaymentId && invoicePaymentMethod === "credit_card" && !cardInfo?.has_card)}
                  onClick={handleCreateInvoice}
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
                >
                  {creatingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : editingPaymentId ? <DollarSign className="w-4 h-4" /> : invoicePaymentMethod === "credit_card" ? <CreditCard className="w-4 h-4" /> : <DollarSign className="w-4 h-4" />}
                  {creatingInvoice ? "Processing…" : editingPaymentId ? `Update Invoice — $${invoiceTotal.toFixed(2)} CAD` : invoicePaymentMethod === "credit_card" ? `Charge $${invoiceTotal.toFixed(2)} CAD` : `Create Invoice — $${invoiceTotal.toFixed(2)} CAD`}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Trip Dialog */}
      {selectedClientId && (
        <AddTripDialog
          open={showAddTrip}
          onOpenChange={setShowAddTrip}
          clientId={selectedClientId}
          onCreated={async () => {
            await fetchClientTrips(selectedClientId);
            // Auto-select the newly created trip (last one added)
            const { data } = await supabase.from("trips").select("id").eq("client_id", selectedClientId).order("created_at", { ascending: false }).limit(1);
            if (data && data.length > 0) setSelectedTripId(data[0].id);
          }}
        />
      )}
    </div>
  );
};

export default AdminPayments;
