import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, UserPlus, Pencil, Trash, Save, X, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useState } from "react";
import AddRentalLineItemDialog from "@/components/admin/rentals/AddRentalLineItemDialog";
import EditRentalLineItemDialog from "@/components/admin/rentals/EditRentalLineItemDialog";
import AddRentalStaffDialog from "@/components/admin/rentals/AddRentalStaffDialog";
import GenerateRentalInvoiceButton from "@/components/admin/rentals/GenerateRentalInvoiceButton";
import SendRentalOrderDialog from "@/components/admin/rentals/SendRentalOrderDialog";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  confirmed: "bg-blue-100 text-blue-800",
  delivered: "bg-amber-100 text-amber-800",
  returned: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-destructive/10 text-destructive",
};

const AdminRentalOrderDetail = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showAddItem, setShowAddItem] = useState(false);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showSendOrder, setShowSendOrder] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [editClientId, setEditClientId] = useState("");
  const [editDeliveryDate, setEditDeliveryDate] = useState("");
  const [editPickupDate, setEditPickupDate] = useState("");
  const [editDeliveryAddress, setEditDeliveryAddress] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const { data: order, isLoading } = useQuery({
    queryKey: ["rental-order", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_orders")
        .select("*, client:clients(first_name, last_name, email), trip:trips(name)")
        .eq("id", orderId!)
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!orderId,
  });

  const { data: lineItems = [] } = useQuery({
    queryKey: ["rental-order-items", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_order_items")
        .select("*, inventory_item:rental_inventory(name, sku)")
        .eq("order_id", orderId!);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!orderId,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["rental-payments", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_payments")
        .select("*")
        .eq("order_id", orderId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!orderId,
  });

  const { data: staffAssignments = [] } = useQuery({
    queryKey: ["rental-staff", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_staff_assignments")
        .select("*")
        .eq("order_id", orderId!);
      if (error) throw error;
      if (!data?.length) return [];
      // Fetch profile names for assigned staff
      const userIds = data.map((sa: any) => sa.user_id);
      const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", userIds);
      return data.map((sa: any) => ({
        ...sa,
        staff_name: profiles?.find((p: any) => p.id === sa.user_id)?.full_name || "Unknown",
      }));
    },
    enabled: !!orderId,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-list"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, first_name, last_name").order("first_name").limit(10000);
      return data ?? [];
    },
  });

  const deleteItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from("rental_order_items").delete().eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-order-items", orderId] });
      toast.success("Line item removed");
    },
  });

  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase.from("rental_orders").update({ status }).eq("id", orderId!);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-order", orderId] });
      toast.success("Status updated");
    },
  });

  const updateDetails = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("rental_orders").update({
        client_id: editClientId || null,
        delivery_date: editDeliveryDate || null,
        pickup_date: editPickupDate || null,
        delivery_address: editDeliveryAddress || null,
        notes: editNotes || null,
      }).eq("id", orderId!);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-order", orderId] });
      toast.success("Order details updated");
      setEditingDetails(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteOrder = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("rental_orders").delete().eq("id", orderId!);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Order deleted");
      navigate("/admin/rentals");
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) return <div className="space-y-4">{[1,2,3].map(i => <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />)}</div>;
  if (!order) return <div className="text-center py-12 text-muted-foreground">Order not found</div>;

  const clientName = order.client ? `${order.client.first_name} ${order.client.last_name || ""}`.trim() : "No client";
  const subtotal = lineItems.reduce((s: number, li: any) => s + Number(li.subtotal || 0), 0);

  const startEditing = () => {
    setEditClientId(order.client_id || "");
    setEditDeliveryDate(order.delivery_date ? order.delivery_date.slice(0, 16) : "");
    setEditPickupDate(order.pickup_date ? order.pickup_date.slice(0, 16) : "");
    setEditDeliveryAddress(order.delivery_address || "");
    setEditNotes(order.notes || "");
    setEditingDetails(true);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader title={`Order ${order.order_number}`} subtitle={clientName} backTo="/admin/rentals" backLabel="Rentals">
        <Badge className={STATUS_COLORS[order.status] || ""}>{order.status}</Badge>
        {lineItems.length > 0 && order.client_id && (
          <Button size="sm" variant="outline" onClick={() => setShowSendOrder(true)}>
            <Send className="w-3.5 h-3.5 mr-1" /> Send to Client
          </Button>
        )}
        {order.status === "draft" && <Button size="sm" onClick={() => updateStatus.mutate("confirmed")}>Confirm</Button>}
        {order.status === "confirmed" && <Button size="sm" onClick={() => updateStatus.mutate("delivered")}>Mark Delivered</Button>}
        {order.status === "delivered" && <Button size="sm" onClick={() => updateStatus.mutate("returned")}>Mark Returned</Button>}
        {order.status !== "cancelled" && order.status !== "returned" && (
          <Button size="sm" variant="outline" onClick={() => updateStatus.mutate("cancelled")}>Cancel</Button>
        )}
        {order.status === "cancelled" && (
          <Button size="sm" onClick={() => updateStatus.mutate("draft")}>Reopen</Button>
        )}
        {(order.status === "draft" || order.status === "cancelled") && (
          <Button size="sm" variant="destructive" onClick={() => { if (confirm("Delete this order permanently?")) deleteOrder.mutate(); }}>
            <Trash className="w-3.5 h-3.5 mr-1" /> Delete
          </Button>
        )}
      </AdminPageHeader>

      {/* Line Items */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Line Items</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setShowAddItem(true)}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Add
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineItems.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No items yet</TableCell></TableRow>
              ) : lineItems.map((li: any) => (
                <TableRow key={li.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setEditingItem(li)}>
                  <TableCell className="font-medium">{li.inventory_item?.name || "Unknown"}</TableCell>
                  <TableCell className="text-right">{li.quantity}</TableCell>
                  <TableCell className="text-right">${Number(li.rate).toFixed(2)}/{li.rate_type}</TableCell>
                  <TableCell className="text-right">${Number(li.subtotal).toFixed(2)}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); setEditingItem(li); }}>
                        <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); deleteItem.mutate(li.id); }}>
                        <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {lineItems.length > 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-right font-semibold">Total</TableCell>
                  <TableCell className="text-right font-semibold">${subtotal.toFixed(2)}</TableCell>
                  <TableCell />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payments */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Payments</CardTitle>
          <GenerateRentalInvoiceButton
            orderId={orderId!}
            clientId={order.client_id}
            tripId={order.trip_id}
            total={subtotal}
          />
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded</p>
          ) : (
            <div className="space-y-2">
              {payments.map((p: any) => (
                <div key={p.id} className="flex justify-between text-sm">
                  <span>${Number(p.amount).toFixed(2)} — {p.method}</span>
                  <Badge variant="outline">{p.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Staff Assignments */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Staff Assignments</CardTitle>
          <Button size="sm" variant="outline" onClick={() => setShowAddStaff(true)}>
            <UserPlus className="w-3.5 h-3.5 mr-1" /> Assign
          </Button>
        </CardHeader>
        <CardContent>
          {staffAssignments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No staff assigned</p>
          ) : (
            <div className="space-y-3">
              {staffAssignments.map((sa: any) => (
                <div key={sa.id} className="flex items-center justify-between text-sm border-b border-border pb-2 last:border-0 last:pb-0">
                  <div>
                    <span className="font-medium">{sa.staff_name}</span>
                    <Badge variant="outline" className="ml-2">{sa.role}</Badge>
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {sa.scheduled_start
                      ? `${new Date(sa.scheduled_start).toLocaleString()} → ${sa.scheduled_end ? new Date(sa.scheduled_end).toLocaleString() : "TBD"}`
                      : "No schedule set"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order details */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Details</CardTitle>
          {!editingDetails ? (
            <Button size="sm" variant="outline" onClick={startEditing}>
              <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button size="sm" onClick={() => updateDetails.mutate()} disabled={updateDetails.isPending}>
                <Save className="w-3.5 h-3.5 mr-1" /> Save
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditingDetails(false)}>
                <X className="w-3.5 h-3.5 mr-1" /> Cancel
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {editingDetails ? (
            <div className="space-y-4">
              <div>
                <Label>Client</Label>
                <Select value={editClientId} onValueChange={setEditClientId}>
                  <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                  <SelectContent>
                    {clients.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name || ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Delivery Date</Label>
                  <Input type="datetime-local" value={editDeliveryDate} onChange={e => setEditDeliveryDate(e.target.value)} />
                </div>
                <div>
                  <Label>Pickup Date</Label>
                  <Input type="datetime-local" value={editPickupDate} onChange={e => setEditPickupDate(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>Delivery Address</Label>
                <Input value={editDeliveryAddress} onChange={e => setEditDeliveryAddress(e.target.value)} />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea value={editNotes} onChange={e => setEditNotes(e.target.value)} rows={2} />
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <div><span className="text-muted-foreground">Client:</span> {clientName}</div>
              {order.trip?.name && <div><span className="text-muted-foreground">Event:</span> {order.trip.name}</div>}
              {order.delivery_date && <div><span className="text-muted-foreground">Delivery:</span> {new Date(order.delivery_date).toLocaleString()}</div>}
              {order.pickup_date && <div><span className="text-muted-foreground">Pickup:</span> {new Date(order.pickup_date).toLocaleString()}</div>}
              {order.delivery_address && <div><span className="text-muted-foreground">Address:</span> {order.delivery_address}</div>}
              {order.notes && <div><span className="text-muted-foreground">Notes:</span> {order.notes}</div>}
            </div>
          )}
        </CardContent>
      </Card>

      <AddRentalLineItemDialog
        open={showAddItem}
        onOpenChange={setShowAddItem}
        orderId={orderId!}
      />
      <EditRentalLineItemDialog
        open={!!editingItem}
        onOpenChange={(open) => { if (!open) setEditingItem(null); }}
        orderId={orderId!}
        item={editingItem}
      />
      <AddRentalStaffDialog
        open={showAddStaff}
        onOpenChange={setShowAddStaff}
        orderId={orderId!}
      />
      <SendRentalOrderDialog
        open={showSendOrder}
        onOpenChange={setShowSendOrder}
        orderId={orderId!}
        clientEmail={order?.client?.email}
      />
    </div>
  );
};

export default AdminRentalOrderDetail;
