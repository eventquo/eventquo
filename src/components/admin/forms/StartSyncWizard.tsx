import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Loader2, Copy, Check, Mail, Sparkles, ArrowRight, CheckCircle2, Inbox, XCircle, Tag as TagIcon, AtSign, Search, X, Plus,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import { cn } from "@/lib/utils";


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

type EQField = (typeof EVENTQUO_FIELDS)[number]["value"] | "ignore";

function autoSuggest(label: string): EQField {
  const l = label.toLowerCase().replace(/[_\-\s]/g, "");
  if (/^firstname|fname|givenname$/.test(l)) return "first_name";
  if (/^lastname|lname|surname|familyname$/.test(l)) return "last_name";
  if (l === "name" || l === "fullname") return "first_name";
  if (l.includes("email") || l === "mail") return "email";
  if (l.includes("phone") || l === "tel" || l === "mobile" || l === "cell") return "phone";
  if (l.includes("eventdate") || l === "date" || l.includes("weddingdate")) return "event_date";
  if (l.includes("eventtype") || l === "type" || l === "occasion") return "event_type";
  if (l.includes("company") || l === "business" || l === "organization") return "company_name";
  if (l.includes("location") || l === "venue" || l === "city" || l === "address") return "location";
  if (l.includes("message") || l.includes("note") || l.includes("comment") || l.includes("detail")) return "notes";
  return "ignore";
}

export interface FormSource {
  id: string;
  name: string;
  source_value: string | null;
  match_sender: string | null;
  auto_tag_ids: string[];
  is_default: boolean;
}

interface Tag {
  id: string;
  name: string;
  color: string;
  group_id: string | null;
}

interface StartSyncWizardProps {
  open: boolean;
  onClose: () => void;
  inboundEmail: string;
  orgId: string;
  onSaved: () => void;
  existingSource?: FormSource | null;
  channel?: "email" | "webhook";
}

type Step = "details" | "instructions" | "listening" | "mapping" | "saved";

interface MappingRow {
  label: string;
  sample: string;
  field: EQField;
}

const StartSyncWizard = ({ open, onClose, inboundEmail, orgId, onSaved, existingSource, channel = "email" }: StartSyncWizardProps) => {
  const isWebhook = channel === "webhook";
  const WEBHOOK_URL = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/webhook-lead`;
  const isEditing = !!existingSource;
  const [step, setStep] = useState<Step>("details");
  const [starting, setStarting] = useState(false);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [formSourceId, setFormSourceId] = useState<string | null>(null);
  const [rows, setRows] = useState<MappingRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<number | null>(null);

  const [sourceName, setSourceName] = useState("");
  const [sourceValue, setSourceValue] = useState("");
  const [matchSender, setMatchSender] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [apiKey, setApiKey] = useState<string>("");

  useEffect(() => {
    if (open) {
      if (existingSource) {
        setStep("details");
        setFormSourceId(existingSource.id);
        setSourceName(existingSource.name);
        setSourceValue(existingSource.source_value || "");
        setMatchSender(existingSource.match_sender || "");
        setTagIds(existingSource.auto_tag_ids || []);
      } else {
        setStep("details");
        setFormSourceId(null);
        setSourceName("");
        setSourceValue("");
        setMatchSender("");
        setTagIds([]);
      }
      setSampleId(null);
      setRows([]);
    } else if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [open, existingSource]);

  useEffect(() => {
    if (!open || !orgId) return;
    (async () => {
      const { data } = await supabase
        .from("tags")
        .select("id, name, color, group_id")
        .eq("org_id", orgId)
        .order("name", { ascending: true });
      setAllTags((data as Tag[]) || []);

      if (isWebhook) {
        const { data: keyRow } = await (supabase.from("webhook_keys" as any) as any)
          .select("api_key")
          .eq("org_id", orgId)
          .is("form_source_id", null)
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (keyRow?.api_key) setApiKey(keyRow.api_key);
      }
    })();
  }, [open, orgId, isWebhook]);

  useEffect(() => {
    if (step !== "listening" || !sampleId) return;
    const tick = async () => {
      const { data } = await supabase
        .from("pending_form_samples" as any)
        .select("id, raw_data, status")
        .eq("id", sampleId)
        .maybeSingle();
      const row: any = data;
      if (row && row.status === "captured" && row.raw_data && Object.keys(row.raw_data).length > 0) {
        const detected: MappingRow[] = Object.entries(row.raw_data).map(([label, value]) => ({
          label,
          sample: String(value).slice(0, 120),
          field: autoSuggest(label),
        }));
        setRows(detected);
        setStep("mapping");
        if (pollRef.current) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
      }
    };
    pollRef.current = window.setInterval(tick, 3000);
    tick();
    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [step, sampleId]);

  const startListening = async () => {
    if (!sourceName.trim()) {
      toast.error("Give this source a name first (e.g. Wedding Wire)");
      return;
    }
    setStarting(true);
    try {
      const body: Record<string, any> = {};
      if (formSourceId) body.form_source_id = formSourceId;
      else body.new_source_name = sourceName.trim();

      const { data, error } = await supabase.functions.invoke("start-form-sync", { body });
      if (error) throw error;
      if (!data?.sample_id) throw new Error("No sample id returned");
      setSampleId(data.sample_id);
      if (data.form_source_id) setFormSourceId(data.form_source_id);
      setStep("listening");
    } catch (e: any) {
      toast.error(e.message || "Failed to start sync");
    } finally {
      setStarting(false);
    }
  };

  const goToInstructions = () => {
    if (!sourceName.trim()) {
      toast.error("Give this source a name first (e.g. Wedding Wire)");
      return;
    }
    setStep("instructions");
  };

  const copyEmail = async () => {
    if (!inboundEmail) return;
    await navigator.clipboard.writeText(inboundEmail);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const updateRow = (idx: number, field: EQField) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, field } : r)));
  };

  const toggleTag = (id: string) => {
    setTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const saveMappings = async () => {
    setSaving(true);
    try {
      const mappings = rows
        .filter((r) => r.field !== "ignore")
        .map((r) => ({ external_label: r.label, eventquo_field: r.field as string }));

      if (mappings.length === 0) {
        toast.error("Map at least one field, or click Cancel.");
        setSaving(false);
        return;
      }

      const { data, error } = await supabase.functions.invoke("apply-field-mapping", {
        body: {
          sample_id: sampleId,
          form_source_id: formSourceId,
          mappings,
          source_value: sourceValue.trim() || sourceName.trim(),
          match_sender: matchSender.trim() || null,
          tag_ids: tagIds,
        },
      });
      if (error) throw error;
      toast.success(`Saved ${data?.saved ?? mappings.length} field mappings for ${sourceName}`);
      setStep("saved");
      onSaved();
    } catch (e: any) {
      toast.error(e.message || "Failed to save mappings");
    } finally {
      setSaving(false);
    }
  };

  // For Edit mode without re-detecting, save details only
  const saveDetailsOnly = async () => {
    if (!formSourceId) return;
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke("apply-field-mapping", {
        body: {
          form_source_id: formSourceId,
          mappings: [],
          source_value: sourceValue.trim() || sourceName.trim(),
          match_sender: matchSender.trim() || null,
          tag_ids: tagIds,
        },
      });
      if (error) throw error;
      // Also update name if changed
      if (existingSource && sourceName.trim() !== existingSource.name) {
        await (supabase.from("form_sources" as any) as any)
          .update({ name: sourceName.trim() })
          .eq("id", formSourceId);
      }
      toast.success("Source updated");
      onSaved();
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  const cancelListening = async () => {
    if (sampleId) {
      await (supabase.from("pending_form_samples" as any) as any)
        .update({ status: "discarded" })
        .eq("id", sampleId);
    }
    onClose();
  };

  const stepNumber =
    step === "details" ? 1 :
    step === "instructions" ? 2 :
    step === "listening" ? 3 :
    step === "mapping" ? 4 : 5;

  const stepLabels = ["Source", "Send sample", "Listening", "Map fields", "Done"];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            {isEditing ? `Edit "${existingSource?.name}"` : "Connect a New Form Source"}
          </DialogTitle>
          <DialogDescription>
            Name your source, route it by sender, and we'll detect its fields automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 py-2 overflow-x-auto">
          {stepLabels.map((label, i) => {
            const num = i + 1;
            const active = stepNumber === num;
            const complete = stepNumber > num;
            return (
              <div key={label} className="flex items-center gap-2 flex-1 min-w-0">
                <div
                  className={cn(
                    "w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0",
                    complete && "bg-accent text-accent-foreground",
                    active && "bg-primary text-primary-foreground",
                    !active && !complete && "bg-muted text-muted-foreground",
                  )}
                >
                  {complete ? <Check className="w-3.5 h-3.5" /> : num}
                </div>
                <span className={cn("text-xs truncate", active ? "text-foreground font-medium" : "text-muted-foreground")}>
                  {label}
                </span>
                {i < stepLabels.length - 1 && <div className="flex-1 h-px bg-border" />}
              </div>
            );
          })}
        </div>

        {step === "details" && (
          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="source-name">Source name *</Label>
              <Input
                id="source-name"
                placeholder="e.g. Wedding Wire, The Knot, Squarespace"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                A friendly title for this connection.
              </p>
            </div>

            <div>
              <Label htmlFor="source-value">Contact "Source" value</Label>
              <Input
                id="source-value"
                placeholder={sourceName || "Wedding Wire"}
                value={sourceValue}
                onChange={(e) => setSourceValue(e.target.value)}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Saved to each new contact's <strong>Source</strong> field. Defaults to the source name.
              </p>
            </div>

            <div>
              <Label htmlFor="match-sender" className="flex items-center gap-1.5">
                <AtSign className="w-3.5 h-3.5" />
                Match by sender (optional)
              </Label>
              <Input
                id="match-sender"
                placeholder="e.g. weddingwire.com or noreply@weddingwire.com"
                value={matchSender}
                onChange={(e) => setMatchSender(e.target.value)}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Incoming emails from this sender or domain will use <strong>this</strong> source's mappings.
              </p>
            </div>

            <div>
              <Label className="flex items-center gap-1.5">
                <TagIcon className="w-3.5 h-3.5" />
                Auto-apply tags
              </Label>
              {allTags.length === 0 ? (
                <p className="text-xs text-muted-foreground mt-2">
                  No tags yet. Create tags in Settings → Tags first.
                </p>
              ) : (
                <TagSearchPicker
                  allTags={allTags}
                  selectedIds={tagIds}
                  onToggle={toggleTag}
                />
              )}
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <div className="flex gap-2">
                {isEditing && (
                  <Button variant="outline" onClick={saveDetailsOnly} disabled={saving} className="gap-2">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Save Details
                  </Button>
                )}
                <Button onClick={goToInstructions} className="gap-2">
                  {isEditing ? "Re-detect Fields" : "Next"} <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === "instructions" && (
          <div className="space-y-5 py-2">
            {isWebhook ? (
              <>
                <div className="rounded-xl bg-muted/40 border border-border p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-icon-lavender flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-foreground font-medium">
                        Send a test POST to your webhook URL
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Configure your <strong>{sourceName}</strong> form to POST to the URL below with header
                        <code className="font-mono mx-1 px-1 py-0.5 rounded bg-background">x-api-key</code>,
                        then submit it once.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      POST URL
                    </label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 px-3 py-2 rounded-md bg-background border border-border font-mono text-[11px] text-foreground select-all truncate">
                        {WEBHOOK_URL}
                      </code>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          await navigator.clipboard.writeText(WEBHOOK_URL);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        }}
                        className="gap-1.5 shrink-0"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      x-api-key
                    </label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 px-3 py-2 rounded-md bg-background border border-border font-mono text-[11px] text-foreground select-all truncate">
                        {apiKey || "Loading…"}
                      </code>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (!apiKey) return;
                          await navigator.clipboard.writeText(apiKey);
                          toast.success("API key copied");
                        }}
                        className="gap-1.5 shrink-0"
                        disabled={!apiKey}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground bg-icon-sky/40 border border-border rounded-lg p-3">
                  <strong className="text-foreground">Tip:</strong> Don't have your form set up yet? Use this cURL to send a test:
                  <pre className="mt-2 p-2 bg-background border border-border rounded font-mono text-[10px] overflow-x-auto whitespace-pre">
{`curl -X POST "${WEBHOOK_URL}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '{"first_name":"Jane","email":"jane@test.com","phone":"5551234"}'`}
                  </pre>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-xl bg-muted/40 border border-border p-5">
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm text-foreground font-medium">
                        Send a test submission to this address
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Submit your <strong>{sourceName}</strong> form once with its notification recipient set
                        to the address below, or forward one notification email to it.
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <code className="flex-1 px-3 py-2 rounded-md bg-background border border-border font-mono text-xs text-foreground select-all">
                          {inboundEmail}
                        </code>
                        <Button variant="outline" size="sm" onClick={copyEmail} className="gap-1.5">
                          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copied ? "Copied" : "Copy"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground bg-icon-sky/40 border border-border rounded-lg p-3">
                  <strong className="text-foreground">Tip:</strong> Each form field should appear on its
                  own line in the notification email as <code className="font-mono">Label: Value</code>.
                </div>
              </>
            )}

            <div className="flex justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep("details")}>← Back</Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={onClose}>Cancel</Button>
                <Button
                  onClick={startListening}
                  disabled={starting}
                  size="lg"
                  className="gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0 shadow-md rounded-lg"
                >
                  {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Start Listening
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === "listening" && (
          <div className="py-8 text-center space-y-4">
            <div className="relative mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <Inbox className="w-7 h-7 text-primary" />
              <div className="absolute inset-0 rounded-full border-2 border-primary/30 animate-ping" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">Waiting for your submission…</p>
              <p className="text-xs text-muted-foreground mt-1">
                We'll detect the fields the moment your test {isWebhook ? "POST arrives" : "email arrives"}.
              </p>
            </div>
            <div className="text-xs text-muted-foreground inline-flex items-center gap-2 max-w-full">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              <span className="truncate">Listening on {isWebhook ? "your webhook URL" : inboundEmail}</span>
            </div>
            <div className="pt-2">
              <Button variant="outline" size="sm" onClick={cancelListening} className="gap-2">
                <XCircle className="w-4 h-4" /> Cancel
              </Button>
            </div>
          </div>
        )}

        {step === "mapping" && (
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-accent/10 border border-accent/30 px-4 py-2.5 text-sm text-foreground flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-accent" />
              Detected <strong>{rows.length}</strong> {rows.length === 1 ? "field" : "fields"} from <strong>{sourceName}</strong>.
            </div>
            <p className="text-xs text-muted-foreground">
              Pick which EventQuo contact field each label should fill in. We've auto-suggested matches where obvious.
            </p>
            <div className="border border-border rounded-xl overflow-hidden bg-card">
              <div className="grid grid-cols-[1fr_auto_1fr] gap-3 px-4 py-2 bg-muted/40 border-b border-border text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                <div>Detected label</div>
                <div />
                <div>EventQuo field</div>
              </div>
              <ul className="divide-y divide-border max-h-[40vh] overflow-y-auto">
                {rows.map((row, idx) => (
                  <li key={idx} className="grid grid-cols-[1fr_auto_1fr] gap-3 items-center px-4 py-3">
                    <div className="min-w-0">
                      <div className="font-mono text-sm text-foreground truncate">{row.label}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">"{row.sample}"</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground" />
                    <Select value={row.field} onValueChange={(v) => updateRow(idx, v as EQField)}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EVENTQUO_FIELDS.map((f) => (
                          <SelectItem key={f.value} value={f.value}>
                            {f.label}
                          </SelectItem>
                        ))}
                        <SelectItem value="ignore">— Ignore this field —</SelectItem>
                      </SelectContent>
                    </Select>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button onClick={saveMappings} disabled={saving} className="gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Save Source
              </Button>
            </div>
          </div>
        )}

        {step === "saved" && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-accent" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">"{sourceName}" is connected!</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                New leads from this source will be tagged automatically and saved with their proper source label.
              </p>
              {tagIds.length > 0 && (
                <div className="flex justify-center flex-wrap gap-1.5 mt-3">
                  {tagIds.map((id) => {
                    const t = allTags.find((x) => x.id === id);
                    if (!t) return null;
                    return (
                      <Badge key={id} style={{ backgroundColor: t.color, color: "white" }} className="border-0">
                        {t.name}
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>
            <Button onClick={onClose} className="gap-2">Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default StartSyncWizard;

// ---------- Tag search picker ----------
interface TagSearchPickerProps {
  allTags: Tag[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

const TagSearchPicker = ({ allTags, selectedIds, onToggle }: TagSearchPickerProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = allTags.filter((t) => selectedIds.includes(t.id));
  const filtered = allTags
    .filter((t) => !selectedIds.includes(t.id))
    .filter((t) => t.name.toLowerCase().includes(search.toLowerCase()))
    .slice(0, 50);

  return (
    <div className="mt-2 space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((t) => (
            <span
              key={t.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-white shadow-sm"
              style={{ backgroundColor: t.color }}
            >
              {t.name}
              <button
                type="button"
                onClick={() => onToggle(t.id)}
                className="hover:opacity-75"
                aria-label={`Remove ${t.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-dashed border-border bg-background hover:bg-muted text-muted-foreground transition-colors"
          >
            <Plus className="w-3 h-3" />
            Add tag
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-2" align="start">
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
            <Input
              autoFocus
              placeholder="Search tags…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-xs pl-7"
            />
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                {allTags.length === selectedIds.length ? "All tags added." : "No tags found."}
              </p>
            ) : (
              filtered.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onToggle(t.id);
                    setSearch("");
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs hover:bg-muted transition-colors text-left"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: t.color || "#9ca3af" }}
                  />
                  <span className="truncate flex-1 text-foreground">{t.name}</span>
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
