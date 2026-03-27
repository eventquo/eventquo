import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import AddRentalItemDialog from "./AddRentalItemDialog";
import { useState } from "react";
import RentalItemDetailSheet from "./RentalItemDetailSheet";

const CONDITION_COLORS: Record<string, string> = {
  excellent: "bg-emerald-100 text-emerald-800",
  good: "bg-blue-100 text-blue-800",
  fair: "bg-amber-100 text-amber-800",
  poor: "bg-destructive/10 text-destructive",
};

interface Props {
  showAdd: boolean;
  onCloseAdd: () => void;
}

const RentalInventoryTab = ({ showAdd, onCloseAdd }: Props) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["rental-inventory"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_inventory")
        .select("*")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Get currently committed quantities across active orders
  const { data: committedMap = {} } = useQuery({
    queryKey: ["rental-committed-counts"],
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from("rental_order_items")
        .select("inventory_item_id, quantity, order:rental_orders!inner(status, delivery_date, pickup_date)");
      if (error) throw error;
      const map: Record<string, number> = {};
      (data ?? []).forEach((roi: any) => {
        const o = roi.order;
        if (!o || o.status === "cancelled" || o.status === "returned") return;
        if (o.status === "delivered" || (o.delivery_date <= now && o.pickup_date > now)) {
          map[roi.inventory_item_id] = (map[roi.inventory_item_id] || 0) + roi.quantity;
        }
      });
      return map;
    },
  });

  if (isLoading) return <div className="space-y-3 mt-4">{[1,2,3].map(i => <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />)}</div>;

  return (
    <>
      <div className="rounded-lg border border-border bg-card mt-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Owned</TableHead>
              <TableHead className="text-right">Out</TableHead>
              <TableHead className="text-right">In Stock</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead className="text-right">Daily Rate</TableHead>
              <TableHead>Location</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No inventory items yet</TableCell></TableRow>
            ) : items.map((item: any) => {
              const out = committedMap[item.id] || 0;
              const inStock = (item.quantity_owned || 0) - out;
              return (
              <TableRow key={item.id} className="cursor-pointer" onClick={() => setSelectedId(item.id)}>
                <TableCell className="font-medium">{item.name}</TableCell>
                <TableCell className="capitalize">{item.category}</TableCell>
                <TableCell className="text-right">{item.quantity_owned}</TableCell>
                <TableCell className="text-right">{out > 0 ? <span className="text-amber-600 font-medium">{out}</span> : "0"}</TableCell>
                <TableCell className="text-right"><span className={inStock <= 0 ? "text-destructive font-medium" : "text-emerald-600 font-medium"}>{inStock}</span></TableCell>
                <TableCell><Badge className={CONDITION_COLORS[item.condition] || ""}>{item.condition}</Badge></TableCell>
                <TableCell className="text-right">${Number(item.daily_rate).toFixed(2)}</TableCell>
                <TableCell className="text-muted-foreground">{item.storage_location || "—"}</TableCell>
              </TableRow>
              );
            })}
                <TableCell><Badge className={CONDITION_COLORS[item.condition] || ""}>{item.condition}</Badge></TableCell>
                <TableCell className="text-right">${Number(item.daily_rate).toFixed(2)}</TableCell>
                <TableCell className="text-muted-foreground">{item.storage_location || "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AddRentalItemDialog open={showAdd} onOpenChange={onCloseAdd} />
      <RentalItemDetailSheet itemId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
};

export default RentalInventoryTab;
