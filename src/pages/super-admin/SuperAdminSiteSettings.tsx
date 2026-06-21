import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Plus, X, Save, Mail, Building2 } from "lucide-react";

const SuperAdminSiteSettings = () => {
  const [emails, setEmails] = useState<string[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [orgId, setOrgId] = useState("");
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const [{ data: settings }, { data: orgData }] = await Promise.all([
        supabase.from("site_settings" as any).select("key, value") as any,
        supabase.from("organizations").select("id, name").order("name"),
      ]);

      if (settings) {
        const emailSetting = settings.find((s: any) => s.key === "form_notification_emails");
        const orgSetting = settings.find((s: any) => s.key === "default_lead_org_id");
        if (emailSetting?.value) {
          try { setEmails(JSON.parse(JSON.stringify(emailSetting.value))); } catch { }
        }
        if (orgSetting?.value) {
          const val = typeof orgSetting.value === "string" ? orgSetting.value.replace(/"/g, "") : String(orgSetting.value);
          setOrgId(val);
        }
      }
      if (orgData) setOrgs(orgData);
      setLoading(false);
    };
    load();
  }, []);

  const addEmail = () => {
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) return;
    if (emails.includes(trimmed)) { toast.error("Already added"); return; }
    setEmails([...emails, trimmed]);
    setNewEmail("");
  };

  const removeEmail = (email: string) => setEmails(emails.filter((e) => e !== email));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates = [
        (supabase.from("site_settings" as any).update({ value: JSON.stringify(emails) } as any).eq("key", "form_notification_emails") as any),
        (supabase.from("site_settings" as any).update({ value: JSON.stringify(orgId) } as any).eq("key", "default_lead_org_id") as any),
      ];
      await Promise.all(updates);
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save");
    }
    setSaving(false);
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Site Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">Configure where website form submissions are sent</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Mail className="w-4 h-4" /> Form Notification Recipients</CardTitle>
          <CardDescription>Email addresses that receive notifications when a lead submits a form on the website</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {emails.map((email) => (
              <span key={email} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium">
                {email}
                <button onClick={() => removeEmail(email)} className="hover:text-destructive"><X className="w-3.5 h-3.5" /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add email address…"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addEmail())}
              className="max-w-sm"
            />
            <Button variant="outline" size="sm" onClick={addEmail}><Plus className="w-4 h-4 mr-1" /> Add</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="w-4 h-4" /> Default Lead Organization</CardTitle>
          <CardDescription>Website form submissions will create leads under this organization's contacts</CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={orgId} onValueChange={setOrgId}>
            <SelectTrigger className="max-w-sm">
              <SelectValue placeholder="Select organization…" />
            </SelectTrigger>
            <SelectContent>
              {orgs.map((o) => (
                <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Button onClick={handleSave} disabled={saving}>
        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
        Save Settings
      </Button>
    </div>
  );
};

export default SuperAdminSiteSettings;
