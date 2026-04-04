import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import OrgSectionHeader from "@/components/client/OrgSectionHeader";
import { useSearchParams } from "react-router-dom";
import { Receipt, Loader2, CreditCard, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { toast } from "sonner";

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
  due_date: string | null;
  package_type: string | null;
  trip_id: string | null;
  trip: { name: string; org_id: string | null } | null;
}

const ClientInvoices = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading, orgMap, orgIds, clientsByOrg } = useClientPortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; brand?: string; last4?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [cardLoading, setCardLoading] = useState(true);
  const [addingCard, setAddingCard] = useState(false);
  const multiOrg = orgIds.length > 1;

  useEffect(() => {
    if (ctxLoading) return;
    if (clientIds.length === 0) {
      setLoading(false);
      setCardLoading(false);
      return;
    }

    const fetchPayments = async () => {
      if (!isPreview) {
        try {
          const { data, error } = await supabase.functions.invoke("get-card-info", {
            body: { client_id: clientIds[0] },
          });
          if (!error && data) setCardInfo(data);
        } catch {}
      }
      setCardLoading(false);

      const { data: directPayments } = await supabase
        .from("payments")
        .select("id, amount, currency, status, created_at, due_date, package_type, trip_id, trip:trips(name, org_id)")
        .in("client_id", clientIds)
        .order("created_at", { ascending: false });

      const { data: linkedRows } = await supabase
        .from("trip_clients")
        .select("trip_id")
        .in("client_id", clientIds);

      const linkedTripIds = (linkedRows || []).map(r => r.trip_id);
      let linkedPayments: any[] = [];
      if (linkedTripIds.length > 0) {
        const { data } = await supabase
          .from("payments")
          .select("id, amount, currency, status, created_at, due_date, package_type, trip_id, trip:trips(name, org_id)")
          .in("trip_id", linkedTripIds)
          .order("created_at", { ascending: false });
        linkedPayments = (data as any[]) || [];
      }

      const allPayments = [...(directPayments || []), ...linkedPayments];
      const seen = new Set<string>();
      const unique = allPayments.filter(p => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });

      setPayments(unique as Payment[]);
      setLoading(false);
    };
    fetchPayments();
  }, [clientIds, ctxLoading]);

  useEffect(() => {
    if (searchParams.get("card_saved") === "true") {
      toast.success("Card saved successfully!");
      searchParams.delete("card_saved");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handlePay = async (paymentId: string) => {
    if (isPreview) { toast.info("Payment disabled in preview mode"); return; }
    setPayingId(paymentId);
    try {
      const { data, error } = await supabase.functions.invoke("pay-invoice", {
        body: { payment_id: paymentId },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (e: any) {
      console.error("Payment error:", e);
      toast.error(e.message || "Unable to process payment. Please try again.");
    }
    setPayingId(null);
  };

  const handleAddCard = async () => {
    if (isPreview) { toast.info("Card management disabled in preview mode"); return; }
    if (!clientId) return;
    setAddingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("save-card", {
        body: { client_id: clientId, return_url: window.location.href },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (e: any) {
      toast.error(e.message || "Unable to set up card. Please try again.");
    }
    setAddingCard(false);
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "paid": return "bg-green-100 text-green-700";
      case "pending": return "bg-yellow-100 text-yellow-700";
      case "failed": return "bg-red-100 text-red-700";
      case "refunded": return "bg-muted text-muted-foreground";
      default: return "bg-muted text-muted-foreground";
    }
  };

  const groupByOrg = (items: Payment[]) => {
    if (!multiOrg) return [{ orgId: null, payments: items }];
    const groups: Record<string, Payment[]> = {};
    items.forEach(p => {
      const oid = (p.trip as any)?.org_id || "__none__";
      if (!groups[oid]) groups[oid] = [];
      groups[oid].push(p);
    });
    return orgIds
      .filter(oid => groups[oid]?.length)
      .map(oid => ({ orgId: oid, payments: groups[oid] }))
      .concat(groups["__none__"]?.length ? [{ orgId: null, payments: groups["__none__"] }] : []);
  };

  const PaymentTable = ({ items }: { items: Payment[] }) => (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border bg-muted/30">
          <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Event</th>
          <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Date</th>
          <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Due</th>
          <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
          <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Status</th>
          <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground"></th>
        </tr>
      </thead>
      <tbody>
        {items.map((p) => (
          <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
            <td className="px-4 py-3 font-sans text-foreground">
              {p.trip?.name || p.package_type || "—"}
            </td>
            <td className="px-4 py-3 text-muted-foreground">
              {format(new Date(p.created_at), "MMM d, yyyy")}
            </td>
            <td className="px-4 py-3 text-muted-foreground">
              {p.due_date ? format(new Date(p.due_date + "T00:00:00"), "MMM d, yyyy") : "—"}
            </td>
            <td className="px-4 py-3 text-foreground font-medium">
              ${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}
            </td>
            <td className="px-4 py-3">
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-bold tracking-widest uppercase ${statusColor(p.status)}`}>
                {p.status}
              </span>
            </td>
            <td className="px-4 py-3 text-right">
              {p.status === "pending" && !isPreview && (
                <Button
                  size="sm"
                  onClick={() => handlePay(p.id)}
                  disabled={payingId === p.id}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 text-[11px] font-sans font-semibold tracking-wider uppercase gap-1.5"
                >
                  {payingId === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
                  Pay Now
                </Button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div>
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Invoices</h1>
      <p className="text-sm text-muted-foreground mb-6">View your invoices and make payments.</p>

      {!isPreview && (
        <div className="bg-background border border-border rounded-sm p-5 mb-6">
          <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3">Card on File</h2>
          {cardLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading card info…
            </div>
          ) : !clientId ? (
            <p className="text-sm text-muted-foreground">No account linked. Please contact your planner.</p>
          ) : cardInfo?.has_card ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium text-foreground capitalize">
                    {cardInfo.brand || "Card"} •••• {cardInfo.last4}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Expires {String(cardInfo.exp_month).padStart(2, "0")}/{cardInfo.exp_year}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddCard}
                disabled={addingCard}
                className="text-xs font-sans font-semibold tracking-wider uppercase gap-1.5"
              >
                {addingCard ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                Update Card
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">No card on file. Add a card to make future payments seamless.</p>
              <Button
                size="sm"
                onClick={handleAddCard}
                disabled={addingCard}
                className="bg-accent text-accent-foreground hover:bg-accent/90 text-xs font-sans font-semibold tracking-wider uppercase gap-1.5"
              >
                {addingCard ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
                Add Card
              </Button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground p-6">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading invoices…
        </div>
      ) : payments.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <Receipt className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No invoices yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupByOrg(payments).map(({ orgId, payments: orgPayments }) => (
            <div key={orgId || "none"}>
              {orgId && orgMap[orgId] && (
                <OrgSectionHeader org={orgMap[orgId]} hide={!multiOrg} />
              )}
              <div className="bg-background border border-border rounded-sm overflow-hidden">
                <PaymentTable items={orgPayments} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ClientInvoices;
