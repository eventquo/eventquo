import { useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import RentalInventoryTab from "@/components/admin/rentals/RentalInventoryTab";
import RentalOrdersTab from "@/components/admin/rentals/RentalOrdersTab";
import RentalCalendarTab from "@/components/admin/rentals/RentalCalendarTab";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

const AdminRentals = () => {
  const [tab, setTab] = useState("orders");
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <AdminPageHeader title="Rentals" subtitle="Manage equipment inventory, orders & scheduling." />
        {tab === "orders" && (
          <Button size="sm" onClick={() => setShowAddOrder(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> New Order
          </Button>
        )}
        {tab === "inventory" && (
          <Button size="sm" onClick={() => setShowAddItem(true)}>
            <Plus className="w-4 h-4 mr-1.5" /> Add Item
          </Button>
        )}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
        </TabsList>

        <TabsContent value="orders">
          <RentalOrdersTab showAdd={showAddOrder} onCloseAdd={() => setShowAddOrder(false)} />
        </TabsContent>
        <TabsContent value="inventory">
          <RentalInventoryTab showAdd={showAddItem} onCloseAdd={() => setShowAddItem(false)} />
        </TabsContent>
        <TabsContent value="calendar">
          <RentalCalendarTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminRentals;
