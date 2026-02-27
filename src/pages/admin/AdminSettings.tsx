import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreditCard, UserCog, Key, FileText, Percent } from "lucide-react";
import AdminBilling from "./AdminBilling";
import AdminProfile from "./AdminProfile";
import AdminStripeIntegration from "./AdminStripeIntegration";
import InvoiceLineItemsSettings from "@/components/admin/InvoiceLineItemsSettings";
import FeeSettings from "@/components/admin/FeeSettings";

const AdminSettings = () => {
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Settings</h1>
      <p className="text-sm text-muted-foreground mb-6">Manage your account, billing, and integrations.</p>

      <Tabs defaultValue="billing" className="w-full">
        <TabsList className="w-full justify-start bg-muted/50 border border-border rounded-sm mb-6">
          <TabsTrigger value="billing" className="flex items-center gap-2 text-sm font-sans">
            <CreditCard className="w-4 h-4" /> Billing
          </TabsTrigger>
          <TabsTrigger value="profile" className="flex items-center gap-2 text-sm font-sans">
            <UserCog className="w-4 h-4" /> Profile
          </TabsTrigger>
          <TabsTrigger value="fees" className="flex items-center gap-2 text-sm font-sans">
            <Percent className="w-4 h-4" /> Fees
          </TabsTrigger>
          <TabsTrigger value="invoices" className="flex items-center gap-2 text-sm font-sans">
            <FileText className="w-4 h-4" /> Invoice Items
          </TabsTrigger>
          <TabsTrigger value="stripe" className="flex items-center gap-2 text-sm font-sans">
            <Key className="w-4 h-4" /> Stripe Integration
          </TabsTrigger>
        </TabsList>
        <TabsContent value="billing">
          <AdminBilling />
        </TabsContent>
        <TabsContent value="profile">
          <AdminProfile />
        </TabsContent>
        <TabsContent value="fees">
          <FeeSettings />
        </TabsContent>
        <TabsContent value="invoices">
          <InvoiceLineItemsSettings />
        </TabsContent>
        <TabsContent value="stripe">
          <AdminStripeIntegration />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminSettings;
