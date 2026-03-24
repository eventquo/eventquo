import { useState, useEffect } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExternalLink, Loader2, Instagram, Facebook, Linkedin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { format } from "date-fns";

// X/Twitter icon (not in lucide)
const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

interface SocialDmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: "instagram" | "facebook" | "x" | "linkedin";
  handle: string;
  clientId: string;
  clientName: string;
  userId: string;
  onNoteSaved?: () => void;
}

const PLATFORM_CONFIG = {
  instagram: {
    label: "Instagram",
    icon: Instagram,
    color: "#E1306C",
    profileUrl: (handle: string) => `https://instagram.com/${handle.replace("@", "")}`,
  },
  facebook: {
    label: "Facebook",
    icon: Facebook,
    color: "#1877F2",
    profileUrl: (handle: string) => `https://facebook.com/${handle}`,
  },
  x: {
    label: "X",
    icon: XIcon,
    color: "#000000",
    profileUrl: (handle: string) => `https://x.com/${handle.replace("@", "")}`,
  },
  linkedin: {
    label: "LinkedIn",
    icon: Linkedin,
    color: "#0A66C2",
    profileUrl: (handle: string) => `https://www.linkedin.com/in/${handle}`,
  },
};

// Channel mapping: platform → message_templates.channel value
const PLATFORM_CHANNEL: Record<string, string> = {
  instagram: "social",
  facebook: "social",
  x: "social",
  linkedin: "social",
};

interface ClientData {
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  notes: string | null;
}

const replaceTokens = (text: string, client: ClientData): string => {
  return text
    .replace(/\{\{(client_)?first_name\}\}/gi, client.first_name || "")
    .replace(/\{\{(client_)?last_name\}\}/gi, client.last_name || "")
    .replace(/\{\{(client_)?email\}\}/gi, client.email || "")
    .replace(/\{\{(client_)?phone\}\}/gi, client.phone || "")
    .replace(/\{\{(client_)?company_name\}\}/gi, client.company_name || "")
    .replace(/\{\{(client_)?notes\}\}/gi, client.notes || "")
    .replace(/\{\{today_date\}\}/gi, format(new Date(), "MMMM d, yyyy"));
};

const SocialDmDialog = ({ open, onOpenChange, platform, handle, clientId, clientName, userId, onNoteSaved }: SocialDmDialogProps) => {
  const { orgId } = useOrgId();
  const config = PLATFORM_CONFIG[platform];
  const Icon = config.icon;

  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [clientData, setClientData] = useState<ClientData | null>(null);

  // Templates
  interface MsgTemplate { id: string; name: string; body: string; }
  const [templates, setTemplates] = useState<MsgTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");

  useEffect(() => {
    if (open && orgId) {
      // Fetch only social/sms templates (exclude email)
      const channel = PLATFORM_CHANNEL[platform] || "social";
      supabase
        .from("message_templates" as any)
        .select("id, name, body, channel")
        .eq("org_id", orgId)
        .eq("channel", channel)
        .order("name")
        .then(({ data }: any) => setTemplates((data as MsgTemplate[]) || []));
    }
  }, [open, orgId, platform]);

  // Fetch client data for token replacement
  useEffect(() => {
    if (open && clientId) {
      supabase
        .from("clients")
        .select("first_name, last_name, email, phone, company_name, notes")
        .eq("id", clientId)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setClientData(data as ClientData);
        });
    }
  }, [open, clientId]);

  const applyTemplate = (templateId: string) => {
    const tmpl = templates.find((t) => t.id === templateId);
    if (tmpl) {
      // Strip HTML tags for plain text DM
      let plain = tmpl.body.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
      // Replace tokens with client data
      if (clientData) {
        plain = replaceTokens(plain, clientData);
      }
      setBody(plain);
    }
    setSelectedTemplate(templateId);
  };

  const handleSendAndOpen = async () => {
    setSending(true);
    // Log as a DM note on the contact
    await supabase.from("client_comments").insert({
      client_id: clientId,
      user_id: userId,
      content: body.trim() || `Sent a DM via ${config.label}`,
      comm_type: "other" as any,
      subject: `${config.label} DM to @${handle.replace("@", "")}`,
    } as any);
    setSending(false);

    // Copy message to clipboard
    if (body.trim()) {
      await navigator.clipboard.writeText(body.trim());
      toast.success("Message copied to clipboard — paste it in the DM window");
    } else {
      toast.success(`DM logged to ${clientName}'s timeline`);
    }

    // Open the profile page (DM deep links are unreliable)
    window.open(config.profileUrl(handle), "_blank");

    onNoteSaved?.();
    onOpenChange(false);
    setBody("");
    setSelectedTemplate("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <Icon className="w-5 h-5" style={{ color: config.color }} />
            DM via {config.label}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>To:</span>
            <a
              href={config.profileUrl(handle)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-foreground hover:underline flex items-center gap-1"
            >
              @{handle.replace("@", "")}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {templates.length > 0 && (
            <Select value={selectedTemplate} onValueChange={applyTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Use a template…" />
              </SelectTrigger>
              <SelectContent className="z-[9999]" position="popper" sideOffset={4}>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Textarea
            placeholder={`Write your ${config.label} DM…`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
          />

          <p className="text-xs text-muted-foreground">
            Your message will be copied to clipboard and the {config.label} profile will open. This interaction will be logged on the contact's timeline.
          </p>

          <Button
            onClick={handleSendAndOpen}
            disabled={sending}
            className="w-full gap-2"
            style={{ backgroundColor: config.color, borderColor: config.color }}
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
            Open {config.label} Profile
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SocialDmDialog;
