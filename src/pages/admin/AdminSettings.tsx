import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Key, CheckCircle2, XCircle, Loader2, Eye, EyeOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const AdminSettings = () => {
  const [stripeKey, setStripeKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(true);
  const [keyStatus, setKeyStatus] = useState<{ has_key: boolean; is_valid: boolean; updated_at: string | null } | null>(null);

  const checkKey = async () => {
    setChecking(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-stripe-key", {
        body: { action: "check" },
      });
      if (error) throw error;
      setKeyStatus(data);
    } catch (e) {
      console.error("Failed to check key:", e);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkKey();
  }, []);

  const handleSave = async () => {
    if (!stripeKey.trim()) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("manage-stripe-key", {
        body: { action: "save", stripe_key: stripeKey.trim() },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      toast.success("Stripe API key saved and validated successfully!");
      setStripeKey("");
      checkKey();
    } catch (e: any) {
      toast.error(e.message || "Failed to save Stripe key");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    try {
      const { error } = await supabase.functions.invoke("manage-stripe-key", {
        body: { action: "remove" },
      });
      if (error) throw error;
      toast.success("Stripe API key removed");
      setKeyStatus(null);
    } catch (e: any) {
      toast.error(e.message || "Failed to remove key");
    }
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">Settings</h1>
      <p className="text-sm text-muted-foreground mb-8">Manage your account integrations and preferences.</p>

      {/* Stripe Integration */}
      <div className="bg-background border border-border rounded-sm p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-sm bg-accent/10 flex items-center justify-center">
            <Key className="w-5 h-5 text-accent" />
          </div>
          <div>
            <h2 className="text-base font-sans font-semibold text-foreground">Stripe Integration</h2>
            <p className="text-xs text-muted-foreground">Connect your Stripe account to collect payments from clients.</p>
          </div>
        </div>

        {/* Current status */}
        {checking ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Checking connection…
          </div>
        ) : keyStatus?.has_key ? (
          <div className="mb-6">
            <div className={`flex items-center gap-2 px-3 py-2.5 rounded-sm text-sm font-sans ${
              keyStatus.is_valid
                ? "bg-green-500/10 text-green-700 dark:text-green-400"
                : "bg-destructive/10 text-destructive"
            }`}>
              {keyStatus.is_valid ? (
                <><CheckCircle2 className="w-4 h-4" /> Stripe connected &amp; verified</>
              ) : (
                <><XCircle className="w-4 h-4" /> Stripe key saved but invalid — please update</>
              )}
            </div>
            {keyStatus.updated_at && (
              <p className="text-xs text-muted-foreground mt-2">
                Last updated: {new Date(keyStatus.updated_at).toLocaleDateString()}
              </p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mt-3 text-destructive hover:text-destructive"
              onClick={handleRemove}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Remove Key
            </Button>
          </div>
        ) : (
          <div className="mb-6 px-3 py-2.5 rounded-sm bg-muted text-sm text-muted-foreground">
            No Stripe key configured. Add your secret key below to start collecting payments.
          </div>
        )}

        {/* Input */}
        <div className="space-y-3">
          <Label htmlFor="stripe-key" className="text-sm font-sans font-medium">
            {keyStatus?.has_key ? "Update Stripe Secret Key" : "Stripe Secret Key"}
          </Label>
          <div className="relative">
            <Input
              id="stripe-key"
              type={showKey ? "text" : "password"}
              placeholder="sk_live_... or sk_test_..."
              value={stripeKey}
              onChange={(e) => setStripeKey(e.target.value)}
              className="pr-10 font-mono text-sm"
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Find your secret key in the{" "}
            <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer" className="text-accent underline hover:no-underline">
              Stripe Dashboard → API keys
            </a>. We validate and encrypt your key before storing.
          </p>
          <Button
            onClick={handleSave}
            disabled={!stripeKey.trim() || saving}
            className="mt-2"
          >
            {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Validating…</> : "Save & Validate Key"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;
