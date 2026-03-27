import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
}

const AddRentalLineItemDialog = ({ open, onOpenChange, orderId }: Props) => {
  const qc = useQueryClient();
  const [inventoryItemId, setInventoryItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [rateType, setRateType] = useState("daily");

  // Fetch current order dates for availability check
  const { data: order } = useQuery({
    queryKey: ["rental-order-dates", orderId],
    queryFn: async () => {
      const { data } = await supabase.from("rental_orders").select("delivery_date, pickup_date").eq("id", orderId).limit(1);
      return data?.[0] ?? null;
    },
    enabled: open,
  });

  const { data: inventory = [] } = useQuery({
    queryKey: ["rental-inventory"],
    queryFn: async () => {
      const { data } = await supabase.from("rental_inventory").select("id, name, daily_rate, hourly_rate, quantity_owned").eq("is_active", true).order("name");
      return data ?? [];
    },
    enabled: open,
  });

  // Check available quantity for selected item
  const { data: availableQty } = useQuery({
    queryKey: ["rental-availability", inventoryItemId, orderId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_rental_item_available_qty", {
        p_inventory_item_id: inventoryItemId,
        p_delivery_date: order!.delivery_date,
        p_pickup_date: order!.pickup_date,
        p_exclude_order_id: orderId,
      });
      if (error) throw error;
      return data as number;
    },
    enabled: !!inventoryItemId && !!order?.delivery_date && !!order?.pickup_date,
  });

  const selectedItem = inventory.find((i: any) => i.id === inventoryItemId);
  const rate = selectedItem ? (rateType === "hourly" ? Number(selectedItem.hourly_rate || 0) : Number(selectedItem.daily_rate)) : 0;
  const qty = parseInt(quantity) || 0;
  const subtotal = rate * qty;
  const overbooked = availableQty !== undefined && qty > availableQty;

  const create = useMutation({
    mutationFn: async () => {
      if (!inventoryItemId) throw new Error("Select an item");
      if (overbooked) throw new Error(`Only ${availableQty} available (${selectedItem?.quantity_owned} owned, ${(selectedItem?.quantity_owned ?? 0) - availableQty} already committed)`);
      const { error } = await supabase.from("rental_order_items").insert({
        order_id: orderId,
        inventory_item_id: inventoryItemId,
        quantity: parseInt(quantity) || 1,
        rate,
        rate_type: rateType,
        subtotal,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-order-items", orderId] });
      toast.success("Item added");
      onOpenChange(false);
      setInventoryItemId(""); setQuantity("1"); setRateType("daily");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Add Line Item</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Inventory Item</Label>
            <Select value={inventoryItemId} onValueChange={setInventoryItemId}>
              <SelectTrigger><SelectValue placeholder="Select item" /></SelectTrigger>
              <SelectContent>
                {inventory.map((i: any) => (
                  <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Quantity{availableQty !== undefined ? ` (max ${availableQty})` : ""}</Label>
              <Input type="number" min="1" max={availableQty ?? undefined} value={quantity} onChange={e => setQuantity(e.target.value)} />
            </div>
            <div>
              <Label>Rate Type</Label>
              <Select value={rateType} onValueChange={setRateType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="hourly">Hourly</SelectItem>
                  <SelectItem value="flat">Flat</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {selectedItem && (
            <div className="space-y-1">
              <div className="text-sm text-muted-foreground">
                Rate: ${rate.toFixed(2)}/{rateType} · Subtotal: ${subtotal.toFixed(2)}
              </div>
              {availableQty !== undefined && (
                <div className={`text-sm font-medium ${overbooked ? "text-destructive" : "text-emerald-600"}`}>
                  {availableQty} of {selectedItem.quantity_owned} available for these dates
                  {overbooked && ` — requesting ${qty} would overbooking by ${qty - availableQty}`}
                </div>
              )}
            </div>
          )}
          <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending || overbooked}>
            {create.isPending ? "Adding…" : overbooked ? "Insufficient Stock" : "Add Item"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddRentalLineItemDialog;
