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

  const { data: inventory = [] } = useQuery({
    queryKey: ["rental-inventory"],
    queryFn: async () => {
      const { data } = await supabase.from("rental_inventory").select("id, name, daily_rate, hourly_rate").eq("is_active", true).order("name");
      return data ?? [];
    },
    enabled: open,
  });

  const selectedItem = inventory.find((i: any) => i.id === inventoryItemId);
  const rate = selectedItem ? (rateType === "hourly" ? Number(selectedItem.hourly_rate || 0) : Number(selectedItem.daily_rate)) : 0;
  const subtotal = rate * (parseInt(quantity) || 0);

  const create = useMutation({
    mutationFn: async () => {
      if (!inventoryItemId) throw new Error("Select an item");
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
              <Label>Quantity</Label>
              <Input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)} />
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
            <div className="text-sm text-muted-foreground">
              Rate: ${rate.toFixed(2)}/{rateType} · Subtotal: ${subtotal.toFixed(2)}
            </div>
          )}
          <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? "Adding…" : "Add Item"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddRentalLineItemDialog;
