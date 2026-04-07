import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, ExternalLink, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface SocialIntegrationSettingsProps {
  platform: "facebook" | "instagram" | "whatsapp";
  title: string;
  description: string;
  logo: string;
  color: string;
  guideUrl: string;
}

const SocialIntegrationSettings = ({
  platform,
  title,
  description,
  logo,
  color,
  guideUrl,
}: SocialIntegrationSettingsProps) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connected, setConnected] = useState(false);
  const [pageName, setPageName] = useState("");

  // Form fields
  const [pageAccessToken, setPageAccessToken] = useState("");
  const [pageId, setPageId] = useState("");
  const [pageNameInput, setPageNameInput] = useState("");
  const [metaAppId, setMetaAppId] = useState("");
  const [metaAppSecret, setMetaAppSecret] = useState("");
  const [whatsappPhoneId, setWhatsappPhoneId] = useState("");
  const [whatsappBaId, setWhatsappBaId] = useState("");

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    setLoading(true);
    try {
      const { data } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "check", platform },
      });
      setConnected(data?.connected || false);
      setPageName(data?.page_name || "");
    } catch {
      setConnected(false);
    }
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const body: Record<string, string> = {
        action: "save",
        platform,
      };

      if (platform === "facebook" || platform === "instagram") {
        if (!pageAccessToken) {
          toast.error("Page Access Token is required");
          setSaving(false);
          return;
        }
        body.page_access_token = pageAccessToken;
        if (pageId) body.page_id = pageId;
        if (pageNameInput) body.page_name = pageNameInput;
      }

      if (metaAppId) body.meta_app_id = metaAppId;
      if (metaAppSecret) body.meta_app_secret = metaAppSecret;

      if (platform === "whatsapp") {
        if (!whatsappPhoneId) {
          toast.error("WhatsApp Phone Number ID is required");
          setSaving(false);
          return;
        }
        body.whatsapp_phone_number_id = whatsappPhoneId;
        if (whatsappBaId) body.whatsapp_business_account_id = whatsappBaId;
        if (pageAccessToken) body.page_access_token = pageAccessToken;
      }

      const { data, error } = await supabase.functions.invoke("manage-social-integration", {
        body,
      });

      if (error || data?.error) {
        toast.error(data?.error || "Failed to save");
      } else {
        toast.success(`${title} connected successfully!`);
        setConnected(true);
        setPageName(pageNameInput || pageName);
        // Clear sensitive fields
        setPageAccessToken("");
        setMetaAppSecret("");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    }
    setSaving(false);
  };

  const handleDisconnect = async () => {
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "disconnect", platform },
      });
      if (error || data?.error) {
        toast.error(data?.error || "Failed to disconnect");
      } else {
        toast.success(`${title} disconnected`);
        setConnected(false);
        setPageName("");
      }
    } catch {
      toast.error("Failed to disconnect");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <img src={logo} alt={title} className="h-8 w-8 object-contain" />
        <div>
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {connected && (
          <Badge variant="outline" className="ml-auto border-green-500/30 text-green-600">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Connected
          </Badge>
        )}
      </div>

      {connected && pageName && (
        <Card className="border-green-500/20 bg-green-50/50 dark:bg-green-950/10">
          <CardContent className="py-3 px-4">
            <p className="text-sm">
              <span className="text-muted-foreground">Connected to:</span>{" "}
              <span className="font-medium text-foreground">{pageName}</span>
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">
            {connected ? "Update Credentials" : "Connect Your Account"}
          </CardTitle>
          <CardDescription className="text-xs">
            You'll need a Meta Business App with the correct permissions.{" "}
            <a
              href={guideUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Setup guide <ExternalLink className="w-3 h-3" />
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(platform === "facebook" || platform === "instagram") && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Page Access Token *</Label>
                <Input
                  type="password"
                  placeholder="EAAx..."
                  value={pageAccessToken}
                  onChange={(e) => setPageAccessToken(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Page ID</Label>
                  <Input
                    placeholder="123456789"
                    value={pageId}
                    onChange={(e) => setPageId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Page Name</Label>
                  <Input
                    placeholder="My Business Page"
                    value={pageNameInput}
                    onChange={(e) => setPageNameInput(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {platform === "whatsapp" && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">Permanent Access Token *</Label>
                <Input
                  type="password"
                  placeholder="EAAx..."
                  value={pageAccessToken}
                  onChange={(e) => setPageAccessToken(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Phone Number ID *</Label>
                  <Input
                    placeholder="1234567890"
                    value={whatsappPhoneId}
                    onChange={(e) => setWhatsappPhoneId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Business Account ID</Label>
                  <Input
                    placeholder="1234567890"
                    value={whatsappBaId}
                    onChange={(e) => setWhatsappBaId(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Page Name (for display)</Label>
                <Input
                  placeholder="My Business"
                  value={pageNameInput}
                  onChange={(e) => setPageNameInput(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Meta App ID</Label>
              <Input
                placeholder="123456789"
                value={metaAppId}
                onChange={(e) => setMetaAppId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Meta App Secret</Label>
              <Input
                type="password"
                placeholder="abc123..."
                value={metaAppSecret}
                onChange={(e) => setMetaAppSecret(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/50 text-xs text-muted-foreground">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Credentials are encrypted and stored securely. Only org admins can access them.</span>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleSave} disabled={saving} className="gap-1.5" style={{ backgroundColor: color }}>
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {connected ? "Update" : "Connect"}
            </Button>
            {connected && (
              <Button variant="outline" onClick={handleDisconnect} disabled={saving}>
                Disconnect
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SocialIntegrationSettings;
