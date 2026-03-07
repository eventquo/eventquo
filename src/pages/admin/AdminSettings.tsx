import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import PaymentTermsSettings from "@/components/admin/PaymentTermsSettings";
import { UserCog, Key, FileText, Percent, Building2, Users, ScrollText, ChevronLeft, Tag, CreditCard, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import AdminProfile from "./AdminProfile";
import AdminStripeIntegration from "./AdminStripeIntegration";
import InvoiceLineItemsSettings from "@/components/admin/InvoiceLineItemsSettings";
import FeeSettings from "@/components/admin/FeeSettings";
import CompanySettings from "@/components/admin/CompanySettings";
import TeamSettings from "@/components/admin/TeamSettings";
import AgreementTemplatesSettings from "@/components/admin/AgreementTemplatesSettings";
import TagSettings from "@/components/admin/TagSettings";
import EventTypeSettings from "@/components/admin/EventTypeSettings";
import UpgradeGate from "@/components/admin/UpgradeGate";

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
  { id: "team", label: "Team", description: "Invite and manage team members", icon: Users, component: TeamSettings },
  { id: "profile", label: "Profile", description: "Your personal account details", icon: UserCog, component: AdminProfile },
  { id: "fees", label: "Fees", description: "Tax rate and management fee percentages", icon: Percent, component: FeeSettings, minTier: "package_two" },
  { id: "invoices", label: "Invoice Items", description: "Default line items for client invoices", icon: FileText, component: InvoiceLineItemsSettings, minTier: "package_two" },
  { id: "stripe", label: "Stripe Integration", description: "Connect and manage your Stripe account", icon: Key, component: AdminStripeIntegration, minTier: "package_two" },
  { id: "agreements", label: "Agreements", description: "Templates for client contracts & agreements", icon: ScrollText, component: AgreementTemplatesSettings },
  { id: "payment_terms", label: "Payment Terms", description: "Define deposit & balance terms for booking links", icon: CreditCard, component: PaymentTermsSettings },
  { id: "tags", label: "Tags", description: "Create and manage tags for contacts & vendors", icon: Tag, component: TagSettings },
  { id: "event_types", label: "Event Types", description: "Categories and colors for your events calendar", icon: Palette, component: EventTypeSettings },
];

const AdminSettings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<string | null>(searchParams.get("section"));

  useEffect(() => {
    const section = searchParams.get("section");
    if (section && sections.some((s) => s.id === section)) {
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

  const active = sections.find((s) => s.id === activeSection);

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
      <div className="max-w-4xl">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => handleSetSection(null)}
          className="mb-4 gap-1.5 text-muted-foreground hover:text-foreground -ml-2"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Settings
        </Button>
        {content}
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Settings</h1>
      <p className="text-sm text-muted-foreground mb-6">Manage your account, billing, and integrations.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {sections.map((section) => (
          <button
            key={section.id}
            onClick={() => handleSetSection(section.id)}
            className="flex items-start gap-4 p-4 rounded-lg border border-border bg-card text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <section.icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{section.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{section.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default AdminSettings;
