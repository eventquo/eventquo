import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Copy, Check, Mail, Loader2, ArrowRight, Sparkles, Plus, Pencil, Trash2, AtSign, Tag as TagIcon, Inbox, Zap, Link2,
} from "lucide-react";
import { toast } from "sonner";
import StartSyncWizard, { type FormSource } from "./StartSyncWizard";
import { useQuos } from "@/hooks/useQuos";
import WebhookSourceCard from "./WebhookSourceCard";

type Channel = "webhook" | "email";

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
  form_source_id: string;
  external_label: string;
  eventquo_field: EQField;
}

interface Tag {
  id: string;
  name: string;
  color: string;
}

const INBOUND_DOMAIN = "leads.eventquo.com";

const fieldLabel = (v: EQField) =>
  EVENTQUO_FIELDS.find((f) => f.value === v)?.label ?? v;

const UseYourOwnForm = () => {
  const { orgId } = useOrgId();
  const [inboundId, setInboundId] = useState<string | null>(null);
  const [sources, setSources] = useState<FormSource[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<FormSource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FormSource | null>(null);
  const [startingNew, setStartingNew] = useState(false);
  const [wizardChannel, setWizardChannel] = useState<Channel>("webhook");
  const { deductQuos } = useQuos();

  const handleAddSource = async (channel: Channel) => {
    if (channel === "email" && !inboundEmail) return;
    if (startingNew) return;
    setStartingNew(true);
    try {
      // Webhooks are free; only the email setup wizard costs 1 Quo.
      if (channel === "email") {
        const ok = await deductQuos("form_source_add", 1);
        if (!ok) {
          toast.error("Not enough Quos. Top up to use the Email Setup Wizard.");
          return;
        }
      }
      setWizardChannel(channel);
      setEditingSource(null);
      setWizardOpen(true);
    } finally {
      setStartingNew(false);
    }
  };

  const refresh = async () => {
    if (!orgId) return;
    const [orgRes, srcRes, mapRes, tagRes] = await Promise.all([
      supabase.from("organizations").select("org_inbound_id").eq("id", orgId).single(),
      (supabase.from("form_sources" as any) as any)
        .select("id, name, source_value, match_sender, auto_tag_ids, is_default")
        .eq("org_id", orgId)
        .order("is_default", { ascending: false })
        .order("name", { ascending: true }),
      (supabase.from("field_mappings" as any) as any)
        .select("id, form_source_id, external_label, eventquo_field")
        .eq("org_id", orgId)
        .order("created_at", { ascending: true }),
      supabase.from("tags").select("id, name, color").eq("org_id", orgId),
    ]);
    setInboundId((orgRes.data as any)?.org_inbound_id ?? null);
    setSources((srcRes.data as FormSource[]) || []);
    setMappings((mapRes.data as Mapping[]) || []);
    setTags((tagRes.data as Tag[]) || []);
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

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await (supabase.from("form_sources" as any) as any)
      .delete()
      .eq("id", deleteTarget.id);
    if (error) {
      toast.error("Failed to delete source");
    } else {
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
      refresh();
    }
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
      {/* Two-channel chooser */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Webhook column */}
        <div className="space-y-3">
          {orgId && <WebhookSourceCard orgId={orgId} />}
          <Button
            onClick={() => handleAddSource("webhook")}
            disabled={startingNew}
            size="lg"
            className="w-full gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-md rounded-lg"
          >
            {startingNew && wizardChannel === "webhook" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            Add Webhook Source
            <span className="ml-1 inline-flex items-center gap-1 bg-emerald-400/20 text-emerald-50 px-1.5 py-0.5 rounded-md text-[11px] font-semibold">
              Free
            </span>
          </Button>
        </div>

        {/* Email column */}
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-icon-sky flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">Email Forwarding</h3>
                  <Badge variant="secondary" className="text-[9px] uppercase tracking-wide bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20">
                    Active
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Forward leads from any directory (WeddingWire, The Knot, Zola) to your unique address. Powered by your own domain — no third-party email parser required.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Forwarding address
              </label>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-3 py-2 rounded-md bg-muted/60 border border-border font-mono text-[11px] text-foreground select-all truncate">
                  {inboundEmail || "—"}
                </code>
                <Button variant="outline" size="sm" onClick={copy} className="gap-1.5 shrink-0" disabled={!inboundEmail}>
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Set this as the recipient for your form's notification emails, or auto-forward from another inbox.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Button
              onClick={() => handleAddSource("email")}
              disabled={!inboundEmail || startingNew}
              size="lg"
              variant="outline"
              className="w-full gap-2 border-dashed"
            >
              {startingNew && wizardChannel === "email" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Use the Email Setup Wizard
              <span className="ml-1 inline-flex items-center gap-1 bg-muted px-1.5 py-0.5 rounded-md text-[11px] font-semibold text-muted-foreground">
                <Zap className="w-3 h-3" /> 1
              </span>
            </Button>
            <p className="text-[11px] text-muted-foreground text-center">
              30-second setup — we'll auto-map fields from a sample email.
            </p>
          </div>
        </div>
      </div>

      {/* Sources list */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">Connected Form Sources</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            One per external form. Each source can have its own field mappings, auto-tags, and routing.
          </p>
        </div>

        {sources.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
            <div className="w-12 h-12 rounded-full bg-muted/40 flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-5 h-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-foreground font-medium">No form sources yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Pick a channel above and click <strong>Add Source</strong> to connect your first external form.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {sources.map((source) => {
              const sourceMappings = mappings.filter((m) => m.form_source_id === source.id);
              const sourceTags = (source.auto_tag_ids || [])
                .map((id) => tags.find((t) => t.id === id))
                .filter(Boolean) as Tag[];

              return (
                <div key={source.id} className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="p-5 border-b border-border bg-muted/10">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-semibold text-foreground">{source.name}</h4>
                          {source.is_default && (
                            <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">Default</Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                          {source.match_sender ? (
                            <span className="inline-flex items-center gap-1.5">
                              <AtSign className="w-3 h-3" />
                              <code className="font-mono text-[11px] text-foreground">{source.match_sender}</code>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 italic">
                              <AtSign className="w-3 h-3" /> No sender filter
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            Source: <strong className="text-foreground font-medium">{source.source_value || source.name}</strong>
                          </span>
                        </div>
                        {sourceTags.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1.5 mt-2">
                            <TagIcon className="w-3 h-3 text-muted-foreground" />
                            {sourceTags.map((t) => (
                              <Badge key={t.id} style={{ backgroundColor: t.color, color: "white" }} className="border-0 text-[10px]">
                                {t.name}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setEditingSource(source); setWizardOpen(true); }}
                          className="gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(source)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {sourceMappings.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      <Inbox className="w-5 h-5 mx-auto mb-2 text-muted-foreground/60" />
                      No fields mapped yet. Click <strong>Edit</strong> to send a test and map them.
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {sourceMappings.map((m) => (
                        <li
                          key={m.id}
                          className="grid grid-cols-[1fr_auto_1fr_auto] gap-3 items-center px-5 py-2.5 hover:bg-muted/20 transition-colors"
                        >
                          <div className="px-3 py-1.5 rounded-md bg-muted/40 border border-border font-mono text-xs text-foreground truncate">
                            {m.external_label}
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                          <Select
                            value={m.eventquo_field}
                            onValueChange={(v) => updateMappingField(m.id, v as EQField)}
                          >
                            <SelectTrigger className="h-8 text-xs">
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
                            className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-md hover:bg-destructive/10"
                            aria-label="Remove mapping"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <StartSyncWizard
        open={wizardOpen}
        onClose={() => { setWizardOpen(false); setEditingSource(null); }}
        inboundEmail={inboundEmail}
        orgId={orgId || ""}
        onSaved={refresh}
        existingSource={editingSource}
        channel={editingSource ? "email" : wizardChannel}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleteTarget?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the source and all of its field mappings. Existing contacts won't be affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default UseYourOwnForm;
