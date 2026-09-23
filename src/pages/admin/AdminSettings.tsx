import { useState, useEffect } from "react";
import { useOrgPersona } from "@/hooks/useOrgPersona";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { useSearchParams } from "react-router-dom";
import BillingTaxesSettings from "@/components/admin/BillingTaxesSettings";
import { Input } from "@/components/ui/input";
import {
  UserCog, Key, FileText, Percent, Building2, Users, ScrollText,
  ChevronLeft, ChevronRight, Tag, Layers, Mail, Receipt,
  Puzzle, GraduationCap, Mails, SlidersHorizontal, Plug,
  ToggleRight, MessageCircle, Shield, Wallet, Workflow, Radio, BellRing, ClipboardList, Tv, Search
} from "lucide-react";
import { useLearnProgress } from "@/hooks/useLearnProgress";
import { Button } from "@/components/ui/button";
import AdminProfile from "./AdminProfile";
import AdminBilling from "./AdminBilling";
import AdminStripeIntegration from "./AdminStripeIntegration";
import InvoiceLineItemsSettings from "@/components/admin/InvoiceLineItemsSettings";

import CompanySettings from "@/components/admin/CompanySettings";
import TeamSettings from "@/components/admin/TeamSettings";
import AgreementTemplatesSettings from "@/components/admin/AgreementTemplatesSettings";
import TagSettings from "@/components/admin/TagSettings";
import TypeSettings from "@/components/admin/TypeSettings";
import EmailTemplatesSettings from "@/components/admin/EmailTemplatesSettings";
import SystemEmailSettings from "@/components/admin/SystemEmailSettings";
import AddonsSettings from "@/components/admin/AddonsSettings";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminLearn from "@/pages/admin/AdminLearn";
import BatchesSettings from "@/components/admin/BatchesSettings";
import CustomFieldsSettings from "@/components/admin/CustomFieldsSettings";
import ConnectionsApiSettings from "@/components/admin/ConnectionsApiSettings";
import ModulesSettings from "@/components/admin/ModulesSettings";
import WidgetConfigurator from "@/components/admin/WidgetConfigurator";
import AlertSettings from "@/components/admin/AlertSettings";
import TaskTemplatesSettings from "@/components/admin/TaskTemplatesSettings";
import PersonaSettings from "@/components/admin/PersonaSettings";
import TVDashboardSettings from "@/components/admin/TVDashboardSettings";
import ItineraryDesignsSettings from "@/components/admin/ItineraryDesignsSettings";
import BudgetReportDesignsSettings from "@/components/admin/BudgetReportDesignsSettings";

interface SettingsSection {
  id: string;
  label: string;
  description: string;
  icon: React.ElementType;
  component: React.ComponentType;
  minTier?: string;
  pillar: "identity" | "financials" | "workflow" | "communications";
}

const sections: SettingsSection[] = [
  // Identity & Access
  { id: "persona", label: "QuoModes", description: "Configure your app experience for your business type", icon: Puzzle, component: PersonaSettings, pillar: "identity" },
  { id: "company", label: "Company Profile", description: "Business name, logo, branding & public contact info", icon: Building2, component: CompanySettings, minTier: "package_three", pillar: "identity" },
  { id: "profile", label: "My Account", description: "Your personal login details and preferences", icon: UserCog, component: AdminProfile, pillar: "identity" },
  { id: "team", label: "Team Members", description: "Invite, manage, and assign roles to your team", icon: Users, component: TeamSettings, pillar: "identity" },
  
  { id: "alerts", label: "Email Alerts", description: "Configure instant or daily email alerts per action", icon: BellRing, component: AlertSettings, pillar: "communications" },

  // Financials
  { id: "billing", label: "Plan & Billing", description: "Subscription tier, invoices & payment method", icon: Receipt, component: AdminBilling, pillar: "financials" },
  { id: "billing_taxes", label: "Taxes, Fees & Schedules", description: "Tax rates, management fees & payment schedules", icon: Percent, component: BillingTaxesSettings, minTier: "package_two", pillar: "financials" },
  { id: "invoices", label: "Invoice Line Items", description: "Default products and services on client invoices", icon: FileText, component: InvoiceLineItemsSettings, minTier: "package_two", pillar: "financials" },
  

  // Workflow Architect
  { id: "types", label: "Types & Statuses", description: "Contact stages, event categories & pipeline config", icon: Layers, component: TypeSettings, pillar: "workflow" },
  { id: "tags", label: "Tags", description: "Organize contacts and companies with color-coded labels", icon: Tag, component: TagSettings, pillar: "workflow" },
  { id: "custom_fields", label: "Custom Fields", description: "Add custom data points to contacts, companies & events", icon: SlidersHorizontal, component: CustomFieldsSettings, pillar: "workflow" },
  { id: "agreements", label: "Agreement Templates", description: "Reusable contract templates for booking flows", icon: ScrollText, component: AgreementTemplatesSettings, pillar: "workflow" },
  { id: "task_templates", label: "Task Templates", description: "Reusable event task checklists with role-based assignments", icon: ClipboardList, component: TaskTemplatesSettings, pillar: "workflow" },
  { id: "itinerary_designs", label: "Itinerary PDF Designs", description: "Drag-and-drop layouts for downloadable itinerary PDFs", icon: FileText, component: ItineraryDesignsSettings, pillar: "workflow" },
  { id: "budget_designs", label: "Budget Report PDF Designs", description: "Drag-and-drop layouts for downloadable budget report PDFs", icon: FileText, component: BudgetReportDesignsSettings, pillar: "workflow" },
  { id: "tv_dashboard", label: "TV Dashboard", description: "Display goal progress on a TV using your saved filters", icon: Tv, component: TVDashboardSettings, pillar: "workflow" },

  // Communications
  { id: "email_templates", label: "Message Templates", description: "Design reusable email, message & social templates.", icon: Mail, component: EmailTemplatesSettings, pillar: "communications" },
  { id: "system_emails", label: "System Emails", description: "Customize automated emails sent to clients, companies & team", icon: Mails, component: SystemEmailSettings, pillar: "communications" },
  { id: "batches", label: "Email Batches", description: "Track mass email sends and engagement analytics", icon: Mails, component: BatchesSettings, pillar: "communications" },
  { id: "chat_widget", label: "Chat Widget", description: "Configure and embed live chat on your website", icon: MessageCircle, component: WidgetConfigurator, minTier: "package_three", pillar: "communications" },
  { id: "connections", label: "Integrations", description: "Stripe, Twilio, Email Sync, Google Drive & webhooks", icon: Plug, component: ConnectionsApiSettings, pillar: "communications" },
];

const pillarConfig = {
  identity: { title: "Identity & Access", subtitle: "Who you are and who has access", icon: Shield, color: "hsl(var(--primary))" },
  financials: { title: "Financials", subtitle: "How you get paid and manage costs", icon: Wallet, color: "hsl(142 71% 45%)" },
  workflow: { title: "Workflow Architect", subtitle: "How your system is configured", icon: Workflow, color: "hsl(262 83% 58%)" },
  communications: { title: "Communications", subtitle: "How you interact and sync data", icon: Radio, color: "hsl(25 95% 53%)" },
} as const;

const AdminSettings = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<string | null>(searchParams.get("section"));
  const [searchQuery, setSearchQuery] = useState("");
  const learn = useLearnProgress();
  const { config } = useOrgPersona();
  const isParadigm = config.presetName === "Paradigm";

  const HIDDEN_SECTION_IDS = isParadigm ? ["persona", "billing"] : [];

  const allSections: SettingsSection[] = (learn.showInSettings
    ? [...sections, { id: "learning", label: "Learning Center", description: "Video tutorials, guides & training modules", icon: GraduationCap, component: AdminLearn, pillar: "identity" as const }]
    : sections
  ).filter(s => !HIDDEN_SECTION_IDS.includes(s.id));

  const filteredSections = searchQuery.trim()
    ? allSections.filter((s) => {
        const q = searchQuery.toLowerCase();
        return (
          s.label.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      })
    : allSections;

  useEffect(() => {
    const section = searchParams.get("section");
    if (section && allSections.some((s) => s.id === section)) {
      setActiveSection(section);
    } else {
      setActiveSection(null);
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
      <>
        <AdminPageHeader
          title={active.label}
          subtitle={active.description}
          icon={active.icon as React.ComponentType<React.SVGProps<SVGSVGElement>>}
          backTo="/admin/settings"
          backLabel="Back to Settings"
        />
        <div className={["learning", "email_templates", "persona", "invoices", "task_templates", "agreements"].includes(active.id) ? "" : "max-w-4xl"}>
          {content}
        </div>
      </>
    );
  }

  const pillars = (["identity", "financials", "workflow", "communications"] as const).map((key) => ({
    ...pillarConfig[key],
    key,
    items: filteredSections.filter((s) => s.pillar === key),
  })).filter((pillar) => pillar.items.length > 0);

  return (
    <div>
      <AdminPageHeader title="Settings" subtitle="Manage your business infrastructure in one place." />

      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            type="text"
            placeholder="Search settings (e.g. Integrations, Taxes...)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <div className="flex flex-col gap-8">
        {pillars.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-sm">No settings match "{searchQuery}"</p>
          </div>
        )}
        {pillars.map((pillar) => (
          <div key={pillar.key} className="flex flex-col gap-3">
            {/* Pillar header */}
            <div className="flex items-center gap-2.5 px-1">
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${pillar.color}`, opacity: 0.12 }}
              >
                <pillar.icon className="h-3.5 w-3.5" style={{ color: pillar.color }} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground leading-tight">{pillar.title}</h2>
                <p className="text-[11px] text-muted-foreground leading-tight">{pillar.subtitle}</p>
              </div>
            </div>

            {/* Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {pillar.items.map((section) => (
                <button
                  key={section.id}
                  onClick={() => handleSetSection(section.id)}
                  className="group relative flex items-start gap-3 w-full rounded-xl border border-border/60 bg-card p-3.5 text-left transition-all duration-200 hover:shadow-md hover:border-border hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors"
                    style={{ backgroundColor: `${pillar.color}15` }}
                  >
                    <section.icon className="h-[17px] w-[17px]" style={{ color: pillar.color }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-foreground leading-snug">{section.label}</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">{section.description}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/30 shrink-0 mt-0.5 transition-all group-hover:text-muted-foreground/70 group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminSettings;
