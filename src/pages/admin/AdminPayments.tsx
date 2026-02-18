import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Trash2 } from "lucide-react";

interface PaymentRow {
  id: string;
  amount: number;
  currency: string;
  status: string;
  package_type: string | null;
  created_at: string;
  clients: { first_name: string; last_name: string } | null;
}

const AdminPayments = () => {
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPayments = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("payments")
      .select("id, amount, currency, status, package_type, created_at, clients(first_name, last_name)")
      .order("created_at", { ascending: false });
    setPayments((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchPayments(); }, []);

  const deletePayment = async (id: string) => {
    if (!window.confirm("Delete this payment record?")) return;
    await supabase.from("payments").delete().eq("id", id);
    fetchPayments();
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-serif font-medium text-foreground mb-6">Payments</h1>
      {payments.length === 0 ? (
        <p className="text-muted-foreground text-sm">No payments recorded yet.</p>
      ) : (
        <div className="bg-background border border-border rounded-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted">
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Client</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Package</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Status</th>
                <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground hidden md:table-cell">Date</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-sans text-foreground">
                    {p.clients ? `${p.clients.first_name} ${p.clients.last_name}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{p.package_type || "—"}</td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    ${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <span className={`text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                      p.status === "paid" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"
                    }`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-2 py-3">
                    <button onClick={() => deletePayment(p.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminPayments;
