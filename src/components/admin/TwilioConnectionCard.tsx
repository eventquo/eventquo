import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Phone, CheckCircle2, Loader2, Eye, EyeOff, Trash2, Info, ExternalLink, PhoneForwarded, Voicemail, Copy, Check, MonitorSmartphone, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { motion, AnimatePresence } from "framer-motion";

interface ForwardPhone {
  number: string;
  label?: string;
}

interface TwilioStatus {
  connected: boolean;
  account_name?: string;
  phone_number?: string;
  forward_phone?: string;
  forward_phones?: ForwardPhone[];
  voicemail_greeting?: string;
  webhook_url?: string;
  sms_webhook_url?: string;
  browser_calling_enabled?: boolean;
  balance?: string;
  currency?: string;
}

const TwilioConnectionCard = () => {
  const [accountSid, setAccountSid] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<TwilioStatus | null>(null);

  // Voice settings
  const [forwardEnabled, setForwardEnabled] = useState(false);
  const [forwardPhones, setForwardPhones] = useState<ForwardPhone[]>([]);
  const [voicemailGreeting, setVoicemailGreeting] = useState("");
  const [savingVoice, setSavingVoice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [configuringWebhooks, setConfiguringWebhooks] = useState(false);
  const [enablingBrowserCalling, setEnablingBrowserCalling] = useState(false);
  const checkConnection = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "check" },
      });
      if (error) throw error;
      setStatus(data);
      if (data?.connected) {
        setForwardEnabled(data.forward_enabled ?? false);
        const list: ForwardPhone[] = Array.isArray(data.forward_phones) && data.forward_phones.length > 0
          ? data.forward_phones
          : data.forward_phone
            ? [{ number: data.forward_phone, label: "Primary" }]
            : [];
        setForwardPhones(list);
        setVoicemailGreeting(data.voicemail_greeting || "Please leave a message after the beep.");
      }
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

  const handleSetupBrowserCalling = useCallback(async () => {
    setEnablingBrowserCalling(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "setup_browser_calling" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Browser calling enabled! You can now make calls from the dialer.");
      checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to enable browser calling");
    } finally {
      setEnablingBrowserCalling(false);
    }
  }, []);

  const handleDisableBrowserCalling = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "disable_browser_calling" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Browser calling disabled.");
      checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to disable browser calling");
    }
  }, []);

  const handleSaveVoiceSettings = async () => {
    setSavingVoice(true);
    try {
      // Strip empty entries before save
      const cleaned = forwardPhones
        .map((p) => ({ number: p.number.trim(), label: (p.label || "").trim() || undefined }))
        .filter((p) => p.number);

      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: {
          action: "update_voice_settings",
          forward_enabled: forwardEnabled,
          forward_phones: cleaned,
          voicemail_greeting: voicemailGreeting.trim() || "Please leave a message after the beep.",
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Voice settings saved!");
      // Refresh connection data to confirm persistence
      await checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to save voice settings");
    } finally {
      setSavingVoice(false);
    }
  };

  const updatePhone = (idx: number, field: "number" | "label", value: string) => {
    setForwardPhones((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  };
  const addPhone = () => setForwardPhones((prev) => [...prev, { number: "", label: "" }]);
  const removePhone = (idx: number) => setForwardPhones((prev) => prev.filter((_, i) => i !== idx));

  const copyWebhookUrl = () => {
    if (status?.webhook_url) {
      navigator.clipboard.writeText(status.webhook_url);
      setCopied(true);
      toast.success("Webhook URL copied!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleConfigureWebhooks = async () => {
    setConfiguringWebhooks(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "configure_webhooks" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Webhooks configured on Twilio! Inbound calls and SMS will now work.");
    } catch (e: any) {
      toast.error(e.message || "Failed to configure webhooks");
    } finally {
      setConfiguringWebhooks(false);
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
          >
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm font-sans bg-green-500/10 text-green-700 dark:text-green-400 mb-4">
              <CheckCircle2 className="w-4 h-4" /> Connected
              {status.account_name && <span className="ml-1 font-medium">— {status.account_name}</span>}
            </div>
            <div className="flex items-center gap-4 mb-4">
              {status.phone_number && (
                <p className="text-xs text-muted-foreground">
                  Phone: <span className="font-mono">{status.phone_number}</span>
                </p>
              )}
              {status.balance != null && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border">
                  <span className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground">Twilio Credits</span>
                  <span className={`text-sm font-mono font-semibold ${
                    parseFloat(status.balance) <= 0 ? "text-destructive" : parseFloat(status.balance) < 5 ? "text-amber-500" : "text-accent"
                  }`}>
                    {status.currency === "USD" ? "$" : ""}{parseFloat(status.balance).toFixed(2)}
                  </span>
                </div>
              )}
              {status.balance != null && parseFloat(status.balance) <= 0 && (
                <div className="mt-3 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                  <p className="text-xs text-destructive font-medium">
                    <strong>Out of Credits!</strong> Your Twilio balance is currently empty. Please add funds directly to your connected Twilio account to resume sending SMS messages and making calls at wholesale rates.
                  </p>
                </div>
              )}
            </div>

            {/* Auto-configure webhooks */}
            <div className="mb-5 p-3 rounded-sm bg-muted/50 border border-border">
              <Label className="text-xs font-sans font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                <Info className="w-3.5 h-3.5 text-accent" />
                Webhook Configuration
              </Label>
              <p className="text-[11px] text-muted-foreground mb-2">
                Automatically configure your Twilio phone number's voice and SMS webhooks. This enables inbound calls and SMS.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={handleConfigureWebhooks}
                disabled={configuringWebhooks}
              >
                {configuringWebhooks ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Configuring…</> : "Configure Webhooks"}
              </Button>
            </div>

            {/* Voice Settings */}
            <div className="space-y-4 border-t border-border pt-4">
              <h3 className="text-sm font-sans font-semibold text-foreground flex items-center gap-2">
                <PhoneForwarded className="w-4 h-4 text-accent" />
                Inbound Call Settings
              </h3>

              {/* Browser Calling */}
              <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/30">
                <div className="pt-0.5">
                  <MonitorSmartphone className="w-5 h-5 text-accent" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-1.5">
                    Browser Calling (WebRTC)
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {status?.browser_calling_enabled
                      ? "Enabled — make and receive calls directly from the dialer in your browser."
                      : "Make calls directly from the dialer in your browser. No cell phone needed."}
                  </p>
                  <div className="mt-2">
                    {status?.browser_calling_enabled ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDisableBrowserCalling}
                        className="text-destructive hover:text-destructive"
                      >
                        Disable Browser Calling
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={handleSetupBrowserCalling}
                        disabled={enablingBrowserCalling}
                      >
                        {enablingBrowserCalling ? (
                          <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Setting up…</>
                        ) : (
                          "Enable Browser Calling"
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-muted/30">
                <div className="pt-0.5">
                  <Switch
                    id="forward-toggle"
                    checked={forwardEnabled}
                    onCheckedChange={async (checked) => {
                      setForwardEnabled(checked);
                      try {
                        const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
                          body: { action: "update_voice_settings", forward_enabled: checked },
                        });
                        if (error || data?.error) throw new Error(data?.error || "Failed");
                        toast.success(checked ? "Call forwarding enabled" : "Call forwarding disabled");
                      } catch {
                        setForwardEnabled(!checked);
                        toast.error("Failed to update forwarding");
                      }
                    }}
                  />
                </div>
                <div className="flex-1">
                  <label htmlFor="forward-toggle" className="text-sm font-medium cursor-pointer flex items-center gap-1.5">
                    <PhoneForwarded className="w-3.5 h-3.5 text-accent" />
                    Forward Calls to Cell Phones
                  </label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {forwardEnabled
                      ? "All numbers below ring at the same time as the browser dialer. Whoever picks up first takes the call."
                      : "Calls go directly to voicemail. Enable to ring your cell phones (and the browser) simultaneously."}
                  </p>
                  {forwardEnabled && (
                    <div className="mt-3 space-y-2">
                      {forwardPhones.length === 0 && (
                        <p className="text-[11px] text-muted-foreground italic">No numbers added yet.</p>
                      )}
                      {forwardPhones.map((p, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            placeholder="Label (e.g. Owner)"
                            value={p.label || ""}
                            onChange={(e) => updatePhone(idx, "label", e.target.value)}
                            className="text-sm w-32"
                          />
                          <Input
                            placeholder="+1234567890"
                            value={p.number}
                            onChange={(e) => updatePhone(idx, "number", e.target.value)}
                            className="font-mono text-sm flex-1"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-muted-foreground hover:text-destructive"
                            onClick={() => removePhone(idx)}
                            aria-label="Remove number"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addPhone}
                        className="mt-1"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1.5" /> Add cell number
                      </Button>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Use E.164 format (e.g. <span className="font-mono">+15551234567</span>). All numbers ring simultaneously alongside the browser dialer.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <Label htmlFor="vm-greeting" className="text-sm font-sans font-medium flex items-center gap-1.5">
                  <Voicemail className="w-3.5 h-3.5" />
                  Voicemail Greeting
                </Label>
                <p className="text-[11px] text-muted-foreground mb-1">
                  This message plays before the caller can leave a voicemail.
                </p>
                <Textarea
                  id="vm-greeting"
                  value={voicemailGreeting}
                  onChange={(e) => setVoicemailGreeting(e.target.value)}
                  rows={2}
                  className="text-sm"
                  placeholder="Please leave a message after the beep."
                />
              </div>

              <Button
                onClick={handleSaveVoiceSettings}
                disabled={savingVoice}
                size="sm"
              >
                {savingVoice ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</> : "Save Voice Settings"}
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="mt-5 text-destructive hover:text-destructive"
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
            <h4 className="font-semibold text-foreground mb-1">3. Configure Voice Webhook</h4>
            <p>After connecting, copy the <strong>Voice Webhook URL</strong> shown above and paste it into your Twilio number's Voice configuration (A Call Comes In → Webhook, HTTP POST).</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">4. Configure SMS Webhook</h4>
            <p>Copy the <strong>SMS Webhook URL</strong> shown above and paste it into your Twilio number's Messaging configuration (A Message Comes In → Webhook, HTTP POST).</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">5. A2P 10DLC Registration (Required for US/Canada SMS)</h4>
            <p>Register your Brand and Campaign in the <a href="https://console.twilio.com/us1/develop/sms/regulatory-compliance/10dlc" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">Twilio Trust Center <ExternalLink className="w-3 h-3 inline" /></a>. This takes 10–15 days and is required for SMS delivery.</p>
          </div>
          <div>
            <h4 className="font-semibold text-foreground mb-1">6. Privacy Policy Requirement</h4>
            <p>Ensure your website has a Privacy Policy stating: <em>"No mobile information will be shared with third parties/affiliates for marketing/promotional purposes."</em></p>
          </div>
        </div>
      </details>
    </div>
  );
};

export default TwilioConnectionCard;
