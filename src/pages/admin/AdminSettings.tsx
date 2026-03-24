import { useState, useEffect } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { useSearchParams } from "react-router-dom";
import PaymentTermsSettings from "@/components/admin/PaymentTermsSettings";
import { UserCog, Key, FileText, Percent, Building2, Users, ScrollText, ChevronLeft, Tag, CreditCard, Layers, Mail, Receipt, Puzzle, Inbox, GraduationCap, Mails, SlidersHorizontal, Plug, ToggleRight, MessageCircle } from "lucide-react";
import { useLearnProgress } from "@/hooks/useLearnProgress";
import { Button } from "@/components/ui/button";
import AdminProfile from "./AdminProfile";
import AdminBilling from "./AdminBilling";
import AdminStripeIntegration from "./AdminStripeIntegration";
import InvoiceLineItemsSettings from "@/components/admin/InvoiceLineItemsSettings";
import FeeSettings from "@/components/admin/FeeSettings";
import CompanySettings from "@/components/admin/CompanySettings";
import TeamSettings from "@/components/admin/TeamSettings";
import AgreementTemplatesSettings from "@/components/admin/AgreementTemplatesSettings";
import TagSettings from "@/components/admin/TagSettings";
import TypeSettings from "@/components/admin/TypeSettings";
import EmailTemplatesSettings from "@/components/admin/EmailTemplatesSettings";
import AddonsSettings from "@/components/admin/AddonsSettings";
import EmailSyncSettings from "@/components/admin/EmailSyncSettings";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminLearn from "@/pages/admin/AdminLearn";
import BatchesSettings from "@/components/admin/BatchesSettings";
import CustomFieldsSettings from "@/components/admin/CustomFieldsSettings";
import ConnectionsApiSettings from "@/components/admin/ConnectionsApiSettings";
import ModulesSettings from "@/components/admin/ModulesSettings";
import WidgetConfigurator from "@/components/admin/WidgetConfigurator";

interface SettingsSection {
  id: string;
  label: string;
  description: string;
  icon: React.ElementType;
  component: React.ComponentType;
  minTier?: string;
}

const sections: SettingsSection[] = [
  { id: "company", label: "Company", description: "Business name, logo, branding & contact info", icon: Building2, component: CompanySettings, minTier: "package_three" },
  { id: "modules", label: "Modules", description: "Enable or disable features like Events, Vendors & more", icon: ToggleRight, component: ModulesSettings },
  { id: "team", label: "Team", description: "Invite and manage team members", icon: Users, component: TeamSettings },
  { id: "profile", label: "Profile", description: "Your personal account details", icon: UserCog, component: AdminProfile },
  { id: "billing", label: "Billing", description: "Subscription plan, invoices & payment method", icon: Receipt, component: AdminBilling },
  { id: "fees", label: "Fees", description: "Tax rate and management fee percentages", icon: Percent, component: FeeSettings, minTier: "package_two" },
  { id: "invoices", label: "Invoice Items", description: "Default line items for client invoices", icon: FileText, component: InvoiceLineItemsSettings, minTier: "package_two" },
  { id: "stripe", label: "Stripe Integration", description: "Connect and manage your Stripe account", icon: Key, component: AdminStripeIntegration, minTier: "package_two" },
  { id: "agreements", label: "Agreements", description: "Templates for client contracts & agreements", icon: ScrollText, component: AgreementTemplatesSettings },
  { id: "payment_terms", label: "Payment Terms", description: "Define deposit & balance terms for booking links", icon: CreditCard, component: PaymentTermsSettings },
  { id: "tags", label: "Tags", description: "Create and manage tags for contacts & vendors", icon: Tag, component: TagSettings },
  { id: "types", label: "Types & Statuses", description: "Contact pipeline stages and event categories", icon: Layers, component: TypeSettings },
  { id: "email_templates", label: "Email Templates", description: "Reusable email templates with dynamic tokens", icon: Mail, component: EmailTemplatesSettings },
  { id: "email_sync", label: "Email Sync", description: "Connect Gmail or Outlook for 2-way email sync", icon: Inbox, component: EmailSyncSettings, minTier: "package_two" },
  { id: "batches", label: "Batches", description: "Track mass email sends and engagement stats", icon: Mails, component: BatchesSettings },
  { id: "custom_fields", label: "Custom Fields", description: "Define custom data fields for contacts, vendors & events", icon: SlidersHorizontal, component: CustomFieldsSettings },
  { id: "connections", label: "Connections & APIs", description: "Manage Stripe, Twilio, and other integrations", icon: Plug, component: ConnectionsApiSettings },
  { id: "addons", label: "Add-ons", description: "Extend your plan with powerful extra features", icon: Puzzle, component: AddonsSettings },
  { id: "chat_widget", label: "Chat Widget", description: "Configure and get embed code for your website chat", icon: MessageCircle, component: WidgetConfigurator, minTier: "package_three" },
];

const AdminSettings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<string | null>(searchParams.get("section"));
  const learn = useLearnProgress();

  // Build dynamic sections list including Learn when appropriate
  const allSections: SettingsSection[] = learn.showInSettings
    ? [...sections, { id: "learning", label: "Learning", description: "Video tutorials and training modules", icon: GraduationCap, component: AdminLearn }]
    : sections;

  useEffect(() => {
    const section = searchParams.get("section");
    if (section && allSections.some((s) => s.id === section)) {
      setActiveSection(section);
    }
  }, [searchParams]);

  const handleSetSection = (id: string | null) => {
    setActiveSection(id);
    if (id) {
      setSearchParams({ section: id }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const active = allSections.find((s) => s.id === activeSection);

  if (active) {
    const ActiveComponent = active.component;
    const content = active.minTier ? (
      <UpgradeGate minTier={active.minTier} featureName={active.label}>
        <ActiveComponent />
      </UpgradeGate>
    ) : (
      <ActiveComponent />
    );
    return (
      <div className={["learning", "email_templates"].includes(active.id) ? "" : "max-w-4xl"}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => handleSetSection(null)}
          className="mt-4 mb-4 gap-1.5 text-muted-foreground hover:text-foreground -ml-2"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Settings
        </Button>
        {content}
      </div>
    );
  }

  // Group sections by category
  const accountSections = allSections.filter(s => ["company", "modules", "team", "profile", "billing", "connections", "learning"].includes(s.id));
  const billingSections = allSections.filter(s => ["fees", "invoices", "stripe", "payment_terms", "addons"].includes(s.id));
  const contentSections = allSections.filter(s => ["agreements", "email_templates", "email_sync", "batches", "tags", "types", "custom_fields", "chat_widget"].includes(s.id));

  const renderGroup = (title: string, items: SettingsSection[]) => (
    <div>
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">{title}</h2>
      <div className="rounded-lg border border-border bg-card divide-y divide-border">
        {items.map((section) => (
          <button
            key={section.id}
            onClick={() => handleSetSection(section.id)}
            className="flex items-center gap-3.5 w-full px-4 py-3.5 text-left transition-colors hover:bg-accent/50 first:rounded-t-lg last:rounded-b-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <section.icon className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{section.label}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{section.description}</p>
            </div>
            <ChevronLeft className="h-4 w-4 text-muted-foreground/50 rotate-180 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div>
      <AdminPageHeader title="Settings" subtitle="Manage your account, billing, and integrations." />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {renderGroup("Account", accountSections)}
        {renderGroup("Billing & Payments", billingSections)}
        {renderGroup("Content & Customization", contentSections)}
      </div>
    </div>
  );
};

export default AdminSettings;
