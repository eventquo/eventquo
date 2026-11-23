import { invokeTwilio } from "@/lib/invokeTwilio";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, Inbox, Webhook, CheckCircle2, Search, Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";

// Detail components
import AdminStripeIntegration from "@/pages/admin/AdminStripeIntegration";
import TwilioConnectionCard from "./TwilioConnectionCard";
import GoogleDriveConnectionCard from "./GoogleDriveConnectionCard";
import EmailSyncSettings from "./EmailSyncSettings";
import WebhookApiSettings from "./WebhookApiSettings";
import SquareIntegration from "./SquareIntegration";
import HelcimIntegration from "./HelcimIntegration";
import DropboxConnectionCard from "./DropboxConnectionCard";
import FacebookIntegration from "./FacebookIntegration";
import InstagramIntegration from "./InstagramIntegration";
import WhatsAppIntegration from "./WhatsAppIntegration";
import CalendarSyncIntegration from "./CalendarSyncIntegration";
import XeroIntegration from "./XeroIntegration";

// Company logos
import stripeLogo from "@/assets/logos/stripe-logo.png";
import squareLogo from "@/assets/logos/square-logo.png";
import helcimLogo from "@/assets/logos/helcim-logo.png";
import twilioLogo from "@/assets/logos/twilio-logo.png";
import googleDriveLogo from "@/assets/logos/google-drive-logo.png";
import dropboxLogo from "@/assets/logos/dropbox-logo.png";
import icloudLogo from "@/assets/logos/icloud-logo.png";
import facebookLogo from "@/assets/logos/facebook-messenger-logo.png";
import instagramLogo from "@/assets/logos/instagram-logo.png";
import whatsappLogo from "@/assets/logos/whatsapp-logo.png";
import xeroLogo from "@/assets/logos/xero-logo.png";

interface IntegrationDef {
  id: string;
  name: string;
  description: string;
  icon?: React.ElementType;
  logo?: string;
  category: "payments" | "accounting" | "communication" | "storage" | "developer";
  component: React.ComponentType;
}

const integrations: IntegrationDef[] = [
  {
    id: "stripe",
    name: "Stripe",
    description: "Collect payments, send invoices & manage subscriptions",
    logo: stripeLogo,
    category: "payments",
    component: AdminStripeIntegration,
  },
  {
    id: "square",
    name: "Square",
    description: "Accept payments via Square's payment platform",
    logo: squareLogo,
    category: "payments",
    component: SquareIntegration,
  },
  {
    id: "helcim",
    name: "Helcim",
    description: "Canadian-focused payment processing for cards",
    logo: helcimLogo,
    category: "payments",
    component: HelcimIntegration,
  },
  {
    id: "xero",
    name: "Xero",
    description: "Two-way sync of invoices, payments, clients & expenses",
    logo: xeroLogo,
    category: "accounting",
    component: XeroIntegration,
  },
  {
    id: "twilio",
    name: "Twilio",
    description: "Messaging, voice calls & browser calling",
    logo: twilioLogo,
    category: "communication",
    component: TwilioConnectionCard,
  },
  {
    id: "email_sync",
    name: "Email Sync",
    description: "Connect Gmail or Outlook for two-way email sync",
    icon: Inbox,
    category: "communication",
    component: EmailSyncSettings,
  },
  {
    id: "facebook_dm",
    name: "Facebook Messenger",
    description: "Read & respond to Facebook DMs in Conversations",
    logo: facebookLogo,
    category: "communication",
    component: FacebookIntegration,
  },
  {
    id: "instagram_dm",
    name: "Instagram DMs",
    description: "Read & respond to Instagram DMs in Conversations",
    logo: instagramLogo,
    category: "communication",
    component: InstagramIntegration,
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    description: "Read & respond to WhatsApp messages in Conversations",
    logo: whatsappLogo,
    category: "communication",
    component: WhatsAppIntegration,
  },
  {
    id: "google_drive",
    name: "Google Drive",
    description: "Photo galleries from your Drive folders for clients",
    logo: googleDriveLogo,
    category: "storage",
    component: GoogleDriveConnectionCard,
  },
  {
    id: "dropbox",
    name: "Dropbox",
    description: "Photo galleries from your Dropbox folders for clients",
    logo: dropboxLogo,
    category: "storage",
    component: DropboxConnectionCard,
  },
  {
    id: "calendar_sync",
    name: "Calendar Sync",
    description: "Sync Google & Outlook calendars for availability",
    icon: Calendar,
    category: "communication",
    component: CalendarSyncIntegration,
  },
  {
    id: "webhooks",
    name: "Webhooks & API",
    description: "Create leads from external services via API",
    icon: Webhook,
    category: "developer",
    component: WebhookApiSettings,
  },
];
const categoryConfig = {
  payments: { label: "Payments", color: "hsl(142 71% 45%)" },
  accounting: { label: "Accounting", color: "hsl(199 89% 48%)" },
  communication: { label: "Communication", color: "hsl(25 95% 53%)" },
  storage: { label: "Storage", color: "hsl(262 83% 58%)" },
  developer: { label: "Developer", color: "hsl(var(--primary))" },
} as const;

const ConnectionsApiSettings = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statuses, setStatuses] = useState<Record<string, boolean>>({});

  // Check connection statuses on mount
  useEffect(() => {
    if (!orgId || !user) return;
    checkStatuses();
  }, [orgId, user]);

  const checkStatuses = async () => {
    const s: Record<string, boolean> = {};

    // Stripe
    try {
      const { data } = await supabase.functions.invoke("manage-stripe-key", {
        body: { action: "check" },
      });
      s.stripe = data?.has_key && data?.is_valid;
    } catch { s.stripe = false; }

    // Square
    try {
      const { data } = await supabase.functions.invoke("manage-payment-key", {
        body: { action: "check", provider: "square" },
      });
      s.square = data?.has_key && data?.is_valid;
    } catch { s.square = false; }

    // Helcim
    try {
      const { data } = await supabase.functions.invoke("manage-payment-key", {
        body: { action: "check", provider: "helcim" },
      });
      s.helcim = data?.has_key && data?.is_valid;
    } catch { s.helcim = false; }

    // Xero
    try {
      const { data } = await supabase.functions.invoke("xero-manage", {
        body: { action: "status" },
      });
      s.xero = !!data?.connected;
    } catch { s.xero = false; }

    // Twilio
    try {
      const { data } = await invokeTwilio("manage-twilio-connection", {
        body: { action: "check" },
      });
      s.twilio = data?.connected || false;
    } catch { s.twilio = false; }

    // Google Drive
    try {
      const { data } = await supabase
        .from("google_drive_connections")
        .select("id")
        .eq("org_id", orgId!)
        .maybeSingle();
      s.google_drive = !!data;
    } catch { s.google_drive = false; }

    // Email Sync
    try {
      const { data } = await supabase
        .from("connected_email_accounts")
        .select("id")
        .eq("user_id", user!.id)
        .eq("is_active", true)
        .limit(1);
      s.email_sync = (data?.length ?? 0) > 0;
    } catch { s.email_sync = false; }

    // Facebook DM
    try {
      const { data } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "check", platform: "facebook" },
      });
      s.facebook_dm = data?.connected || false;
    } catch { s.facebook_dm = false; }

    // Instagram DM
    try {
      const { data } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "check", platform: "instagram" },
      });
      s.instagram_dm = data?.connected || false;
    } catch { s.instagram_dm = false; }

    // WhatsApp
    try {
      const { data } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "check", platform: "whatsapp" },
      });
      s.whatsapp = data?.connected || false;
    } catch { s.whatsapp = false; }

    // Webhooks
    s.webhooks = false;

    // Calendar Sync
    try {
      const { data } = await supabase
        .from("calendar_connections")
        .select("id")
        .eq("org_id", orgId!)
        .eq("user_id", user!.id)
        .eq("is_active", true)
        .limit(1);
      s.calendar_sync = (data?.length ?? 0) > 0;
    } catch { s.calendar_sync = false; }

    setStatuses(s);
  };

  const active = integrations.find((i) => i.id === activeId);

  if (active) {
    const ActiveComponent = active.component;
    return (
      <div className="max-w-4xl">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setActiveId(null)}
          className="mb-4 gap-1.5 text-muted-foreground hover:text-foreground -ml-2"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Integrations
        </Button>
        <ActiveComponent />
      </div>
    );
  }

  const filtered = integrations.filter(
    (i) =>
      !search ||
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      i.description.toLowerCase().includes(search.toLowerCase())
  );

  const categories = (["payments", "accounting", "communication", "storage", "developer"] as const).filter(
    (cat) => filtered.some((i) => i.category === cat)
  );

  return (
    <div>
      <h1 className="text-xl font-semibold text-foreground mb-1">Integrations</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Connect third-party services to power payments, communication, and automations.
      </p>

      {/* Search */}
      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search integrations…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 h-9 text-sm"
        />
      </div>

      {categories.map((cat) => {
        const cfg = categoryConfig[cat];
        const items = filtered.filter((i) => i.category === cat);
        if (items.length === 0) return null;

        return (
          <div key={cat} className="mb-6">
            <h2
              className="text-xs font-semibold uppercase tracking-wider mb-3"
              style={{ color: cfg.color }}
            >
              {cfg.label}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((integration) => {
                const connected = statuses[integration.id];
                return (
                  <button
                    key={integration.id}
                    onClick={() => setActiveId(integration.id)}
                    className={cn(
                      "group relative flex flex-col items-start w-full rounded-xl border bg-card p-4 text-left transition-all duration-200",
                      "hover:shadow-md hover:border-border hover:-translate-y-0.5",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      connected
                        ? "border-green-500/30 dark:border-green-500/20"
                        : "border-border/60"
                    )}
                  >
                    <div className="flex items-center gap-3 w-full mb-2">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: `${cfg.color}15` }}
                      >
                        {integration.logo ? (
                          <img
                            src={integration.logo}
                            alt={integration.name}
                            className="h-10 w-10 object-contain"
                            loading="lazy"
                          />
                        ) : integration.icon ? (
                          <integration.icon
                            className="h-5 w-5"
                            style={{ color: cfg.color }}
                          />
                        ) : null}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground leading-tight">
                          {integration.name}
                        </p>
                      </div>
                      {connected && (
                        <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {integration.description}
                    </p>
                    {connected && (
                      <span className="mt-2 text-[10px] font-medium text-green-600 dark:text-green-400">
                        Connected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {filtered.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <p className="text-sm">No integrations match "{search}"</p>
        </div>
      )}
    </div>
  );
};

export default ConnectionsApiSettings;
