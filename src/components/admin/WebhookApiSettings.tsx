import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, RefreshCw, Plus, Trash2, Webhook, Check, Code } from "lucide-react";
import { cn } from "@/lib/utils";

interface WebhookKey {
  id: string;
  api_key: string;
  label: string;
  is_active: boolean;
  created_at: string;
}

const WebhookApiSettings = () => {
  const { orgId } = useOrgId();
  const [keys, setKeys] = useState<WebhookKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [showKey, setShowKey] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [showDocs, setShowDocs] = useState(false);

  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/webhook-lead`;

  const fetchKeys = async () => {
    if (!orgId) return;
    const { data } = await (supabase
      .from("webhook_keys" as any)
      .select("*")
      .order("created_at", { ascending: true }) as any);
    setKeys((data as WebhookKey[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchKeys();
  }, [orgId]);

  const createKey = async () => {
    if (!orgId) return;
    const { error } = await (supabase
      .from("webhook_keys" as any)
      .insert({ label: `Key ${keys.length + 1}` } as any) as any);
    if (error) {
      toast.error("Failed to create API key");
      return;
    }
    toast.success("API key created");
    fetchKeys();
  };

  const deleteKey = async (id: string) => {
    if (!window.confirm("Delete this API key? Any integrations using it will stop working.")) return;
    await (supabase.from("webhook_keys" as any).delete().eq("id", id) as any);
    toast.success("API key deleted");
    fetchKeys();
  };

  const toggleKey = async (id: string, active: boolean) => {
    await (supabase.from("webhook_keys" as any).update({ is_active: !active } as any).eq("id", id) as any);
    toast.success(active ? "Key deactivated" : "Key activated");
    fetchKeys();
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(null), 2000);
  };

  const maskKey = (key: string) => key.slice(0, 8) + "••••••••••••••••" + key.slice(-4);

  const curlExample = keys[0]
    ? `curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${keys[0].api_key}" \\
  -d '{
    "first_name": "Jane",
    "last_name": "Doe",
    "email": "jane@example.com",
    "phone": "+1234567890",
    "source": "website",
    "notes": "Interested in wedding planning",
    "company_name": "Acme Corp",
    "location": "New York"
  }'`
    : "";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Webhook className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Lead Webhook</h3>
            <p className="text-xs text-muted-foreground">Create leads from external services via API</p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={createKey} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" /> New Key
        </Button>
      </div>

      {/* Webhook URL */}
      <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Webhook URL</label>
        <div className="flex items-center gap-2">
          <Input
            readOnly
            value={webhookUrl}
            className="font-mono text-xs bg-background"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => copyToClipboard(webhookUrl, "url")}
            className="shrink-0"
          >
            {copied === "url" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Send a <code className="px-1 py-0.5 bg-muted rounded text-[10px]">POST</code> request to this URL with the <code className="px-1 py-0.5 bg-muted rounded text-[10px]">x-api-key</code> header.
        </p>
      </div>

      {/* API Keys */}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : keys.length === 0 ? (
        <div className="text-center py-8 border-2 border-dashed rounded-lg">
          <Webhook className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No API keys yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {keys.map((k) => (
            <div key={k.id} className="flex items-center gap-3 p-3 rounded-lg border bg-background">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-foreground">{k.label}</span>
                  <Badge variant={k.is_active ? "default" : "secondary"} className="text-[10px]">
                    {k.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="text-xs font-mono text-muted-foreground truncate">
                  {showKey[k.id] ? k.api_key : maskKey(k.api_key)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setShowKey((prev) => ({ ...prev, [k.id]: !prev[k.id] }))}
                  title={showKey[k.id] ? "Hide" : "Reveal"}
                >
                  {showKey[k.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => copyToClipboard(k.api_key, k.id)}
                >
                  {copied === k.id ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => toggleKey(k.id, k.is_active)}
                  title={k.is_active ? "Deactivate" : "Activate"}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => deleteKey(k.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Documentation */}
      <div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setShowDocs(!showDocs)}
        >
          <Code className="w-3.5 h-3.5" /> {showDocs ? "Hide" : "Show"} API Docs
        </Button>
      </div>

      {showDocs && (
        <div className="rounded-lg border bg-muted/30 p-4 space-y-4">
          <h4 className="text-sm font-semibold text-foreground">API Documentation</h4>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Request Headers</p>
            <div className="bg-background rounded-md p-3 text-xs font-mono space-y-1">
              <p><span className="text-primary">Content-Type:</span> application/json</p>
              <p><span className="text-primary">x-api-key:</span> your_api_key_here</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Request Body</p>
            <div className="bg-background rounded-md p-3 text-xs font-mono">
              <pre className="whitespace-pre-wrap text-foreground">{JSON.stringify({
                first_name: "Jane (required)",
                last_name: "Doe",
                email: "jane@example.com",
                phone: "+1234567890",
                source: "website",
                notes: "Interested in wedding planning",
                company_name: "Acme Corp",
                location: "New York",
              }, null, 2)}</pre>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Responses</p>
            <div className="space-y-1 text-xs">
              <p><Badge variant="default" className="text-[10px] mr-2">201</Badge> Lead created successfully</p>
              <p><Badge variant="secondary" className="text-[10px] mr-2">400</Badge> Missing required fields or invalid JSON</p>
              <p><Badge variant="secondary" className="text-[10px] mr-2">401</Badge> Missing API key</p>
              <p><Badge variant="destructive" className="text-[10px] mr-2">403</Badge> Invalid or inactive API key</p>
              <p><Badge variant="secondary" className="text-[10px] mr-2">409</Badge> Contact with email already exists</p>
            </div>
          </div>

          {curlExample && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">cURL Example</p>
                <Button size="sm" variant="ghost" className="h-6 text-[10px] gap-1" onClick={() => copyToClipboard(curlExample, "curl")}>
                  {copied === "curl" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy
                </Button>
              </div>
              <div className="bg-background rounded-md p-3">
                <pre className="text-xs font-mono text-foreground whitespace-pre-wrap break-all">{curlExample}</pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default WebhookApiSettings;
