import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Phone, CheckCircle2, Loader2, Eye, EyeOff, Trash2, Info, ExternalLink,
  PhoneForwarded, Voicemail, Copy, Check, MonitorSmartphone, Plus, X, Settings2,
  KeyRound, Webhook, ChevronRight, Pencil,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { motion, AnimatePresence } from "framer-motion";
import VoicemailSchedulesManager from "./VoicemailSchedulesManager";


async function readFnError(error: any): Promise<Error> {
  try {
    const body = await error?.context?.json?.();
    if (body?.error) return new Error(body.error);
  } catch { /* ignore */ }
  return error instanceof Error ? error : new Error("Request failed");
}
interface ForwardPhone {
  number: string;
  label?: string;
  extension?: string;
  user_id?: string | null;
  ring_enabled?: boolean;
}

interface OrgMember {
  id: string;
  name: string;
  email?: string;
}

interface TwilioStatus {
  connected: boolean;
  account_name?: string;
  phone_number?: string;
  forward_phone?: string;
  forward_phones?: ForwardPhone[];
  forward_enabled?: boolean;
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

  const [forwardEnabled, setForwardEnabled] = useState(false);
  const [forwardPhones, setForwardPhones] = useState<ForwardPhone[]>([]);
  const [voicemailGreeting, setVoicemailGreeting] = useState("");
  const [savingVoice, setSavingVoice] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [configuringWebhooks, setConfiguringWebhooks] = useState(false);
  const [enablingBrowserCalling, setEnablingBrowserCalling] = useState(false);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [editingPhone, setEditingPhone] = useState(false);
  const [editPhoneValue, setEditPhoneValue] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);

  useEffect(() => {
    supabase.functions.invoke("manage-twilio-connection", { body: { action: "list_org_members" } })
      .then(({ data }) => { if (data?.members) setOrgMembers(data.members); })
      .catch(() => {});
  }, []);

  const checkConnection = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "check" },
      });
      if (error) throw await readFnError(error);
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

  useEffect(() => { checkConnection(); }, []);

  const handleSave = async () => {
    if (!accountSid.trim() || !authToken.trim()) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "save", account_sid: accountSid.trim(), auth_token: authToken.trim(), phone_number: phoneNumber.trim() || null },
      });
      if (error) throw await readFnError(error);
      if (data.error) throw new Error(data.error);
      toast.success("Twilio account connected!");
      setAccountSid(""); setAuthToken(""); setPhoneNumber("");
      checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to connect");
    } finally { setSaving(false); }
  };

  const handleRemove = async () => {
    if (!confirm("Disconnect Twilio? Your phone integration will stop working.")) return;
    try {
      const { error } = await supabase.functions.invoke("manage-twilio-connection", { body: { action: "remove" } });
      if (error) throw await readFnError(error);
      toast.success("Twilio disconnected");
      setStatus({ connected: false });
    } catch (e: any) { toast.error(e.message || "Failed"); }
  };

  const handleSavePhone = async () => {
    setSavingPhone(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "update_phone", phone_number: editPhoneValue.trim() },
      });
      if (error) throw await readFnError(error);
      if (data?.error) throw new Error(data.error);
      toast.success("Phone number updated");
      setEditingPhone(false);
      checkConnection();
    } catch (e: any) {
      toast.error(e.message || "Failed to update phone number");
    } finally { setSavingPhone(false); }
  };

  const handleSetupBrowserCalling = useCallback(async () => {
    setEnablingBrowserCalling(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", { body: { action: "setup_browser_calling" } });
      if (error) throw await readFnError(error);
      if (data?.error) throw new Error(data.error);
      toast.success("Browser calling enabled!");
      checkConnection();
    } catch (e: any) { toast.error(e.message || "Failed"); }
    finally { setEnablingBrowserCalling(false); }
  }, []);

  const handleDisableBrowserCalling = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", { body: { action: "disable_browser_calling" } });
      if (error) throw await readFnError(error);
      if (data?.error) throw new Error(data.error);
      toast.success("Browser calling disabled");
      checkConnection();
    } catch (e: any) { toast.error(e.message || "Failed"); }
  }, []);

  const handleSaveVoiceSettings = async () => {
    setSavingVoice(true);
    try {
      const cleaned = forwardPhones
        .map((p) => ({
          number: p.number.trim(),
          label: (p.label || "").trim() || undefined,
          extension: (p.extension || "").trim() || undefined,
          user_id: p.user_id || undefined,
          ring_enabled: p.ring_enabled !== false,
        }))
        .filter((p) => p.number);
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: {
          action: "update_voice_settings",
          forward_enabled: forwardEnabled,
          forward_phones: cleaned,
          voicemail_greeting: voicemailGreeting.trim() || "Please leave a message after the beep.",
        },
      });
      if (error) throw await readFnError(error);
      if (data?.error) throw new Error(data.error);
      toast.success("Saved");
      await checkConnection();
    } catch (e: any) { toast.error(e.message || "Failed"); }
    finally { setSavingVoice(false); }
  };

  const updatePhone = (idx: number, field: keyof ForwardPhone, value: any) =>
    setForwardPhones((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  const addPhone = () => setForwardPhones((prev) => [...prev, { number: "", label: "", extension: "", user_id: null, ring_enabled: true }]);
  const removePhone = (idx: number) => setForwardPhones((prev) => prev.filter((_, i) => i !== idx));

  const copyUrl = (url: string, key: string) => {
    navigator.clipboard.writeText(url);
    setCopied(key);
    toast.success("Copied!");
    setTimeout(() => setCopied(null), 1500);
  };

  const handleConfigureWebhooks = async () => {
    setConfiguringWebhooks(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", { body: { action: "configure_webhooks" } });
      if (error) throw await readFnError(error);
      if (data?.error) throw new Error(data.error);
      toast.success("Webhooks configured on Twilio!");
    } catch (e: any) { toast.error(e.message || "Failed"); }
    finally { setConfiguringWebhooks(false); }
  };

  // ===== Not connected: simple onboarding =====
  if (!checking && !status?.connected) {
    return (
      <div className="bg-background border border-border rounded-lg overflow-hidden">
        <div className="bg-gradient-to-br from-accent/5 to-transparent p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
              <Phone className="w-6 h-6 text-accent" />
            </div>
            <div>
              <h2 className="text-lg font-sans font-semibold text-foreground">Phone & Voice</h2>
              <p className="text-xs text-muted-foreground">Powered by Twilio. Messaging, calling, voicemail & automations.</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="px-3 py-2.5 rounded-sm bg-muted/50 text-sm text-muted-foreground border border-dashed border-border">
            Not connected yet. Add your Twilio credentials to start sending messages and taking calls.
          </div>
          <div>
            <Label htmlFor="twilio-sid" className="text-sm font-medium">Account SID</Label>
            <Input id="twilio-sid" placeholder="AC..." value={accountSid} onChange={(e) => setAccountSid(e.target.value)} className="font-mono text-sm mt-1" />
          </div>
          <div>
            <Label htmlFor="twilio-token" className="text-sm font-medium">Auth Token</Label>
            <div className="relative mt-1">
              <Input id="twilio-token" type={showToken ? "text" : "password"} placeholder="Your Auth Token" value={authToken} onChange={(e) => setAuthToken(e.target.value)} className="pr-10 font-mono text-sm" />
              <button type="button" onClick={() => setShowToken(!showToken)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label htmlFor="twilio-phone" className="text-sm font-medium">Twilio Phone Number <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="twilio-phone" placeholder="+1234567890" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} className="font-mono text-sm mt-1" />
          </div>
          <Button onClick={handleSave} disabled={!accountSid.trim() || !authToken.trim() || saving} className="w-full">
            {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Validating…</> : "Connect Twilio Account"}
          </Button>

          <details className="text-xs text-muted-foreground border border-border rounded-sm">
            <summary className="flex items-center gap-1.5 cursor-pointer px-3 py-2.5 font-medium text-foreground hover:bg-muted/50">
              <Info className="w-3.5 h-3.5 text-accent" /> First-time setup guide
            </summary>
            <div className="px-3 pb-3 pt-1 space-y-2.5 leading-relaxed">
              <p><span className="font-semibold text-foreground">1.</span> Sign up at <a href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener noreferrer" className="text-accent underline">twilio.com <ExternalLink className="w-3 h-3 inline" /></a> and add credit.</p>
              <p><span className="font-semibold text-foreground">2.</span> Buy a number in the <a href="https://console.twilio.com/us1/develop/phone-numbers/manage/incoming" target="_blank" rel="noopener noreferrer" className="text-accent underline">Twilio Console <ExternalLink className="w-3 h-3 inline" /></a>.</p>
              <p><span className="font-semibold text-foreground">3.</span> Find your Account SID & Auth Token in the Twilio Console dashboard.</p>
              <p><span className="font-semibold text-foreground">4.</span> Paste them above — webhooks will be configured automatically.</p>
              <p><span className="font-semibold text-foreground">5.</span> For US/Canada text messaging (SMS): register A2P 10DLC in the <a href="https://console.twilio.com/us1/develop/sms/regulatory-compliance/10dlc" target="_blank" rel="noopener noreferrer" className="text-accent underline">Trust Center <ExternalLink className="w-3 h-3 inline" /></a>.</p>
            </div>
          </details>
        </div>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="bg-background border border-border rounded-lg p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Checking connection…
        </div>
      </div>
    );
  }

  // ===== Connected: rich dashboard =====
  const balanceNum = status?.balance ? parseFloat(status.balance) : null;
  const balanceColor =
    balanceNum == null ? "text-muted-foreground"
      : balanceNum <= 0 ? "text-destructive"
      : balanceNum < 5 ? "text-amber-500"
      : "text-accent";

  return (
    <div className="bg-background border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-br from-accent/5 to-transparent p-5 border-b border-border">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
              <Phone className="w-6 h-6 text-accent" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-sans font-semibold text-foreground">Phone & Voice</h2>
                <Badge className="bg-green-500/15 text-green-700 dark:text-green-400 border-0 hover:bg-green-500/15">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Connected
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {status?.account_name && <span>{status.account_name} · </span>}
                {status?.phone_number ? <span className="font-mono">{status.phone_number}</span> : "No number"}
              </p>
            </div>
          </div>

          {balanceNum != null && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-background border border-border">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">Twilio Credit</span>
              <span className={`text-sm font-mono font-bold ${balanceColor}`}>
                {status?.currency === "USD" ? "$" : ""}{balanceNum.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {balanceNum != null && balanceNum <= 0 && (
          <div className="mt-3 p-3 rounded-md bg-destructive/5 border border-destructive/20">
            <p className="text-xs text-destructive font-medium">
              <strong>Out of credits.</strong> Add funds to your Twilio account to resume calls and messages.
            </p>
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="calls" className="w-full">
        <TabsList className="w-full justify-start rounded-none border-b border-border bg-muted/30 px-2 h-auto">
          <TabsTrigger value="calls" className="data-[state=active]:bg-background gap-1.5 text-xs">
            <PhoneForwarded className="w-3.5 h-3.5" /> Call Routing
          </TabsTrigger>
          <TabsTrigger value="voicemail" className="data-[state=active]:bg-background gap-1.5 text-xs">
            <Voicemail className="w-3.5 h-3.5" /> Voicemail
          </TabsTrigger>
          <TabsTrigger value="webhooks" className="data-[state=active]:bg-background gap-1.5 text-xs">
            <Webhook className="w-3.5 h-3.5" /> Webhooks
          </TabsTrigger>
          <TabsTrigger value="account" className="data-[state=active]:bg-background gap-1.5 text-xs">
            <KeyRound className="w-3.5 h-3.5" /> Account
          </TabsTrigger>
        </TabsList>

        {/* === Call Routing === */}
        <TabsContent value="calls" className="p-5 space-y-4 mt-0">
          {/* Browser calling */}
          <div className="flex items-start gap-3 p-4 rounded-md border border-border bg-muted/20">
            <MonitorSmartphone className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-0.5">
                <p className="text-sm font-medium">Browser Calling (WebRTC)</p>
                {status?.browser_calling_enabled && (
                  <Badge variant="secondary" className="text-[10px] py-0">On</Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Make and receive calls directly from this app — no cell phone required.
              </p>
              <div className="mt-2.5">
                {status?.browser_calling_enabled ? (
                  <Button variant="outline" size="sm" onClick={handleDisableBrowserCalling} className="text-destructive hover:text-destructive">
                    Disable
                  </Button>
                ) : (
                  <Button size="sm" onClick={handleSetupBrowserCalling} disabled={enablingBrowserCalling}>
                    {enablingBrowserCalling ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Setting up…</> : "Enable Browser Calling"}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Forward to cell phones */}
          <div className="p-4 rounded-md border border-border bg-muted/20">
            <div className="flex items-start gap-3">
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
                    toast.success(checked ? "Cell forwarding on" : "Cell forwarding off");
                  } catch {
                    setForwardEnabled(!checked);
                    toast.error("Failed to update");
                  }
                }}
                className="mt-0.5"
              />
              <div className="flex-1">
                <label htmlFor="forward-toggle" className="text-sm font-medium cursor-pointer flex items-center gap-1.5">
                  <PhoneForwarded className="w-3.5 h-3.5 text-accent" />
                  Ring Cell Phones
                </label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {forwardEnabled
                    ? "Phones with Ring ON are dialed alongside the browser. Mid-call transfers: press *EXT for blind, ##EXT for warm."
                    : "Cell phones won't ring. Calls go to the browser dialer or straight to voicemail."}
                </p>
              </div>
            </div>

            {forwardEnabled && (
              <div className="mt-3 space-y-3 pl-9">
                {forwardPhones.length === 0 && (
                  <p className="text-[11px] text-muted-foreground italic">No cell numbers added yet.</p>
                )}
                {forwardPhones.map((p, idx) => (
                  <div key={idx} className="p-2.5 rounded-md border border-border bg-background space-y-2">
                    <div className="flex items-center gap-2">
                      <Input placeholder="Name (e.g. Sarah)" value={p.label || ""} onChange={(e) => updatePhone(idx, "label", e.target.value)} className="text-sm flex-1" />
                      <Input placeholder="+15551234567" value={p.number} onChange={(e) => updatePhone(idx, "number", e.target.value)} className="font-mono text-sm flex-1" />
                      <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-destructive" onClick={() => removePhone(idx)}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Input
                        placeholder="Ext"
                        value={p.extension || ""}
                        onChange={(e) => updatePhone(idx, "extension", e.target.value.replace(/\D/g, ""))}
                        className="font-mono text-sm w-20"
                        maxLength={4}
                      />
                      <select
                        value={p.user_id || ""}
                        onChange={(e) => updatePhone(idx, "user_id", e.target.value || null)}
                        className="text-xs h-9 rounded-md border border-input bg-background px-2 flex-1 min-w-[140px]"
                      >
                        <option value="">— Assign user —</option>
                        {orgMembers.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Switch
                          checked={p.ring_enabled !== false}
                          onCheckedChange={(checked) => updatePhone(idx, "ring_enabled", checked)}
                        />
                        Ring
                      </label>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1">
                  <Button type="button" variant="outline" size="sm" onClick={addPhone}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Add cell number
                  </Button>
                  <Button onClick={handleSaveVoiceSettings} disabled={savingVoice} size="sm">
                    {savingVoice ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Saving…</> : "Save"}
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Use E.164 format (e.g. <span className="font-mono">+15551234567</span>). Assigned users can toggle their own Ring on/off (Do Not Disturb).
                </p>
              </div>
            )}
          </div>
        </TabsContent>

        {/* === Voicemail === */}
        <TabsContent value="voicemail" className="p-5 space-y-5 mt-0">
          <VoicemailSchedulesManager />

          <div className="border-t border-border pt-4">
            <Label htmlFor="vm-greeting" className="text-sm font-medium flex items-center gap-1.5">
              <Voicemail className="w-3.5 h-3.5" /> Default Text Greeting
            </Label>
            <p className="text-[11px] text-muted-foreground mb-2">
              Used as the fallback when no schedule matches and no default schedule is set, or when no audio is uploaded.
            </p>
            <Textarea id="vm-greeting" value={voicemailGreeting} onChange={(e) => setVoicemailGreeting(e.target.value)} rows={2} className="text-sm" placeholder="Please leave a message after the beep." />
            <Button onClick={handleSaveVoiceSettings} disabled={savingVoice} size="sm" className="mt-2">
              {savingVoice ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Saving…</> : "Save Greeting"}
            </Button>
          </div>
        </TabsContent>

        {/* === Webhooks === */}
        <TabsContent value="webhooks" className="p-5 space-y-4 mt-0">
          <div className="p-3 rounded-md bg-muted/30 border border-border">
            <p className="text-xs text-muted-foreground">
              Webhooks tell Twilio to send call and message events to this app. They were auto-configured when you connected.
              Use "Reconfigure" if anything changes on Twilio's side.
            </p>
          </div>

          {[
            { label: "Voice Webhook", value: status?.webhook_url || "", key: "voice" },
            { label: "Message Webhook", value: status?.sms_webhook_url || "", key: "sms" },
          ].map((w) => (
            <div key={w.key} className="p-3 rounded-md border border-border bg-muted/20">
              <p className="text-xs font-semibold mb-1">{w.label}</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] font-mono text-muted-foreground truncate bg-background px-2 py-1.5 rounded border border-border">
                  {w.value}
                </code>
                <Button variant="outline" size="sm" onClick={() => copyUrl(w.value, w.key)}>
                  {copied === w.key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
            </div>
          ))}

          <Button variant="outline" size="sm" onClick={handleConfigureWebhooks} disabled={configuringWebhooks}>
            {configuringWebhooks ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Reconfiguring…</> : <><Settings2 className="w-3.5 h-3.5 mr-1.5" /> Reconfigure on Twilio</>}
          </Button>
        </TabsContent>

        {/* === Account === */}
        <TabsContent value="account" className="p-5 space-y-4 mt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-md border border-border bg-muted/20">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Account Name</p>
              <p className="text-sm font-medium mt-0.5">{status?.account_name || "—"}</p>
            </div>
            <div className="p-3 rounded-md border border-border bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Phone Number</p>
                {!editingPhone && (
                  <button
                    type="button"
                    onClick={() => { setEditPhoneValue(status?.phone_number || ""); setEditingPhone(true); }}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Edit phone number"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
              {editingPhone ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <Input
                    value={editPhoneValue}
                    onChange={(e) => setEditPhoneValue(e.target.value)}
                    placeholder="+15551234567"
                    className="font-mono text-sm h-8"
                    autoFocus
                  />
                  <Button size="icon" className="h-8 w-8 shrink-0" onClick={handleSavePhone} disabled={savingPhone || !editPhoneValue.trim()}>
                    {savingPhone ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  </Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setEditingPhone(false)} disabled={savingPhone}>
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ) : (
                <p className="text-sm font-mono font-medium mt-0.5">{status?.phone_number || "—"}</p>
              )}
            </div>
            <div className="p-3 rounded-md border border-border bg-muted/20">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Browser Calling</p>
              <p className="text-sm font-medium mt-0.5">{status?.browser_calling_enabled ? "Enabled" : "Disabled"}</p>
            </div>
            <div className="p-3 rounded-md border border-border bg-muted/20">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Cell Forwarding</p>
              <p className="text-sm font-medium mt-0.5">{status?.forward_enabled ? `On · ${forwardPhones.length} number${forwardPhones.length === 1 ? "" : "s"}` : "Off"}</p>
            </div>
          </div>

          <details className="text-xs text-muted-foreground border border-border rounded-sm">
            <summary className="flex items-center gap-1.5 cursor-pointer px-3 py-2.5 font-medium text-foreground hover:bg-muted/50">
              <Info className="w-3.5 h-3.5 text-accent" /> Compliance & A2P 10DLC
            </summary>
            <div className="px-3 pb-3 pt-1 space-y-2 leading-relaxed">
              <p>For US/Canada text messaging (SMS), register your Brand and Campaign in the <a href="https://console.twilio.com/us1/develop/sms/regulatory-compliance/10dlc" target="_blank" rel="noopener noreferrer" className="text-accent underline">Twilio Trust Center <ExternalLink className="w-3 h-3 inline" /></a>. Approval takes 10–15 days.</p>
              <p>Your privacy policy must state: <em>"No mobile information will be shared with third parties/affiliates for marketing/promotional purposes."</em></p>
            </div>
          </details>

          <div className="border-t border-border pt-4">
            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={handleRemove}>
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Disconnect Twilio
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default TwilioConnectionCard;
