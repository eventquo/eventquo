import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Phone, CheckCircle2, XCircle, Loader2, Eye, EyeOff, Trash2, Info, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion, AnimatePresence } from "framer-motion";

interface TwilioStatus {
  connected: boolean;
  account_name?: string;
  phone_number?: string;
}

const TwilioConnectionCard = () => {
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<TwilioStatus | null>(null);

  const checkConnection = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "check" },
      });
      if (error) throw error;
      setStatus(data);
    } catch (e) {
      console.error("Failed to check Twilio connection:", e);
      setStatus({ connected: false });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkConnection();
  }, []);

  const handleSave = async () => {
    if (!accountSid.trim() || !authToken.trim()) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: {
          action: "save",
          account_sid: accountSid.trim(),
          auth_token: authToken.trim(),
          phone_number: phoneNumber.trim() || null,
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      toast.success("Twilio account connected successfully!");
      setAccountSid("");
      setAuthToken("");
      setPhoneNumber("");
      checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to connect Twilio account");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    try {
      const { error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "remove" },
      });
      if (error) throw error;
      toast.success("Twilio connection removed");
      setStatus({ connected: false });
    } catch (e: any) {
      toast.error(e.message || "Failed to remove connection");
    }
  };

  return (
    <div className="bg-background border border-border rounded-sm p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-sm bg-accent/10 flex items-center justify-center">
          <Phone className="w-5 h-5 text-accent" />
        </div>
        <div>
          <h2 className="text-base font-sans font-semibold text-foreground">Twilio Integration</h2>
          <p className="text-xs text-muted-foreground">Connect your Twilio account for SMS, calling & automations.</p>
        </div>
      </div>

      {checking ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking connection…
        </div>
      ) : status?.connected ? (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6"
          >
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm font-sans bg-green-500/10 text-green-700 dark:text-green-400">
              <CheckCircle2 className="w-4 h-4" /> Connected
              {status.account_name && <span className="ml-1 font-medium">— {status.account_name}</span>}
            </div>
            {status.phone_number && (
              <p className="text-xs text-muted-foreground mt-2">
                Phone: <span className="font-mono">{status.phone_number}</span>
              </p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mt-3 text-destructive hover:text-destructive"
              onClick={handleRemove}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Disconnect
            </Button>
          </motion.div>
        </AnimatePresence>
      ) : (
        <div className="mb-6 px-3 py-2.5 rounded-sm bg-muted text-sm text-muted-foreground">
          No Twilio account connected. Add your credentials below.
        </div>
      )}

      {!status?.connected && (
        <div className="space-y-3">
          <div>
            <Label htmlFor="twilio-sid" className="text-sm font-sans font-medium">Account SID</Label>
            <Input
              id="twilio-sid"
              placeholder="AC..."
              value={accountSid}
              onChange={(e) => setAccountSid(e.target.value)}
              className="font-mono text-sm mt-1"
            />
          </div>
          <div>
            <Label htmlFor="twilio-token" className="text-sm font-sans font-medium">Auth Token</Label>
            <div className="relative mt-1">
              <Input
                id="twilio-token"
                type={showToken ? "text" : "password"}
                placeholder="Your Auth Token"
                value={authToken}
                onChange={(e) => setAuthToken(e.target.value)}
                className="pr-10 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label htmlFor="twilio-phone" className="text-sm font-sans font-medium">Twilio Phone Number (optional)</Label>
            <Input
              id="twilio-phone"
              placeholder="+1234567890"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="font-mono text-sm mt-1"
            />
          </div>
          <Button
            onClick={handleSave}
            disabled={!accountSid.trim() || !authToken.trim() || saving}
            className="mt-2"
          >
            {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Validating…</> : "Connect Twilio Account"}
          </Button>
        </div>
      )}

      {/* Setup Instructions */}
      <details className="mt-6 text-xs text-muted-foreground border border-border rounded-sm">
        <summary className="flex items-center gap-1.5 cursor-pointer px-3 py-2.5 font-sans font-medium text-foreground hover:bg-muted/50">
          <Info className="w-3.5 h-3.5 text-accent" />
          Setup Instructions — Read Before Connecting
        </summary>
        <div className="px-3 pb-3 pt-1 space-y-3">
          <div>
            <h4 className="font-semibold text-foreground mb-1">1. Create a Twilio Account</h4>
            <p>Sign up at <a href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">twilio.com <ExternalLink className="w-3 h-3 inline" /></a> and add a balance to your account.</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">2. Buy a Phone Number</h4>
            <p>Purchase a local or toll-free number in the <a href="https://console.twilio.com/us1/develop/phone-numbers/manage/incoming" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">Twilio Console <ExternalLink className="w-3 h-3 inline" /></a>.</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">3. A2P 10DLC Registration (Required for US/Canada)</h4>
            <p>Register your Brand and Campaign in the <a href="https://console.twilio.com/us1/develop/sms/regulatory-compliance/10dlc" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">Twilio Trust Center <ExternalLink className="w-3 h-3 inline" /></a>. This takes 10–15 days and is required for SMS delivery.</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">4. Privacy Policy Requirement</h4>
            <p>Ensure your website has a Privacy Policy stating: <em>"No mobile information will be shared with third parties/affiliates for marketing/promotional purposes."</em></p>
          </div>
        </div>
      </details>
    </div>
  );
};

export default TwilioConnectionCard;
