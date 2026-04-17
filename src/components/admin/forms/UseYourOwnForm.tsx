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
import { Plus, Trash2, Copy, Check, Mail, Loader2, ArrowRight, Info } from "lucide-react";
import { toast } from "sonner";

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

const UseYourOwnForm = () => {
  const { orgId } = useOrgId();
  const [inboundId, setInboundId] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newField, setNewField] = useState<EQField>("first_name");

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      setLoading(true);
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
    })();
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

  const sampleSnippet = `To: ${inboundEmail}
Subject: New Lead from My Website

First_Name: Jane
Last_Name: Doe
Email: jane@example.com
Phone: (250) 555-1234
Event_Date: 2026-09-12
Event_Type: Wedding
Message: Hi! Looking for a planner for September.`;

  return (
    <div className="space-y-6">
      {/* Header / Inbound Email */}
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-icon-sky flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-semibold text-foreground">Your inbound lead address</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Forward your existing form notification emails to this address. EventQuo will parse them
              into contacts using the field map below.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <code className="flex-1 px-4 py-3 rounded-lg bg-muted/60 border border-border font-mono text-sm text-foreground select-all">
                {inboundEmail || "—"}
              </code>
              <Button variant="outline" onClick={copy} className="gap-2">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Mapping Tool */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border">
          <h3 className="text-base font-semibold text-foreground">Field mappings</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Tell EventQuo which labels in your external form correspond to which contact fields.
          </p>
        </div>

        {/* Add new mapping */}
        <div className="p-5 border-b border-border bg-muted/20">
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

        {/* Existing mappings */}
        {mappings.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-muted-foreground">
              No mappings yet. Add your first one above.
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
                    <SelectValue />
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

      {/* Snippet */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border flex items-start gap-3">
          <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-foreground">How to set it up</h3>
            <p className="text-xs text-muted-foreground mt-1">
              In your external form (Squarespace, Wix, Typeform, Gravity Forms, etc.), set the
              notification email recipient to your EventQuo inbound address. Each field should be on
              its own line as <code className="font-mono">Label: Value</code>.
            </p>
          </div>
        </div>
        <pre className="p-5 bg-muted/40 text-xs font-mono text-foreground overflow-x-auto whitespace-pre">
{sampleSnippet}
        </pre>
      </div>
    </div>
  );
};

export default UseYourOwnForm;
