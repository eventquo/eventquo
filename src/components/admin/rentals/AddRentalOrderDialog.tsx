import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const AddRentalOrderDialog = ({ open, onOpenChange }: Props) => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [orderNumber, setOrderNumber] = useState("");
  const [clientId, setClientId] = useState<string>("");
  const [tripId, setTripId] = useState<string>("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-list"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, first_name, last_name").order("first_name");
      return data ?? [];
    },
    enabled: open,
  });

  const { data: trips = [] } = useQuery({
    queryKey: ["trips-list"],
    queryFn: async () => {
      const { data } = await supabase.from("trips").select("id, name").order("name");
      return data ?? [];
    },
    enabled: open,
  });

  const create = useMutation({
    mutationFn: async () => {
      const num = orderNumber.trim() || `RO-${Date.now().toString(36).toUpperCase()}`;
      const { error } = await (supabase.from("rental_orders") as any).insert({
        order_number: num,
        client_id: clientId || null,
        trip_id: tripId || null,
        delivery_date: deliveryDate || null,
        pickup_date: pickupDate || null,
        delivery_address: deliveryAddress || null,
        notes: notes || null,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-orders"] });
      toast.success("Order created");
      onOpenChange(false);
      resetForm();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const resetForm = () => {
    setOrderNumber(""); setClientId(""); setTripId("");
    setDeliveryDate(""); setPickupDate(""); setDeliveryAddress(""); setNotes("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>New Rental Order</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Order Number</Label>
            <Input placeholder="Auto-generated if blank" value={orderNumber} onChange={e => setOrderNumber(e.target.value)} />
          </div>
          <div>
            <Label>Client</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Select client (optional)" /></SelectTrigger>
              <SelectContent>
                {clients.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name || ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Event</Label>
            <Select value={tripId} onValueChange={setTripId}>
              <SelectTrigger><SelectValue placeholder="Link to event (optional)" /></SelectTrigger>
              <SelectContent>
                {trips.map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Delivery Date</Label>
              <Input type="datetime-local" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} />
            </div>
            <div>
              <Label>Pickup Date</Label>
              <Input type="datetime-local" value={pickupDate} onChange={e => setPickupDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Delivery Address</Label>
            <Input value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} />
          </div>
          <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create Order"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddRentalOrderDialog;
