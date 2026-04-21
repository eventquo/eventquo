import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Plus,
  Trash2,
  Copy,
  Check,
  Mail,
  Loader2,
  ArrowRight,
  Sparkles,
  ChevronDown,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import StartSyncWizard from "./StartSyncWizard";

const EVENTQUO_FIELDS = [
  { value: "first_name", label: "First Name" },
  { value: "last_name", label: "Last Name" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "event_date", label: "Event Date" },
  { value: "event_type", label: "Event Type" },
  { value: "company_name", label: "Company Name" },
  { value: "location", label: "Location" },
  { value: "notes", label: "Notes / Message" },
] as const;

type EQField = (typeof EVENTQUO_FIELDS)[number]["value"];

interface Mapping {
  id: string;
  external_label: string;
  eventquo_field: EQField;
}

const INBOUND_DOMAIN = "leads.eventquo.com";

const fieldLabel = (v: EQField) =>
  EVENTQUO_FIELDS.find((f) => f.value === v)?.label ?? v;

const UseYourOwnForm = () => {
  const { orgId } = useOrgId();
  const [inboundId, setInboundId] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newField, setNewField] = useState<EQField>("first_name");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const refresh = async () => {
    if (!orgId) return;
    const [orgRes, mapRes] = await Promise.all([
      supabase.from("organizations").select("org_inbound_id").eq("id", orgId).single(),
      (supabase.from("field_mappings" as any) as any)
        .select("id, external_label, eventquo_field")
        .eq("org_id", orgId)
        .order("created_at", { ascending: true }),
    ]);
    setInboundId((orgRes.data as any)?.org_inbound_id ?? null);
    setMappings((mapRes.data as Mapping[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const inboundEmail = inboundId ? `${inboundId}@${INBOUND_DOMAIN}` : "";

  const copy = async () => {
    if (!inboundEmail) return;
    await navigator.clipboard.writeText(inboundEmail);
    setCopied(true);
    toast.success("Email copied to clipboard");
    setTimeout(() => setCopied(false), 1800);
  };

  const addMapping = async () => {
    const label = newLabel.trim();
    if (!label) {
      toast.error("Enter the label your form uses");
      return;
    }
    if (!orgId) return;
    setSaving(true);
    const { data, error } = await (supabase.from("field_mappings" as any) as any)
      .insert({ org_id: orgId, external_label: label, eventquo_field: newField })
      .select()
      .single();
    setSaving(false);
    if (error) {
      toast.error(error.code === "23505" ? "That label is already mapped" : "Failed to add mapping");
      return;
    }
    setMappings((prev) => [...prev, data as Mapping]);
    setNewLabel("");
    setNewField("first_name");
    toast.success("Mapping added");
  };

  const removeMapping = async (id: string) => {
    setMappings((prev) => prev.filter((m) => m.id !== id));
    const { error } = await (supabase.from("field_mappings" as any) as any).delete().eq("id", id);
    if (error) toast.error("Failed to delete");
  };

  const updateMappingField = async (id: string, field: EQField) => {
    setMappings((prev) => prev.map((m) => (m.id === id ? { ...m, eventquo_field: field } : m)));
    await (supabase.from("field_mappings" as any) as any)
      .update({ eventquo_field: field })
      .eq("id", id);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header / Inbound Email + Start Sync CTA */}
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-icon-sky flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-foreground">Your inbound lead address</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Have your form's notification emails sent here. Click <strong>Start Sync</strong>,
              submit your form once, and we'll detect the fields for you to map.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-[220px] px-4 py-3 rounded-lg bg-muted/60 border border-border font-mono text-sm text-foreground select-all">
                {inboundEmail || "—"}
              </code>
              <Button variant="outline" onClick={copy} className="gap-2">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button
                onClick={() => setWizardOpen(true)}
                disabled={!inboundEmail}
                className="gap-2 bg-gradient-to-r from-primary to-accent hover:opacity-90 text-primary-foreground"
              >
                <Sparkles className="w-4 h-4" />
                Start Sync
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Mapped fields summary */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-foreground">Active field mappings</h3>
            <p className="text-xs text-muted-foreground mt-1">
              These determine how incoming form fields turn into EventQuo contacts.
            </p>
          </div>
          {mappings.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setWizardOpen(true)}
              className="gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" /> Re-detect
            </Button>
          )}
        </div>

        {mappings.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-12 h-12 rounded-full bg-muted/40 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-5 h-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-foreground font-medium">No mappings yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Click <strong>Start Sync</strong> above to send a sample submission — we'll detect every field for you.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {mappings.map((m) => (
              <li
                key={m.id}
                className="grid grid-cols-[1fr_auto_1fr_auto] gap-3 items-center px-5 py-3 hover:bg-muted/20 transition-colors"
              >
                <div className="px-3 py-2 rounded-md bg-muted/40 border border-border font-mono text-sm text-foreground truncate">
                  {m.external_label}
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground" />
                <Select
                  value={m.eventquo_field}
                  onValueChange={(v) => updateMappingField(m.id, v as EQField)}
                >
                  <SelectTrigger>
                    <SelectValue>{fieldLabel(m.eventquo_field)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {EVENTQUO_FIELDS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <button
                  onClick={() => removeMapping(m.id)}
                  className="text-muted-foreground hover:text-destructive transition-colors p-2 rounded-lg hover:bg-destructive/10"
                  aria-label="Remove mapping"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Advanced / manual */}
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <CollapsibleTrigger className="w-full flex items-center justify-between p-5 hover:bg-muted/20 transition-colors">
            <div className="flex items-center gap-3">
              <Settings2 className="w-4 h-4 text-muted-foreground" />
              <div className="text-left">
                <p className="text-sm font-semibold text-foreground">Manual mapping (advanced)</p>
                <p className="text-xs text-muted-foreground">
                  Add a mapping by hand if you already know the exact label.
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-muted-foreground transition-transform ${
                advancedOpen ? "rotate-180" : ""
              }`}
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="p-5 border-t border-border bg-muted/10">
              <div className="grid grid-cols-[1fr_auto_1fr_auto] gap-3 items-center">
                <Input
                  placeholder="Their form label (e.g. First_Name)"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addMapping();
                  }}
                />
                <ArrowRight className="w-4 h-4 text-muted-foreground" />
                <Select value={newField} onValueChange={(v) => setNewField(v as EQField)}>
                  <SelectTrigger>
                    <SelectValue placeholder="EventQuo field" />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENTQUO_FIELDS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={addMapping} disabled={saving} className="gap-2">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add
                </Button>
              </div>
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>

      <StartSyncWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        inboundEmail={inboundEmail}
        orgId={orgId || ""}
        onSaved={refresh}
      />
    </div>
  );
};

export default UseYourOwnForm;
