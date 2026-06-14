import { useEffect, useState, useRef } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { supabase } from "@/integrations/supabase/client";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Trash2, Plus, Loader2, DollarSign, CreditCard, Check, CheckCircle2, Pencil, Clock, ArrowDownRight, Receipt, BarChart3, Users, Calculator, FileSignature } from "lucide-react";
import ExpensesTab from "@/components/admin/ExpensesTab";
import AccountingReports from "@/components/admin/AccountingReports";
import WriteOffsTab from "@/components/admin/WriteOffsTab";
import StripeSubscribersTab from "@/components/admin/StripeSubscribersTab";
import AdminProposals from "@/pages/admin/AdminProposals";
import { toast } from "sonner";
import AddTripDialog from "@/components/admin/AddTripDialog";
import { cn } from "@/lib/utils";
import { useOrgCurrency } from "@/hooks/useOrgCurrency";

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

interface InvoiceLineItem {
  id: string;
  label: string;
  item_type: string;
  price: number;
  has_quantity: boolean;
  unit_label: string;
  is_active: boolean;
}

type AccountingSubTab = "invoices" | "proposals" | "expenses" | "writeoffs" | "reports" | "subscribers";

// Restricted: Stripe subscribers tab only visible to the EventQuo CRM org (swequity10@gmail.com)
const SUBSCRIBERS_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

const AdminPayments = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const { currency: orgCurrency, format: fmtMoney } = useOrgCurrency();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as AccountingSubTab) || "invoices";
  const [accountingTab, setAccountingTab] = useState<AccountingSubTab>(initialTab);

  // Sync tab from URL (e.g. when navigating back from proposal editor)
  useEffect(() => {
    const t = searchParams.get("tab") as AccountingSubTab | null;
    if (t && t !== accountingTab) setAccountingTab(t);
  }, [searchParams]);

  // Default to subscribers tab for the SUBSCRIBERS_ORG_ID once orgId loads
  useEffect(() => {
    if (orgId === SUBSCRIBERS_ORG_ID && !searchParams.get("tab")) {
      setAccountingTab("subscribers");
    }
  }, [orgId]);
  const addExpenseRef = useRef<(() => void) | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [chargingCardFor, setChargingCardFor] = useState<string | null>(null);

  // Line items from DB
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);

  // Invoice dialog state
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [clientTrips, setClientTrips] = useState<TripOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedTripId, setSelectedTripId] = useState("");
  const [invoicePackage, setInvoicePackage] = useState("");
  const [invoiceAddons, setInvoiceAddons] = useState<Record<string, number>>({});
  const [customLines, setCustomLines] = useState<{ desc: string; amount: string; saveToDb: boolean }[]>([{ desc: "", amount: "", saveToDb: false }]);
  const [invoiceDueDate, setInvoiceDueDate] = useState("");
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<"etransfer" | "credit_card">("etransfer");
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [showAddTrip, setShowAddTrip] = useState(false);

  // Card info for selected client
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const packages = lineItems.filter(i => i.item_type === "package" && i.is_active);
  const addons = lineItems.filter(i => i.item_type === "addon" && i.is_active);

  const fetchLineItems = async () => {
    if (!orgId) return;
    const { data } = await supabase.from("invoice_line_items").select("*").eq("org_id", orgId).eq("is_active", true).order("sort_order");
    setLineItems((data as InvoiceLineItem[]) || []);
  };

  const fetchPayments = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await supabase
      .from("payments")
      .select("id, amount, currency, status, package_type, stripe_session_id, created_at, trip_id, client_id, clients!inner(first_name, last_name, stripe_customer_id, org_id), trips(name)")
      .eq("clients.org_id", orgId)
      .order("created_at", { ascending: false });
    setPayments((data as any[]) || []);
    setLoading(false);
  };

  const fetchClients = async () => {
    if (!orgId) return;
    const { data } = await supabase.from("clients").select("id, first_name, last_name").eq("org_id", orgId).order("first_name").limit(10000);
    setClients((data as ClientOption[]) || []);
  };

  useEffect(() => { if (orgId) { fetchPayments(); fetchClients(); fetchLineItems(); } }, [orgId]);

  const fetchClientTrips = async (clientId: string) => {
    // Get trips where client is primary
    const { data: primaryTrips } = await supabase.from("trips").select("id, name, client_id").eq("client_id", clientId).order("start_date", { ascending: false });

    // Get trips where client is a secondary contact via trip_clients
    const { data: linkedRows } = await supabase.from("trip_clients").select("trip_id").eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map(r => r.trip_id);

    // Remove duplicates (primary trips already included)
    const primaryIds = new Set((primaryTrips || []).map(t => t.id));
    const secondaryIds = linkedTripIds.filter(id => !primaryIds.has(id));

    let secondaryTrips: TripOption[] = [];
    if (secondaryIds.length > 0) {
      const { data } = await supabase.from("trips").select("id, name, client_id").in("id", secondaryIds);
      secondaryTrips = (data as TripOption[]) || [];
    }

    setClientTrips([...(primaryTrips as TripOption[] || []), ...secondaryTrips]);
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
    if (!window.confirm(`Charge ${fmtMoney(payment.amount)} to ${payment.clients?.first_name} ${payment.clients?.last_name}'s card on file?`)) return;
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
      toast.success(`Charged ${fmtMoney(payment.amount)} to card`);
      fetchPayments();
    } catch (err: any) {
      toast.error(err.message || "Failed to charge card");
    }
    setChargingCardFor(null);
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

  const resetInvoiceForm = () => {
    setSelectedClientId("");
    setSelectedTripId("");
    setInvoicePackage("");
    setInvoiceAddons({});
    setCustomLines([{ desc: "", amount: "", saveToDb: false }]);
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
      for (const pkg of packages) {
        if (parts.some((p: string) => p === pkg.label)) {
          setInvoicePackage(pkg.id);
          matchedTotal += pkg.price;
          break;
        }
      }

      // Match addons
      const restoredAddons: Record<string, number> = {};
      for (const addon of addons) {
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
        ...packages.filter(pkg => parts.some((p: string) => p === pkg.label)).map(pkg => pkg.label),
        ...addons.filter(a => parts.some((p: string) => p.startsWith(a.label))).map(a => a.label),
      ];
      const customParts = parts.filter((p: string) => !matchedLabels.some(ml => p.startsWith(ml)));
      const remainder = (data.amount || 0) - matchedTotal;
      const perLineAmount = customParts.length > 0 ? remainder / customParts.length : 0;
      setCustomLines(customParts.length > 0
        ? customParts.map(cp => ({ desc: cp, amount: perLineAmount > 0 ? String(perLineAmount) : "", saveToDb: false }))
        : [{ desc: "", amount: "", saveToDb: false }]);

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
    } else {
      const { error } = await supabase.from("payments").insert({
        client_id: selectedClientId,
        trip_id: selectedTripId || null,
        amount: invoiceTotal,
        currency: orgCurrency.toLowerCase(),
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
          currency: orgCurrency.toLowerCase(),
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

    setCreatingInvoice(false);
    setShowInvoiceDialog(false);
    setEditingPaymentId(null);
    fetchPayments();
  };

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <UpgradeGate minTier="package_two" featureName="Accounting">
    <div>
      <AdminPageHeader
        title="Your Accounting List"
        icon={DollarSign}
        tabs={
          <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-1 shadow-sm backdrop-blur-sm">
            {([
              { key: "subscribers" as const, label: "Subscribers", icon: Users, show: orgId === SUBSCRIBERS_ORG_ID },
              { key: "invoices" as const, label: "Invoices", icon: CreditCard, show: true },
              { key: "proposals" as const, label: "Proposals", icon: FileSignature, show: true },
              { key: "expenses" as const, label: "Expenses", icon: Receipt, show: true },
              { key: "writeoffs" as const, label: "Write-Offs", icon: Calculator, show: true },
              { key: "reports" as const, label: "Reports", icon: BarChart3, show: true },
            ]).filter(t => t.show).map(tab => (
              <button
                key={tab.key}
                onClick={() => setAccountingTab(tab.key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                  accountingTab === tab.key
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <tab.icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        }
      >
        <div className="flex items-center gap-2">
          {accountingTab === "invoices" && (
            <Button size="sm" onClick={() => { resetInvoiceForm(); setEditingPaymentId(null); setShowInvoiceDialog(true); }} className="gap-2">
              <Plus className="w-4 h-4" /> Create Invoice
            </Button>
          )}
          {accountingTab === "expenses" && (
            <Button size="sm" onClick={() => addExpenseRef.current?.()} className="gap-2">
              <Plus className="w-4 h-4" /> Add Expense
            </Button>
          )}
        </div>
      </AdminPageHeader>
      <>

      {/* Expenses Tab */}
      {accountingTab === "expenses" && <ExpensesTab onAddRef={addExpenseRef} />}

      {/* Write-Offs Tab */}
      {accountingTab === "writeoffs" && <WriteOffsTab />}

      {/* Reports Tab */}
      {accountingTab === "reports" && <AccountingReports />}

      {/* Proposals Tab */}
      {accountingTab === "proposals" && <AdminProposals />}

      {/* Subscribers Tab — gated to swequity10 org */}
      {accountingTab === "subscribers" && orgId === SUBSCRIBERS_ORG_ID && <StripeSubscribersTab />}

      {/* Invoices Tab (existing payments UI) */}
      {accountingTab === "invoices" && <>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Revenue", value: fmtMoney(payments.filter(p => p.status === "paid").reduce((s, p) => s + Number(p.amount || 0), 0), { showCode: false }), icon: DollarSign, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
          { label: "Pending", value: payments.filter(p => p.status === "pending").length, icon: Clock, iconBg: "bg-icon-sky", iconColor: "text-primary" },
          { label: "Paid", value: payments.filter(p => p.status === "paid").length, icon: CheckCircle2, iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
          { label: "Refunded", value: payments.filter(p => p.status === "refunded").length, icon: ArrowDownRight, iconBg: "bg-icon-rose", iconColor: "text-destructive" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border bg-card p-5 transition-all hover:shadow-md">
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                <stat.icon className={`w-5 h-5 ${stat.iconColor}`} />
              </div>
            </div>
            <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
            <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {payments.length === 0 ? (
        <p className="text-muted-foreground text-sm">No payments recorded yet.</p>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Contact</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Event</th>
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
                      <Link to={`/admin/events/${p.trip_id}`} className="hover:text-accent transition-colors">{p.trips.name}</Link>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{p.package_type || "—"}</td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    {fmtMoney(p.amount)}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{editingPaymentId ? "Edit Invoice" : "Create Invoice"}</DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-5 px-6 -mx-6">
            <p className="text-sm text-muted-foreground">{editingPaymentId ? "Update the invoice details below." : "Select a contact and event to build the invoice."}</p>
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

            {/* Event Selection (required) */}
            {selectedClientId && (
              <div>
                <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Event *</label>
                {clientTrips.length > 0 ? (
                  <Select value={selectedTripId} onValueChange={setSelectedTripId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select an event" />
                    </SelectTrigger>
                    <SelectContent>
                      {clientTrips.map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="border border-dashed border-border rounded-sm p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-2">No events found for this contact.</p>
                    <Button size="sm" variant="outline" onClick={() => setShowAddTrip(true)} className="gap-2">
                      <Plus className="w-3.5 h-3.5" /> Create Event
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Package Selection */}
            {packages.length > 0 && (
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Package (optional)</label>
              <div className="space-y-2">
                {packages.map((pkg) => {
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
                          <span className="text-sm font-semibold text-accent">{fmtMoney(pkg.price)}</span>
                          {isSelected && <Check className="w-4 h-4 text-accent" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* Add-ons Selection */}
            {addons.length > 0 && (
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Add-ons (optional)</label>
              <div className="space-y-2">
                {addons.map((addon) => {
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
                            <span className="text-sm font-semibold text-accent">{fmtMoney(addon.price)}{addon.has_quantity ? addon.unit_label : ""}</span>
                            {isSelected && <Check className="w-4 h-4 text-accent" />}
                          </div>
                        </div>
                      </button>
                      {isSelected && addon.has_quantity && (
                        <div className="flex items-center gap-3 mt-2 ml-4">
                          <label className="text-xs font-sans text-muted-foreground">Qty:</label>
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                          <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                          <span className="text-xs text-muted-foreground ml-auto">{fmtMoney(addon.price * qty)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}
            {/* Due Date */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Due Date (optional)</label>
              <Input type="date" value={invoiceDueDate} onChange={(e) => setInvoiceDueDate(e.target.value)} className="text-sm" />
            </div>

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


          </div>

          {/* Sticky footer */}
          <div className="border-t border-border pt-4 -mx-6 px-6">
            {invoiceTotal > 0 && (
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                <span className="text-lg font-semibold text-accent">{fmtMoney(invoiceTotal)}</span>
              </div>
            )}
            {invoiceDescription && invoiceTotal > 0 && (
              <p className="text-xs text-muted-foreground mb-3 truncate">{invoiceDescription}</p>
            )}
            <Button
              disabled={creatingInvoice || invoiceTotal <= 0 || !selectedClientId || !selectedTripId}
              onClick={handleCreateInvoice}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
            >
              {creatingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
              {creatingInvoice ? "Processing…" : editingPaymentId ? `Update Invoice — ${fmtMoney(invoiceTotal)}` : `Create Invoice — ${fmtMoney(invoiceTotal)}`}
            </Button>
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
      </>}
      </>
    </div>
    </UpgradeGate>
  );
};

export default AdminPayments;
