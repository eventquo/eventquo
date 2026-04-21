import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Copy,
  Check,
  Mail,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Inbox,
  XCircle,
} from "lucide-react";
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

// Heuristic auto-suggest based on the external label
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

interface StartSyncWizardProps {
  open: boolean;
  onClose: () => void;
  inboundEmail: string;
  orgId: string;
  onSaved: () => void;
}

type Step = "instructions" | "listening" | "mapping" | "saved";

interface MappingRow {
  label: string;
  sample: string;
  field: EQField;
}

const StartSyncWizard = ({ open, onClose, inboundEmail, orgId, onSaved }: StartSyncWizardProps) => {
  const [step, setStep] = useState<Step>("instructions");
  const [starting, setStarting] = useState(false);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [rows, setRows] = useState<MappingRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<number | null>(null);

  // Reset on open/close
  useEffect(() => {
    if (open) {
      setStep("instructions");
      setSampleId(null);
      setRows([]);
    } else if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [open]);

  // Poll for the captured sample while listening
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
    setStarting(true);
    try {
      const { data, error } = await supabase.functions.invoke("start-form-sync", { body: {} });
      if (error) throw error;
      if (!data?.sample_id) throw new Error("No sample id returned");
      setSampleId(data.sample_id);
      setStep("listening");
    } catch (e: any) {
      toast.error(e.message || "Failed to start sync");
    } finally {
      setStarting(false);
    }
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
        body: { sample_id: sampleId, mappings },
      });
      if (error) throw error;
      toast.success(`Saved ${data?.saved ?? mappings.length} field mappings`);
      setStep("saved");
      onSaved();
    } catch (e: any) {
      toast.error(e.message || "Failed to save mappings");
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

  const stepNumber = step === "instructions" ? 1 : step === "listening" ? 2 : step === "mapping" ? 3 : 4;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            Connect Your External Form
          </DialogTitle>
          <DialogDescription>
            Send one submission and we'll detect the fields automatically.
          </DialogDescription>
        </DialogHeader>

        {/* Step indicator */}
        <div className="flex items-center gap-2 py-2">
          {["Send sample", "Listening", "Map fields", "Done"].map((label, i) => {
            const num = i + 1;
            const active = stepNumber === num;
            const complete = stepNumber > num;
            return (
              <div key={label} className="flex items-center gap-2 flex-1">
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
                {i < 3 && <div className="flex-1 h-px bg-border" />}
              </div>
            );
          })}
        </div>

        {/* STEP 1: Instructions */}
        {step === "instructions" && (
          <div className="space-y-5 py-2">
            <div className="rounded-xl bg-muted/40 border border-border p-5">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm text-foreground font-medium">
                    Send a test submission to this address
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Either submit your existing external form once (with its notification recipient
                    set to the address below), or forward one notification email to it.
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
              <strong className="text-foreground">Tip:</strong> Make sure each form field appears on its
              own line in the notification email as <code className="font-mono">Label: Value</code>.
              Most form builders (Squarespace, Wix, Typeform, Gravity Forms, etc.) do this by default.
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button onClick={startListening} disabled={starting} className="gap-2">
                {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                Start Listening
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Listening */}
        {step === "listening" && (
          <div className="py-8 text-center space-y-4">
            <div className="relative mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <Inbox className="w-7 h-7 text-primary" />
              <div className="absolute inset-0 rounded-full border-2 border-primary/30 animate-ping" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">Waiting for your submission…</p>
              <p className="text-xs text-muted-foreground mt-1">
                We'll detect the fields the moment your test email arrives. This usually takes a few seconds.
              </p>
            </div>
            <div className="text-xs text-muted-foreground inline-flex items-center gap-2">
              <Loader2 className="w-3 h-3 animate-spin" />
              Listening on {inboundEmail}
            </div>
            <div className="pt-2">
              <Button variant="outline" size="sm" onClick={cancelListening} className="gap-2">
                <XCircle className="w-4 h-4" /> Cancel
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Mapping */}
        {step === "mapping" && (
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-accent/10 border border-accent/30 px-4 py-2.5 text-sm text-foreground flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-accent" />
              Detected <strong>{rows.length}</strong> {rows.length === 1 ? "field" : "fields"} from your form.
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
                Save Mapping
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: Saved */}
        {step === "saved" && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-accent" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">You're all set!</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                Future submissions to your inbound address will automatically create contacts using this mapping.
              </p>
            </div>
            <Button onClick={onClose} className="gap-2">Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default StartSyncWizard;
