import { useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import RentalInventoryTab from "@/components/admin/rentals/RentalInventoryTab";
import RentalOrdersTab from "@/components/admin/rentals/RentalOrdersTab";
import RentalCalendarTab from "@/components/admin/rentals/RentalCalendarTab";
import { Button } from "@/components/ui/button";
import { Plus, ClipboardList, Warehouse, CalendarDays } from "lucide-react";

const AdminRentals = () => {
  const [tab, setTab] = useState("orders");
  const [showAddOrder, setShowAddOrder] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);

  const tabs = (
    <TabsList>
      <TabsTrigger value="orders"><ClipboardList className="w-3.5 h-3.5 mr-1.5" />Orders</TabsTrigger>
      <TabsTrigger value="inventory"><Warehouse className="w-3.5 h-3.5 mr-1.5" />Inventory</TabsTrigger>
      <TabsTrigger value="calendar"><CalendarDays className="w-3.5 h-3.5 mr-1.5" />Calendar</TabsTrigger>
    </TabsList>
  );

  return (
    <div>
      <Tabs value={tab} onValueChange={setTab}>
        <AdminPageHeader title="Your Rentals List" icon={Warehouse} tabs={tabs}>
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
        </AdminPageHeader>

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
