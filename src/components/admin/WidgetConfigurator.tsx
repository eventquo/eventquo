import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Copy, Plus, Trash2, Loader2, Eye, Code, Palette, Settings2, MessageSquareText, LifeBuoy, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface CustomField {
  id: string;
  label: string;
  type: "text" | "email" | "phone" | "select" | "textarea";
  required: boolean;
  options?: string[]; // for select type
}

interface WidgetConfig {
  id?: string;
  primary_color: string;
  icon_type: string;
  position: string;
  welcome_message: string;
  custom_fields: CustomField[];
}

const defaultConfig: WidgetConfig = {
  primary_color: "#c9a96e",
  icon_type: "chat-dots",
  position: "bottom-right",
  welcome_message: "Hi! How can we help you?",
  custom_fields: [],
};

const iconOptions = [
  { value: "chat-dots", label: "Chat Dots", Icon: MessageSquareText },
  { value: "life-preserver", label: "Life Preserver", Icon: LifeBuoy },
  { value: "envelope", label: "Envelope", Icon: Mail },
  { value: "telephone", label: "Telephone", Icon: Phone },
];

const positionOptions = [
  { value: "bottom-right", label: "Bottom Right" },
  { value: "bottom-left", label: "Bottom Left" },
];

const fieldTypes = [
  { value: "text", label: "Text" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "select", label: "Dropdown" },
  { value: "textarea", label: "Text Area" },
];

const WidgetConfigurator = () => {
  const { user } = useAuth();
  const [config, setConfig] = useState<WidgetConfig>(defaultConfig);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const init = async () => {
      if (!user) return;
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!roleData?.org_id) { setLoading(false); return; }
      setOrgId(roleData.org_id);

      const { data } = await supabase
        .from("widget_configs")
        .select("*")
        .eq("org_id", roleData.org_id)
        .maybeSingle();
      if (data) {
        setConfig({
          id: data.id,
          primary_color: data.primary_color,
          icon_type: data.icon_type,
          position: data.position,
          welcome_message: data.welcome_message,
          custom_fields: (data.custom_fields as unknown as CustomField[]) || [],
        });
      }
      setLoading(false);
    };
    init();
  }, [user]);

  const saveConfig = async () => {
    if (!orgId) return;
    setSaving(true);
    const payload = {
      org_id: orgId,
      primary_color: config.primary_color,
      icon_type: config.icon_type,
      position: config.position,
      welcome_message: config.welcome_message,
      custom_fields: JSON.parse(JSON.stringify(config.custom_fields)),
    };

    const { error } = config.id
      ? await supabase.from("widget_configs").update(payload).eq("id", config.id)
      : await supabase.from("widget_configs").insert(payload).select("id").single().then(({ data, error }) => {
          if (data) setConfig((prev) => ({ ...prev, id: data.id }));
          return { error };
        });

    if (error) toast.error("Failed to save config");
    else toast.success("Widget settings saved!");
    setSaving(false);
  };

  const addField = () => {
    setConfig((prev) => ({
      ...prev,
      custom_fields: [
        ...prev.custom_fields,
        { id: crypto.randomUUID(), label: "", type: "text", required: false },
      ],
    }));
  };

  const removeField = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      custom_fields: prev.custom_fields.filter((f) => f.id !== id),
    }));
  };

  const updateField = (id: string, updates: Partial<CustomField>) => {
    setConfig((prev) => ({
      ...prev,
      custom_fields: prev.custom_fields.map((f) => (f.id === id ? { ...f, ...updates } : f)),
    }));
  };

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  const embedCode = `<!-- Itinerary Assistant Chat Widget -->
<script>
(function() {
  var cfg = {
    orgId: "${orgId || "YOUR_ORG_ID"}",
    supabaseUrl: "${supabaseUrl}",
    supabaseKey: "${supabaseKey}",
    color: "${config.primary_color}",
    icon: "${config.icon_type}",
    position: "${config.position}",
    welcome: ${JSON.stringify(config.welcome_message)},
    fields: ${JSON.stringify(config.custom_fields.map(f => ({ label: f.label, type: f.type, required: f.required, options: f.options })))}
  };

  var s = document.createElement('script');
  s.src = '${window.location.origin}/widget.js';
  s.async = true;
  s.onload = function() { if(window.ItineraryAssistantWidget) window.ItineraryAssistantWidget.init(cfg); };
  document.body.appendChild(s);
})();
</script>`;

  const copyCode = () => {
    navigator.clipboard.writeText(embedCode);
    setCopied(true);
    toast.success("Embed code copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) return <div className="flex items-center gap-2 text-sm text-muted-foreground py-4"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>;

  return (
    <div className="space-y-6">
      <Tabs defaultValue="customize" className="w-full">
        <TabsList className="w-full justify-start bg-muted/50 border border-border rounded-sm mb-4">
          <TabsTrigger value="customize" className="flex items-center gap-2 text-sm font-sans">
            <Palette className="w-4 h-4" /> Customize
          </TabsTrigger>
          <TabsTrigger value="fields" className="flex items-center gap-2 text-sm font-sans">
            <Settings2 className="w-4 h-4" /> Custom Fields
          </TabsTrigger>
          <TabsTrigger value="code" className="flex items-center gap-2 text-sm font-sans">
            <Code className="w-4 h-4" /> Embed Code
          </TabsTrigger>
          <TabsTrigger value="preview" className="flex items-center gap-2 text-sm font-sans">
            <Eye className="w-4 h-4" /> Preview
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customize">
          <div className="bg-background border border-border rounded-sm p-6 space-y-5">
            <div>
              <Label className="text-sm font-sans font-medium">Primary Color</Label>
              <div className="flex items-center gap-3 mt-1.5">
                <input
                  type="color"
                  value={config.primary_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, primary_color: e.target.value }))}
                  className="w-10 h-10 rounded-sm border border-border cursor-pointer"
                />
                <Input
                  value={config.primary_color}
                  onChange={(e) => setConfig((prev) => ({ ...prev, primary_color: e.target.value }))}
                  className="w-32 font-mono text-sm"
                />
              </div>
            </div>

            <div>
              <Label className="text-sm font-sans font-medium">Icon</Label>
              <Select value={config.icon_type} onValueChange={(v) => setConfig((prev) => ({ ...prev, icon_type: v }))}>
                <SelectTrigger className="mt-1.5 w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {iconOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      <span className="flex items-center gap-2">
                        <o.Icon className="w-4 h-4" /> {o.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-sans font-medium">Position</Label>
              <Select value={config.position} onValueChange={(v) => setConfig((prev) => ({ ...prev, position: v }))}>
                <SelectTrigger className="mt-1.5 w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {positionOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm font-sans font-medium">Welcome Message</Label>
              <Input
                value={config.welcome_message}
                onChange={(e) => setConfig((prev) => ({ ...prev, welcome_message: e.target.value }))}
                className="mt-1.5"
                placeholder="Hi! How can we help you?"
              />
            </div>

            <Button onClick={saveConfig} disabled={saving}>
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</> : "Save Settings"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="fields">
          <div className="bg-background border border-border rounded-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-sans font-semibold text-foreground">Custom Fields</p>
                <p className="text-xs text-muted-foreground">Add fields to collect additional info before chat starts. Name and Email are always included.</p>
              </div>
              <Button variant="outline" size="sm" onClick={addField}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Field
              </Button>
            </div>

            {config.custom_fields.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No custom fields added. The default form collects Name and Email.</p>
            ) : (
              <div className="space-y-3">
                {config.custom_fields.map((field) => (
                  <div key={field.id} className="p-3 bg-muted/50 rounded-sm border border-border space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 grid grid-cols-3 gap-3">
                        <div>
                          <Label className="text-xs">Label</Label>
                          <Input
                            value={field.label}
                            onChange={(e) => updateField(field.id, { label: e.target.value })}
                            placeholder="e.g. Company Name"
                            className="mt-1 text-sm"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Type</Label>
                          <Select value={field.type} onValueChange={(v) => updateField(field.id, { type: v as CustomField["type"] })}>
                            <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {fieldTypes.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-end gap-3">
                          <label className="flex items-center gap-2 text-xs cursor-pointer mb-2">
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(e) => updateField(field.id, { required: e.target.checked })}
                              className="rounded"
                            />
                            Required
                          </label>
                        </div>
                      </div>
                      <button onClick={() => removeField(field.id)} className="mt-5 text-muted-foreground hover:text-destructive">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {field.type === "select" && (
                      <div className="space-y-2">
                        <Label className="text-xs">Options</Label>
                        {(field.options || []).map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <Input
                              value={opt}
                              onChange={(e) => {
                                const updated = [...(field.options || [])];
                                updated[idx] = e.target.value;
                                updateField(field.id, { options: updated });
                              }}
                              placeholder={`Option ${idx + 1}`}
                              className="text-sm"
                            />
                            <button
                              onClick={() => {
                                const updated = (field.options || []).filter((_, i) => i !== idx);
                                updateField(field.id, { options: updated });
                              }}
                              className="text-muted-foreground hover:text-destructive shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => updateField(field.id, { options: [...(field.options || []), ""] })}
                        >
                          <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Option
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Button onClick={saveConfig} disabled={saving}>
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving…</> : "Save Fields"}
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="code">
          <div className="bg-background border border-border rounded-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-sans font-semibold text-foreground">Embed Code</p>
                <p className="text-xs text-muted-foreground">Copy this code and paste it before the closing &lt;/body&gt; tag on your website.</p>
              </div>
              <Button variant="outline" size="sm" onClick={copyCode}>
                <Copy className="w-3.5 h-3.5 mr-1.5" /> {copied ? "Copied!" : "Copy Code"}
              </Button>
            </div>
            <pre className="bg-muted p-4 rounded-sm text-xs font-mono overflow-x-auto whitespace-pre-wrap text-foreground border border-border">
              {embedCode}
            </pre>
          </div>
        </TabsContent>

        <TabsContent value="preview">
          <div className="bg-background border border-border rounded-sm p-6">
            <p className="text-sm font-sans font-semibold text-foreground mb-4">Widget Preview</p>
            <div className="relative bg-muted/30 rounded-sm border border-border h-[400px] overflow-hidden">
              {/* Simulated website background */}
              <div className="p-6 text-muted-foreground text-sm">
                <div className="h-4 bg-muted rounded w-3/4 mb-3"></div>
                <div className="h-4 bg-muted rounded w-1/2 mb-3"></div>
                <div className="h-4 bg-muted rounded w-2/3 mb-6"></div>
                <div className="h-32 bg-muted rounded w-full mb-3"></div>
                <div className="h-4 bg-muted rounded w-1/3"></div>
              </div>

              {/* Widget button preview */}
              <div
                className={`absolute ${config.position === "bottom-left" ? "left-4" : "right-4"} bottom-4`}
              >
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center shadow-lg cursor-pointer text-white text-xl"
                  style={{ backgroundColor: config.primary_color }}
                >
                  {(() => {
                    const selected = iconOptions.find(o => o.value === config.icon_type);
                    const IconComp = selected?.Icon || MessageSquareText;
                    return <IconComp className="w-6 h-6" />;
                  })()}
                </div>
              </div>

              {/* Sample chat popup */}
              <div
                className={`absolute ${config.position === "bottom-left" ? "left-4" : "right-4"} bottom-20 w-72 bg-background rounded-lg shadow-xl border border-border overflow-hidden`}
              >
                <div className="p-3 text-white text-sm font-sans font-semibold" style={{ backgroundColor: config.primary_color }}>
                  Chat with us
                </div>
                <div className="p-3 space-y-2 text-xs">
                  <div className="bg-muted p-2 rounded text-foreground">{config.welcome_message}</div>
                  <div className="space-y-1.5 mt-2">
                    <input placeholder="Name *" className="w-full px-2 py-1.5 border border-border rounded text-xs bg-background" disabled />
                    <input placeholder="Email *" className="w-full px-2 py-1.5 border border-border rounded text-xs bg-background" disabled />
                    {config.custom_fields.map((f) => (
                      <input key={f.id} placeholder={`${f.label}${f.required ? " *" : ""}`} className="w-full px-2 py-1.5 border border-border rounded text-xs bg-background" disabled />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default WidgetConfigurator;
