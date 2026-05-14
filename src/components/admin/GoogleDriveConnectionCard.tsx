import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { HardDrive, CheckCircle2, Loader2, Trash2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrgId } from "@/hooks/useOrgId";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import TemplateManagerSettings from "./TemplateManagerSettings";

const GoogleDriveConnectionCard = () => {
  const { orgId } = useOrgId();
  const [searchParams] = useSearchParams();
  const [checking, setChecking] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [connection, setConnection] = useState<{ connected_email: string | null } | null>(null);

  useEffect(() => {
    if (!orgId) return;
    checkConnection();
  }, [orgId]);

  useEffect(() => {
    const gdriveStatus = searchParams.get("gdrive");
    if (gdriveStatus === "success") {
      toast.success("Google Drive connected successfully!");
      checkConnection();
    } else if (gdriveStatus === "error") {
      toast.error("Failed to connect Google Drive. Please try again.");
    }
  }, [searchParams]);

  const checkConnection = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase
        .from("google_drive_connections")
        .select("connected_email")
        .eq("org_id", orgId!)
        .maybeSingle();
      if (error) throw error;
      setConnection(data);
    } catch (e) {
      console.error("Failed to check Google Drive connection:", e);
      setConnection(null);
    } finally {
      setChecking(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-oauth-start", {
        body: { org_id: orgId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      window.location.href = data.url;
    } catch (e: any) {
      toast.error(e.message || "Failed to start Google Drive connection");
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      const { error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "disconnect", org_id: orgId },
      });
      if (error) throw error;
      toast.success("Google Drive disconnected");
      setConnection(null);
    } catch (e: any) {
      toast.error(e.message || "Failed to disconnect");
    }
  };

  return (
    <div className="bg-background border border-border rounded-sm p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-sm bg-accent/10 flex items-center justify-center">
          <HardDrive className="w-5 h-5 text-accent" />
        </div>
        <div>
          <h2 className="text-base font-sans font-semibold text-foreground">Google Drive</h2>
          <p className="text-xs text-muted-foreground">Connect Google Drive to display photo galleries for clients.</p>
        </div>
      </div>

      {checking ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking connection…
        </div>
      ) : connection ? (
        <AnimatePresence>
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm font-sans bg-green-500/10 text-green-700 dark:text-green-400 mb-4">
              <CheckCircle2 className="w-4 h-4" /> Connected
              {connection.connected_email && (
                <span className="ml-1 font-medium">— {connection.connected_email}</span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mb-4">
              Your Google Drive is linked. Select folders per event in the Gallery tab.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={handleDisconnect}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Disconnect
            </Button>
          </motion.div>
        </AnimatePresence>
      ) : (
        <div>
          <div className="mb-4 px-3 py-2.5 rounded-sm bg-muted text-sm text-muted-foreground">
            No Google Drive account connected. Connect to enable photo galleries.
          </div>
          <Button onClick={handleConnect} disabled={connecting} className="gap-2">
            {connecting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Connecting…</>
            ) : (
              <><ExternalLink className="w-4 h-4" /> Connect Google Drive</>
            )}
          </Button>
        </div>
      )}

      {connection && (
        <div className="mt-6">
          <TemplateManagerSettings />
        </div>
      )}
    </div>
  );
};

export default GoogleDriveConnectionCard;
