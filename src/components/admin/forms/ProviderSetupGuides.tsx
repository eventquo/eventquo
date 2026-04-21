import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Copy, Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";

interface ProviderSetupGuidesProps {
  webhookUrl: string;
  apiKey: string;
}

type Provider = "jotform" | "typeform" | "google_forms" | "tally" | "fillout" | "zapier" | "curl";

const PROVIDERS: { value: Provider; label: string }[] = [
  { value: "jotform", label: "Jotform" },
  { value: "typeform", label: "Typeform" },
  { value: "google_forms", label: "Google Forms" },
  { value: "tally", label: "Tally" },
  { value: "fillout", label: "Fillout" },
  { value: "zapier", label: "Zapier / Make" },
  { value: "curl", label: "cURL (generic)" },
];

const ProviderSetupGuides = ({ webhookUrl, apiKey }: ProviderSetupGuidesProps) => {
  const [provider, setProvider] = useState<Provider>("jotform");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = async (text: string, key: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const renderSnippet = (id: string, code: string) => (
    <div className="relative">
      <pre className="text-[11px] font-mono bg-muted/60 border border-border rounded-md p-3 overflow-x-auto whitespace-pre text-foreground">
{code}
      </pre>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => copy(code, id)}
        className="absolute top-1.5 right-1.5 h-6 px-2 gap-1 text-[11px]"
      >
        {copiedKey === id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      </Button>
    </div>
  );

  const guides: Record<Provider, { steps: string[]; snippet?: { id: string; code: string }; docUrl?: string }> = {
    jotform: {
      steps: [
        "In Jotform, open your form → Settings → Integrations → search for Webhooks.",
        "Paste the URL above and click Add Webhook.",
        "Click Advanced → Add Custom Header → Name: x-api-key, Value: (paste your key above).",
      ],
      docUrl: "https://www.jotform.com/help/webhooks/",
    },
    typeform: {
      steps: [
        "Open your Typeform → Connect → Webhooks → Add a webhook.",
        "Paste the URL. Typeform sends signed requests — also add a custom header x-api-key with your key.",
      ],
      docUrl: "https://www.typeform.com/help/a/getting-started-with-webhooks-360029573471/",
    },
    google_forms: {
      steps: [
        "In your Google Form → ⋮ → Script editor.",
        "Paste the snippet below, replacing nothing (URL + key are baked in).",
        "Triggers (clock icon) → Add Trigger → onSubmit → On form submit.",
      ],
      snippet: {
        id: "gf",
        code: `function onSubmit(e) {
  const items = e.response.getItemResponses();
  const payload = {};
  items.forEach(it => { payload[it.getItem().getTitle()] = it.getResponse(); });
  UrlFetchApp.fetch("${webhookUrl}", {
    method: "post",
    contentType: "application/json",
    headers: { "x-api-key": "${apiKey}" },
    payload: JSON.stringify(payload),
  });
}`,
      },
    },
    tally: {
      steps: [
        "In Tally → your form → Integrations → Webhook → Connect.",
        "Paste the URL. Tally lets you add custom headers — add x-api-key with your key.",
      ],
      docUrl: "https://tally.so/help/webhooks",
    },
    fillout: {
      steps: [
        "In Fillout → Integrate → Webhook → Add webhook.",
        "Paste the URL. Add header x-api-key with your key.",
      ],
      docUrl: "https://www.fillout.com/help/webhook",
    },
    zapier: {
      steps: [
        "Trigger: any form (Typeform, Google Forms, etc.).",
        "Action: Webhooks by Zapier → POST.",
        "URL: paste above. Payload type: JSON. Headers: x-api-key = (your key). Data: map your form fields.",
      ],
    },
    curl: {
      steps: [
        "Use this to test from your terminal — replace the JSON body with any field/value pairs.",
      ],
      snippet: {
        id: "curl",
        code: `curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{"first_name":"Jane","last_name":"Doe","email":"jane@test.com","phone":"5551234"}'`,
      },
    },
  };

  const g = guides[provider];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground shrink-0">
          Setup for
        </span>
        <Select value={provider} onValueChange={(v) => setProvider(v as Provider)}>
          <SelectTrigger className="h-8 text-xs flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROVIDERS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ol className="space-y-1.5 text-xs text-foreground">
        {g.steps.map((s, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 w-4 h-4 rounded-full bg-primary/10 text-primary text-[10px] font-semibold flex items-center justify-center mt-0.5">
              {i + 1}
            </span>
            <span className="text-muted-foreground leading-relaxed">{s}</span>
          </li>
        ))}
      </ol>

      {g.snippet && renderSnippet(g.snippet.id, g.snippet.code)}

      {g.docUrl && (
        <a
          href={g.docUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
        >
          Official docs <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );
};

export default ProviderSetupGuides;
