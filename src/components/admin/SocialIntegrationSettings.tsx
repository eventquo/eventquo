import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, LogIn, Unplug } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useSearchParams } from "react-router-dom";

interface SocialIntegrationSettingsProps {
  platform: "facebook" | "instagram" | "whatsapp";
  title: string;
  description: string;
  logo: string;
  color: string;
}

const SocialIntegrationSettings = ({
  platform,
  title,
  description,
  logo,
  color,
}: SocialIntegrationSettingsProps) => {
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [pageName, setPageName] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    checkStatus();
  }, []);

  useEffect(() => {
    const socialConnected = searchParams.get("social_connected");
    const socialError = searchParams.get("social_error");

    if (socialConnected === platform) {
      toast.success(`${title} connected successfully!`);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("social_connected");
      nextParams.delete("social_error");
      setSearchParams(nextParams, { replace: true });
      setConnecting(false);
      checkStatus();
      return;
    }

    if (socialError) {
      toast.error(socialError);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("social_error");
      setSearchParams(nextParams, { replace: true });
      setConnecting(false);
    }
  }, [platform, searchParams, setSearchParams, title]);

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

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-social-integration", {
        body: { action: "oauth_url", platform },
      });

      if (error || data?.error) {
        toast.error(data?.error || "Failed to start connection");
        setConnecting(false);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to connect");
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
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
    setDisconnecting(false);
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
            {connected ? "Manage Connection" : "Connect Your Account"}
          </CardTitle>
          <CardDescription className="text-xs">
            {connected
              ? "Your account is connected. You can disconnect and reconnect at any time."
              : `Click the button below to log in with ${platform === "whatsapp" ? "Meta" : title.split(" ")[0]} and authorize access.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            {!connected ? (
              <Button
                onClick={handleConnect}
                disabled={connecting}
                className="gap-2"
                style={{ backgroundColor: color }}
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                Connect with {platform === "whatsapp" ? "Meta" : title.split(" ")[0]}
              </Button>
            ) : (
              <>
                <Button
                  onClick={handleConnect}
                  disabled={connecting}
                  className="gap-2"
                  style={{ backgroundColor: color }}
                >
                  {connecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  Reconnect
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDisconnect}
                  disabled={disconnecting}
                  className="gap-2"
                >
                  {disconnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Unplug className="w-4 h-4" />
                  )}
                  Disconnect
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SocialIntegrationSettings;
