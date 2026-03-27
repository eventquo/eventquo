import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  item: {
    id: string;
    inventory_item?: { name: string } | null;
    quantity: number;
    rate: number;
    rate_type: string;
    subtotal: number;
  } | null;
}

const EditRentalLineItemDialog = ({ open, onOpenChange, orderId, item }: Props) => {
  const qc = useQueryClient();
  const [quantity, setQuantity] = useState("1");
  const [rate, setRate] = useState("0");
  const [rateType, setRateType] = useState("daily");

  useEffect(() => {
    if (item) {
      setQuantity(String(item.quantity));
      setRate(String(item.rate));
      setRateType(item.rate_type);
    }
  }, [item]);

  const qty = parseInt(quantity) || 0;
  const rateNum = parseFloat(rate) || 0;
  const subtotal = qty * rateNum;

  const update = useMutation({
    mutationFn: async () => {
      if (!item) return;
      const { error } = await supabase
        .from("rental_order_items")
        .update({ quantity: qty, rate: rateNum, rate_type: rateType, subtotal })
        .eq("id", item.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-order-items", orderId] });
      toast.success("Line item updated");
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit — {item.inventory_item?.name || "Item"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Quantity</Label>
              <Input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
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
          <div>
            <Label>Rate ($)</Label>
            <Input type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div className="text-sm text-muted-foreground">
            Subtotal: ${subtotal.toFixed(2)}
          </div>
          <Button className="w-full" onClick={() => update.mutate()} disabled={update.isPending}>
            {update.isPending ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EditRentalLineItemDialog;
