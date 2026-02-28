import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Receipt, Loader2, Download, ExternalLink } from "lucide-react";
import { format } from "date-fns";

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
  due_date: string | null;
  package_type: string | null;
  trip: { name: string } | null;
}

const ClientInvoices = () => {
  const { user } = useAuth();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchPayments = async () => {
      // Get the client record for this user
      const { data: client } = await supabase
        .from("clients")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!client) {
        setLoading(false);
        return;
      }

      // Get direct payments
      const { data: directPayments } = await supabase
        .from("payments")
        .select("id, amount, currency, status, created_at, due_date, package_type, trip:trips(name)")
        .eq("client_id", client.id)
        .order("created_at", { ascending: false });

      // Get payments for trips this client is linked to via trip_clients
      const { data: linkedRows } = await supabase
        .from("trip_clients")
        .select("trip_id")
        .eq("client_id", client.id);

      const linkedTripIds = (linkedRows || []).map(r => r.trip_id);
      let linkedPayments: any[] = [];
      if (linkedTripIds.length > 0) {
        const { data } = await supabase
          .from("payments")
          .select("id, amount, currency, status, created_at, due_date, package_type, trip:trips(name)")
          .in("trip_id", linkedTripIds)
          .neq("client_id", client.id)
          .order("created_at", { ascending: false });
        linkedPayments = (data as any[]) || [];
      }

      // Combine and deduplicate
      const allPayments = [...(directPayments || []), ...linkedPayments];
      const seen = new Set<string>();
      const unique = allPayments.filter(p => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });

      setPayments(unique);
      setLoading(false);
    };
    fetchPayments();
  }, [user]);

  const statusColor = (status: string) => {
    switch (status) {
      case "paid":
        return "bg-green-100 text-green-700";
      case "pending":
        return "bg-yellow-100 text-yellow-700";
      case "failed":
        return "bg-red-100 text-red-700";
      case "refunded":
        return "bg-muted text-muted-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My Invoices</h1>
      <p className="text-sm text-muted-foreground mb-6">View your payment history and invoices.</p>

      <div className="bg-background border border-border rounded-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground p-6">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading invoices…
          </div>
        ) : payments.length === 0 ? (
          <div className="p-8 text-center">
            <Receipt className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No invoices yet.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Event</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Date</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3 font-sans text-foreground">
                    {p.trip?.name || p.package_type || "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {format(new Date(p.created_at), "MMM d, yyyy")}
                  </td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    ${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-sans font-bold tracking-widest uppercase ${statusColor(p.status)}`}
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ClientInvoices;
