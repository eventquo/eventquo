import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Loader2, Mail, RefreshCcw, Send, Eye, Edit3 } from "lucide-react";
import { toast } from "sonner";
import RichTextEditor from "@/components/admin/RichTextEditor";

interface Definition {
  key: string;
  category: string;
  label: string;
  description: string | null;
  default_subject: string;
  default_body_html: string;
  available_tokens: Array<{ key: string; description: string }>;
  sort_order: number;
}

interface Setting {
  id?: string;
  org_id: string;
  email_key: string;
  enabled: boolean;
  subject: string | null;
  body_html: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  portal: "Client Portal",
  invoices: "Invoices",
  bookings: "Bookings",
  forms: "Forms",
  itinerary: "Itinerary",
  vendors: "Companies",
  team: "Team",
  chat: "Chat",
};

const CATEGORY_ORDER = ["portal", "invoices", "bookings", "forms", "itinerary", "vendors", "team", "chat"];

export default function SystemEmailSettings() {
  const { orgId, loading: orgLoading } = useOrgId();
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [settings, setSettings] = useState<Record<string, Setting>>({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Definition | null>(null);
  const [pauseAll, setPauseAll] = useState(false);
  const [savingPause, setSavingPause] = useState(false);

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    const [defsRes, settingsRes, orgRes] = await Promise.all([
      supabase
        .from("system_email_definitions")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase
        .from("system_email_settings")
        .select("*")
        .eq("org_id", orgId),
      supabase
        .from("organizations")
        .select("automated_emails_paused")
        .eq("id", orgId)
        .maybeSingle(),
    ]);

    if (defsRes.error) {
      toast.error("Failed to load email definitions");
    } else {
      setDefinitions((defsRes.data || []) as unknown as Definition[]);
    }

    const map: Record<string, Setting> = {};
    (settingsRes.data || []).forEach((row: any) => {
      map[row.email_key] = row;
    });
    setSettings(map);
    setPauseAll(!!(orgRes.data as any)?.automated_emails_paused);
    setLoading(false);
  };

  const togglePauseAll = async (paused: boolean) => {
    if (!orgId) return;
    setSavingPause(true);
    const { error } = await supabase
      .from("organizations")
      .update({ automated_emails_paused: paused } as any)
      .eq("id", orgId);
    setSavingPause(false);
    if (error) {
      toast.error("Failed to update: " + error.message);
      return;
    }
    setPauseAll(paused);
    toast.success(
      paused
        ? "All automated emails paused. Planners can still send manual emails."
        : "Automated emails resumed.",
    );
  };

  useEffect(() => {
    if (orgId) load();
  }, [orgId]);

  const grouped = useMemo(() => {
    const out: Record<string, Definition[]> = {};
    definitions.forEach((d) => {
      if (!out[d.category]) out[d.category] = [];
      out[d.category].push(d);
    });
    return out;
  }, [definitions]);

  const isEnabled = (key: string) => settings[key]?.enabled ?? true;
  const isCustomized = (key: string) => {
    const s = settings[key];
    if (!s) return false;
    return Boolean(s.subject || s.body_html);
  };

  const upsertSetting = async (key: string, patch: Partial<Setting>) => {
    if (!orgId) return;
    const existing = settings[key];
    const next: Setting = {
      org_id: orgId,
      email_key: key,
      enabled: existing?.enabled ?? true,
      subject: existing?.subject ?? null,
      body_html: existing?.body_html ?? null,
      ...patch,
    };

    const { data, error } = await supabase
      .from("system_email_settings")
      .upsert(next, { onConflict: "org_id,email_key" })
      .select()
      .maybeSingle();

    if (error) {
      toast.error("Failed to save: " + error.message);
      return;
    }
    setSettings((prev) => ({ ...prev, [key]: data as Setting }));
  };

  const toggleEnabled = async (def: Definition, enabled: boolean) => {
    await upsertSetting(def.key, { enabled });
    toast.success(enabled ? `${def.label} enabled` : `${def.label} disabled`);
  };

  if (orgLoading || loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">System Emails</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Customize the automated emails your clients, companies, and team
            members receive. Toggle individual emails off, or click <strong>Edit</strong>
            {" "}to override the subject and body. Unedited emails use the default content.
          </p>
        </div>
      </div>

      <div className={`rounded-xl border p-4 flex items-start gap-4 ${pauseAll ? "border-amber-300 bg-amber-50/60" : "border-border/60 bg-card"}`}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
          <Mail className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">
            Pause all automated emails
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed max-w-2xl">
            Use this while migrating data into EventQuo so contacts, clients, companies,
            and team members don't receive any "you've been added" or other automated
            notifications. Planners can still send individual emails and links manually.
            {pauseAll && (
              <span className="block mt-1 font-medium text-amber-700">
                Currently paused — no automated emails will be sent for this account.
              </span>
            )}
          </p>
        </div>
        <div className="shrink-0">
          <Switch
            checked={pauseAll}
            disabled={savingPause}
            onCheckedChange={togglePauseAll}
          />
        </div>
      </div>

      {CATEGORY_ORDER.filter((c) => grouped[c]?.length).map((cat) => (
        <section key={cat} className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {CATEGORY_LABELS[cat] || cat}
            </h3>
            <div className="flex-1 h-px bg-border/50" />
          </div>

          <div className="rounded-xl border border-border/60 bg-card overflow-hidden divide-y divide-border/60">
            {grouped[cat].map((def) => (
              <div key={def.key} className="flex items-start gap-4 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Mail className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{def.label}</p>
                    {isCustomized(def.key) && (
                      <Badge variant="secondary" className="text-[10px] h-5">Customized</Badge>
                    )}
                    {!isEnabled(def.key) && (
                      <Badge variant="outline" className="text-[10px] h-5 text-muted-foreground">
                        Off
                      </Badge>
                    )}
                  </div>
                  {def.description && (
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {def.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Switch
                    checked={isEnabled(def.key)}
                    onCheckedChange={(v) => toggleEnabled(def, v)}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(def)}
                    className="gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {editing && (
        <SystemEmailEditor
          definition={editing}
          setting={settings[editing.key]}
          orgId={orgId!}
          open={Boolean(editing)}
          onClose={() => setEditing(null)}
          onSaved={(s) => {
            if (s) setSettings((prev) => ({ ...prev, [editing.key]: s }));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function SystemEmailEditor({
  definition,
  setting,
  orgId,
  open,
  onClose,
  onSaved,
}: {
  definition: Definition;
  setting?: Setting;
  orgId: string;
  open: boolean;
  onClose: () => void;
  onSaved: (s: Setting | null) => void;
}) {
  const [subject, setSubject] = useState(setting?.subject || definition.default_subject);
  const [body, setBody] = useState(setting?.body_html || definition.default_body_html);
  const [saving, setSaving] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewSubject, setPreviewSubject] = useState<string>("");
  const [tab, setTab] = useState("edit");
  const [testing, setTesting] = useState(false);
  const [orgBrand, setOrgBrand] = useState<{ name: string; logo_url: string | null; brand_color: string | null }>({
    name: "Your Organization",
    logo_url: null,
    brand_color: "#c9a96e",
  });

  useEffect(() => {
    setSubject(setting?.subject || definition.default_subject);
    setBody(setting?.body_html || definition.default_body_html);
  }, [definition.key, setting]);

  // Load org branding once for preview
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("organizations")
        .select("name, logo_url, brand_color")
        .eq("id", orgId)
        .maybeSingle();
      if (data) {
        setOrgBrand({
          name: (data as any).name || "Your Organization",
          logo_url: (data as any).logo_url || null,
          brand_color: (data as any).brand_color || "#c9a96e",
        });
      }
    })();
  }, [orgId]);

  const tokenOptions = (definition.available_tokens || []).map((t) => ({
    token: `{{${t.key}}}`,
    label: t.description || t.key,
  }));

  const handleSave = async () => {
    setSaving(true);
    const customSubject = subject.trim() === definition.default_subject.trim() ? null : subject;
    const customBody = body.trim() === definition.default_body_html.trim() ? null : body;

    const { data, error } = await supabase
      .from("system_email_settings")
      .upsert({
        org_id: orgId,
        email_key: definition.key,
        enabled: setting?.enabled ?? true,
        subject: customSubject,
        body_html: customBody,
      }, { onConflict: "org_id,email_key" })
      .select()
      .maybeSingle();

    setSaving(false);
    if (error) {
      toast.error("Save failed: " + error.message);
      return;
    }
    toast.success("Saved");
    onSaved(data as Setting);
  };

  const handleReset = async () => {
    if (!confirm(`Reset "${definition.label}" to default? Your custom subject and body will be discarded.`)) return;
    setSaving(true);
    const { data, error } = await supabase
      .from("system_email_settings")
      .upsert({
        org_id: orgId,
        email_key: definition.key,
        enabled: setting?.enabled ?? true,
        subject: null,
        body_html: null,
      }, { onConflict: "org_id,email_key" })
      .select()
      .maybeSingle();

    setSaving(false);
    if (error) {
      toast.error("Reset failed: " + error.message);
      return;
    }
    setSubject(definition.default_subject);
    setBody(definition.default_body_html);
    toast.success("Reset to default");
    onSaved(data as Setting);
  };

  const loadPreview = async () => {
    const sampleTokens: Record<string, string> = {
      client_first_name: "Alex",
      client_full_name: "Alex Morgan",
      vendor_name: "Bloom Floral Co.",
      trip_name: "Sample Wedding",
      amount: "$1,250.00",
      due_date: "January 15, 2026",
      package_type: "Premium Coverage",
      form_name: "Client Intake Form",
      invite_role: "admin",
      message_preview: "Hi! Just checking in about the timeline...",
      action_link: "https://eventquo.com/my-trips",
      org_name: orgBrand.name,
    };
    const sub = (tpl: string) =>
      tpl.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => sampleTokens[k] ?? "");

    setPreviewSubject(sub(subject));
    const innerHtml = sub(body);

    // Mirror the branded shell from supabase/functions/_shared/system-email.ts
    const escapeHtml = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const headerBlock = orgBrand.logo_url
      ? `<img src="${orgBrand.logo_url}" alt="${escapeHtml(orgBrand.name)}" style="max-height:56px;max-width:200px;display:block;margin:0 auto;" />`
      : `<p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:20px;font-weight:600;color:#131919;letter-spacing:0.5px;">${escapeHtml(orgBrand.name)}</p>`;

    setPreviewHtml(`<!DOCTYPE html><html><body style="margin:0;padding:0;background-color:#faf7f4;font-family:'Poppins',Arial,sans-serif;color:#131919;">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#faf7f4;padding:40px 16px;">
        <tr><td align="center">
          <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;background-color:#ffffff;border:1px solid #e2dad4;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:32px 32px 8px 32px;text-align:center;">
                ${headerBlock}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 32px 32px;font-family:'Poppins',Arial,sans-serif;font-size:14px;line-height:1.6;color:#4a4a4a;">
                ${innerHtml}
              </td>
            </tr>
          </table>
          <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;margin-top:16px;">
            <tr>
              <td style="text-align:center;padding:8px 16px;">
                <p style="margin:0;font-family:'Poppins',Arial,sans-serif;font-size:11px;color:#999999;">
                  © ${new Date().getFullYear()} ${escapeHtml(orgBrand.name)} · Powered by EventQuo
                </p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body></html>`);
  };

  useEffect(() => {
    if (tab === "preview") loadPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, subject, body, orgBrand]);

  const sendTest = async () => {
    setTesting(true);
    try {
      // Save first so the edge function picks up the latest version
      await supabase.from("system_email_settings").upsert({
        org_id: orgId,
        email_key: definition.key,
        enabled: true, // force enabled for the test
        subject: subject.trim() === definition.default_subject.trim() ? null : subject,
        body_html: body.trim() === definition.default_body_html.trim() ? null : body,
      }, { onConflict: "org_id,email_key" });

      const { data, error } = await supabase.functions.invoke("send-system-email", {
        body: { mode: "test", email_key: definition.key },
      });
      if (error) throw error;
      if (data?.skipped) {
        toast.warning(`Skipped: ${data.reason}`);
      } else if (data?.success) {
        toast.success("Test email sent — check your inbox");
      } else {
        toast.error("Send failed");
      }
    } catch (e: any) {
      toast.error(e.message || "Test send failed");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{definition.label}</SheetTitle>
          <SheetDescription>{definition.description}</SheetDescription>
        </SheetHeader>

        <Tabs value={tab} onValueChange={setTab} className="mt-6">
          <TabsList>
            <TabsTrigger value="edit" className="gap-1.5">
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-1.5">
              <Eye className="w-3.5 h-3.5" /> Preview
            </TabsTrigger>
          </TabsList>

          <TabsContent value="edit" className="space-y-5 mt-5">
            {tokenOptions.length > 0 && (
              <div>
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Available tokens
                </Label>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {tokenOptions.map((t) => (
                    <button
                      key={t.token}
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(t.token);
                        toast.success(`Copied ${t.token}`);
                      }}
                      className="px-2 py-1 rounded-md bg-muted text-xs font-mono hover:bg-muted/80 transition"
                      title={t.label}
                    >
                      {t.token}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5">
                  Click a token to copy, then paste into the subject or body.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="subject">Subject</Label>
              <Input
                id="subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={definition.default_subject}
              />
            </div>

            <div className="space-y-2">
              <Label>Body</Label>
              <RichTextEditor
                content={body}
                onChange={setBody}
                tokens={tokenOptions}
              />
            </div>
          </TabsContent>

          <TabsContent value="preview" className="space-y-4 mt-5">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Subject</p>
              <p className="text-sm font-medium">{previewSubject}</p>
            </div>
            {!orgBrand.logo_url && (
              <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                💡 No organization logo uploaded yet — your org name will show in the header instead. Upload one in <strong>Settings → Company</strong> to brand all system emails.
              </div>
            )}
            <div className="rounded-lg border overflow-hidden bg-white">
              <iframe
                title="email preview"
                srcDoc={previewHtml}
                className="w-full h-[500px] border-0"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Preview uses sample data and your org's branding. Tokens are replaced with example values.
            </p>
          </TabsContent>
        </Tabs>

        <SheetFooter className="mt-6 flex-col-reverse sm:flex-row gap-2 sm:justify-between sm:items-center">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleReset} disabled={saving} className="gap-1.5">
              <RefreshCcw className="w-3.5 h-3.5" /> Reset to default
            </Button>
            <Button variant="outline" size="sm" onClick={sendTest} disabled={testing} className="gap-1.5">
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send test to me
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Save changes
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
