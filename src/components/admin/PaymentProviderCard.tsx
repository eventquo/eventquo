import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Key, CheckCircle2, XCircle, Loader2, Eye, EyeOff, Trash2, Info, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  provider: "square" | "helcim";
  providerLabel: string;
  helpText: string;
  helpUrl: string;
}

const PaymentProviderCard = ({ provider, providerLabel, helpText, helpUrl }: Props) => {
  const [apiKey, setApiKey] = useState("");
  const [locationId, setLocationId] = useState("");
  const [environment, setEnvironment] = useState<"sandbox" | "production">("production");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [activating, setActivating] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    has_key: boolean;
    is_valid: boolean;
    environment: string | null;
    location_id: string | null;
    is_active_provider: boolean;
    updated_at: string | null;
  } | null>(null);

  const checkKey = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-payment-key", {
        body: { action: "check", provider },
      });
      if (error) throw error;
      setKeyStatus(data);
    } catch (e) {
      console.error("Failed to check key:", e);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => { checkKey(); }, []);

  const handleSave = async () => {
    if (!apiKey.trim()) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-payment-key", {
        body: {
          action: "save",
          provider,
          api_key: apiKey.trim(),
          environment,
          location_id: locationId.trim() || undefined,
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      toast.success(`${providerLabel} API key saved and validated!`);
      setApiKey("");
      checkKey();
    } catch (e: any) {
      toast.error(e.message || `Failed to save ${providerLabel} key`);
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async () => {
    setActivating(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-payment-key", {
        body: { action: "activate", provider },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      toast.success(`${providerLabel} set as active payment provider!`);
      checkKey();
    } catch (e: any) {
      toast.error(e.message || "Failed to activate provider");
    } finally {
      setActivating(false);
    }
  };

  const handleRemove = async () => {
    if (!confirm(`Remove ${providerLabel} API key? If this is your active provider, payments will revert to Stripe.`)) return;
    try {
      const { error } = await supabase.functions.invoke("manage-payment-key", {
        body: { action: "remove", provider },
      });
      if (error) throw error;
      toast.success(`${providerLabel} key removed`);
      checkKey();
    } catch (e: any) {
      toast.error(e.message || "Failed to remove key");
    }
  };

  if (checking) {
    return (
      <div className="flex items-center gap-2 py-8 justify-center text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Checking {providerLabel} connection…</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 text-sm text-muted-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <p>
          {helpText}{" "}
          <a href={helpUrl} target="_blank" rel="noopener noreferrer" className="underline text-primary hover:text-primary/80">
            Get your API key →
          </a>
        </p>
      </div>

      {keyStatus?.has_key ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg border bg-card">
            <div className="flex items-center gap-2">
              {keyStatus.is_valid ? (
                <CheckCircle2 className="h-4 w-4 text-green-500" />
              ) : (
                <XCircle className="h-4 w-4 text-destructive" />
              )}
              <span className="text-sm font-medium">
                {keyStatus.is_valid ? "API Key Connected" : "API Key Invalid"}
              </span>
              {keyStatus.environment && (
                <Badge variant="secondary" className="text-[10px] capitalize">
                  {keyStatus.environment}
                </Badge>
              )}
              {keyStatus.is_active_provider && (
                <Badge className="text-[10px] bg-green-500/10 text-green-600 border-green-500/20">
                  <Star className="h-3 w-3 mr-1" /> Active
                </Badge>
              )}
            </div>
            <div className="flex gap-1">
              {keyStatus.is_valid && !keyStatus.is_active_provider && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleActivate}
                  disabled={activating}
                  className="gap-1.5 text-xs"
                >
                  {activating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Star className="h-3 w-3" />}
                  Set as Active
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={handleRemove} className="text-destructive hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {keyStatus.location_id && (
            <p className="text-xs text-muted-foreground">
              Location ID: <code className="bg-muted px-1 rounded">{keyStatus.location_id}</code>
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {provider === "square" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Environment</Label>
              <Select value={environment} onValueChange={(v) => setEnvironment(v as "sandbox" | "production")}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="production">Production</SelectItem>
                  <SelectItem value="sandbox">Sandbox (Testing)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs">{providerLabel} API Key</Label>
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={provider === "square" ? "EAAAl..." : "api-abc123..."}
                className="pr-10 font-mono text-xs h-9"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {provider === "square" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Location ID <span className="text-muted-foreground">(optional)</span></Label>
              <Input
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                placeholder="L..."
                className="font-mono text-xs h-9"
              />
            </div>
          )}

          <Button onClick={handleSave} disabled={saving || !apiKey.trim()} className="gap-2 w-full">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Key className="h-4 w-4" />}
            Save & Validate
          </Button>
        </div>
      )}
    </div>
  );
};

export default PaymentProviderCard;
