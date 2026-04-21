import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Copy, Check, Eye, EyeOff, Link2, Loader2, KeyRound, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import ProviderSetupGuides from "./ProviderSetupGuides";

interface WebhookSourceCardProps {
  orgId: string;
}

const WEBHOOK_URL = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/webhook-lead`;

// Generates a URL-safe random key
function generateKey() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return "wk_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const WebhookSourceCard = ({ orgId }: WebhookSourceCardProps) => {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [keyId, setKeyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      setLoading(true);
      // Look for an existing org-level key (no form_source_id)
      const { data: existing } = await (supabase.from("webhook_keys" as any) as any)
        .select("id, api_key, is_active")
        .eq("org_id", orgId)
        .is("form_source_id", null)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing) {
        setApiKey(existing.api_key);
        setKeyId(existing.id);
      } else {
        const newKey = generateKey();
        const { data: created, error } = await (supabase.from("webhook_keys" as any) as any)
          .insert({
            org_id: orgId,
            api_key: newKey,
            label: "Default webhook key",
            is_active: true,
          })
          .select("id, api_key")
          .single();
        if (error) {
          toast.error("Failed to provision API key");
        } else if (created) {
          setApiKey(created.api_key);
          setKeyId(created.id);
        }
      }
      setLoading(false);
    })();
  }, [orgId]);

  const copy = async (text: string, key: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const rotateKey = async () => {
    if (!keyId) return;
    if (!window.confirm("Rotate the API key? Existing integrations using the old key will stop working until you update them.")) return;
    setRotating(true);
    const newKey = generateKey();
    const { error } = await (supabase.from("webhook_keys" as any) as any)
      .update({ api_key: newKey, updated_at: new Date().toISOString() })
      .eq("id", keyId);
    setRotating(false);
    if (error) {
      toast.error("Failed to rotate key");
    } else {
      setApiKey(newKey);
      setRevealed(true);
      toast.success("API key rotated");
    }
  };

  const masked = apiKey ? apiKey.slice(0, 6) + "•".repeat(Math.max(0, apiKey.length - 6)) : "";

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-icon-lavender flex items-center justify-center shrink-0">
          <Link2 className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-foreground">Webhook</h3>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-accent/15 text-accent uppercase tracking-wide">
              Recommended
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Best for modern form builders. Instant, no DNS setup, free.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Quick URL (key included — easiest, paste into any form builder)
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 px-3 py-2 rounded-md bg-primary/5 border border-primary/30 font-mono text-[11px] text-foreground select-all truncate">
                {apiKey ? `${WEBHOOK_URL}?key=${revealed ? apiKey : "•••••••••"}` : WEBHOOK_URL}
              </code>
              <Button
                variant="default"
                size="sm"
                onClick={() => apiKey && copy(`${WEBHOOK_URL}?key=${apiKey}`, "fullurl")}
                className="gap-1.5 shrink-0"
              >
                {copiedKey === "fullurl" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Works with Jotform, Google Forms, Tally, Zapier — no header configuration needed.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              POST URL (use with <code className="font-mono">x-api-key</code> header)
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 px-3 py-2 rounded-md bg-muted/60 border border-border font-mono text-[11px] text-foreground select-all truncate">
                {WEBHOOK_URL}
              </code>
              <Button variant="outline" size="sm" onClick={() => copy(WEBHOOK_URL, "url")} className="gap-1.5 shrink-0">
                {copiedKey === "url" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <KeyRound className="w-3 h-3" /> API Key
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 px-3 py-2 rounded-md bg-muted/60 border border-border font-mono text-[11px] text-foreground select-all truncate">
                {revealed ? apiKey : masked}
              </code>
              <Button variant="outline" size="sm" onClick={() => setRevealed((v) => !v)} className="shrink-0">
                {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </Button>
              <Button variant="outline" size="sm" onClick={() => apiKey && copy(apiKey, "key")} className="gap-1.5 shrink-0">
                {copiedKey === "key" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </Button>
              <Button variant="ghost" size="sm" onClick={rotateKey} disabled={rotating} className="shrink-0" title="Rotate key">
                {rotating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              </Button>
            </div>
          </div>

          <div className="pt-2 border-t border-border">
            {apiKey && <ProviderSetupGuides webhookUrl={WEBHOOK_URL} apiKey={apiKey} />}
          </div>
        </>
      )}
    </div>
  );
};

export default WebhookSourceCard;
