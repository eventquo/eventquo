import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "react-router-dom";
import AddRentalOrderDialog from "./AddRentalOrderDialog";
import RentalStatCards from "./RentalStatCards";
import { useMemo } from "react";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  confirmed: "bg-blue-100 text-blue-800",
  delivered: "bg-amber-100 text-amber-800",
  returned: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-destructive/10 text-destructive",
};

interface Props {
  showAdd: boolean;
  onCloseAdd: () => void;
}

const RentalOrdersTab = ({ showAdd, onCloseAdd }: Props) => {
  const navigate = useNavigate();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["rental-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_orders")
        .select("*, client:clients(first_name, last_name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const stats = useMemo(() => {
    const now = new Date();
    const totalOrders = orders.length;
    const activeOrders = orders.filter((o: any) => o.status === "confirmed" || o.status === "delivered").length;
    const deliveredOrders = orders.filter((o: any) => o.status === "returned").length;
    const totalRevenue = orders.filter((o: any) => o.status !== "cancelled").reduce((s: number, o: any) => s + Number(o.total || 0), 0);
    const overdueReturns = orders.filter((o: any) => o.status === "delivered" && o.pickup_date && new Date(o.pickup_date) < now).length;
    return { totalOrders, activeOrders, deliveredOrders, totalRevenue, overdueReturns };
  }, [orders]);

  if (isLoading) return <div className="space-y-3 mt-4">{[1,2,3].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}</div>;

  return (
    <>
      <div className="mt-4">
        <RentalStatCards stats={stats} />
      </div>
      <div className="rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order #</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Delivery</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No rental orders yet</TableCell></TableRow>
            ) : orders.map((o: any) => (
              <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate(`/admin/rentals/${o.id}`)}>
                <TableCell className="font-medium">{o.order_number}</TableCell>
                <TableCell>{o.client ? `${o.client.first_name} ${o.client.last_name || ""}`.trim() : "—"}</TableCell>
                <TableCell><Badge className={STATUS_COLORS[o.status] || ""}>{o.status}</Badge></TableCell>
                <TableCell>{o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : "—"}</TableCell>
                <TableCell className="text-right">${Number(o.total).toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AddRentalOrderDialog open={showAdd} onOpenChange={onCloseAdd} />
    </>
  );
};

export default RentalOrdersTab;
