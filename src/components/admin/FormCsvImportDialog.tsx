import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Upload, ArrowRight, CheckCircle2, Globe, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import type { FormField, FormRow, FormStep, FormSchema, FieldType } from "@/lib/form-types";

const DB_FIELDS = [
  { key: "step_number", label: "Step Number", required: false },
  { key: "step_name", label: "Step Name", required: false },
  { key: "label", label: "Field Label / Requirement", required: true },
  { key: "field_type", label: "Field Type", required: false },
  { key: "required", label: "Required", required: false },
];

const FUZZY: Record<string, string[]> = {
  step_number: ["step number", "step #", "step", "step_number"],
  step_name: ["step name", "section", "step_name", "group"],
  label: ["requirement", "label", "field label", "question", "field", "name"],
  field_type: ["field type", "type", "field_type"],
  required: ["required", "is required", "mandatory"],
};

function autoMap(headers: string[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const f of DB_FIELDS) {
    const cands = FUZZY[f.key] || [f.key];
    const match = headers.find(h => cands.includes(h.trim().toLowerCase()));
    if (match) m[f.key] = match;
  }
  return m;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) { result.push(current.trim()); current = ""; }
    else current += ch;
  }
  result.push(current.trim());
  return result;
}

function mapFieldType(raw: string): FieldType {
  const v = raw.toLowerCase().trim();
  if (!v) return "text";
  if (v.includes("email")) return "email";
  if (v.includes("phone") || v.includes("tel")) return "tel";
  if (v.includes("date")) return "date";
  if (v.includes("number")) return "number";
  if (v.includes("dropdown") || v.includes("select")) return "select";
  if (v.includes("textarea") || v.includes("paragraph") || v.includes("address") || v.includes("contact details") || v.includes("file") || v.includes("notes")) return "textarea";
  return "text";
}

function isRequired(raw: string): boolean {
  const v = raw.toLowerCase().trim();
  return v === "yes" || v === "true" || v === "y" || v === "1" || v === "required";
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
}

const FormCsvImportDialog = ({ open, onOpenChange, onImported }: Props) => {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [step, setStep] = useState<"upload" | "map" | "importing" | "done">("upload");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<"external" | "internal">("external");
  const [createdId, setCreatedId] = useState<string | null>(null);

  const reset = () => {
    setStep("upload"); setHeaders([]); setRows([]); setMapping({});
    setFormName(""); setFormType("external"); setCreatedId(null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row"); return; }
    const h = parseCsvLine(lines[0]);
    const r = lines.slice(1).map(l => parseCsvLine(l));
    setHeaders(h); setRows(r);
    setMapping(autoMap(h));
    setFormName(file.name.replace(/\.csv$/i, "").replace(/[_-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()));
    setStep("map");
  };

  const updateMapping = (col: string, header: string) => {
    setMapping(prev => {
      const n = { ...prev };
      if (header === "__none__") delete n[col]; else n[col] = header;
      return n;
    });
  };

  const handleImport = async () => {
    if (!orgId || !mapping.label) { toast.error("Field Label mapping is required"); return; }
    if (!formName.trim()) { toast.error("Please enter a form name"); return; }
    setStep("importing");

    const idx: Record<string, number> = {};
    for (const [k, v] of Object.entries(mapping)) {
      const i = headers.indexOf(v);
      if (i >= 0) idx[k] = i;
    }
    const get = (cols: string[], k: string) => idx[k] !== undefined ? (cols[idx[k]] || "").trim() : "";

    // Group by step
    const stepsMap = new Map<string, { title: string; fields: FormField[] }>();
    let fallbackStepKey = "1";
    for (const cols of rows) {
      const label = get(cols, "label");
      if (!label) continue;
      const sNum = get(cols, "step_number") || fallbackStepKey;
      const sName = get(cols, "step_name") || `Step ${sNum}`;
      const key = sNum;
      if (!stepsMap.has(key)) stepsMap.set(key, { title: sName, fields: [] });
      stepsMap.get(key)!.fields.push({
        id: crypto.randomUUID(),
        label,
        type: mapFieldType(get(cols, "field_type")),
        required: isRequired(get(cols, "required")),
        placeholder: "",
      });
    }

    const sortedKeys = Array.from(stepsMap.keys()).sort((a, b) => {
      const an = parseInt(a), bn = parseInt(b);
      if (!isNaN(an) && !isNaN(bn)) return an - bn;
      return a.localeCompare(b);
    });

    const formSteps: FormStep[] = sortedKeys.map(k => {
      const s = stepsMap.get(k)!;
      const formRows: FormRow[] = s.fields.map(f => ({
        id: crypto.randomUUID(), columns: 1, fields: [f],
      }));
      return { id: crypto.randomUUID(), title: s.title, rows: formRows };
    });

    const hasMultipleSteps = formSteps.length > 1;
    const schema: FormSchema = {
      version: 2,
      settings: { progressBar: hasMultipleSteps, progressType: "pages", requiredRespondents: "one" },
      rows: hasMultipleSteps ? [] : (formSteps[0]?.rows || []),
      ...(hasMultipleSteps ? { steps: formSteps } : {}),
    };

    const { data, error } = await (supabase.from("forms" as any) as any).insert({
      name: formName.trim(),
      fields: schema,
      form_type: formType,
      org_id: orgId,
    }).select().single();

    if (error) { toast.error("Failed to create form"); setStep("map"); return; }
    setCreatedId((data as any).id);
    setStep("done");
    onImported?.();
  };

  const totalFields = rows.filter(r => mapping.label && (r[headers.indexOf(mapping.label)] || "").trim()).length;
  const previewRows = rows.slice(0, 3);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Form from CSV</DialogTitle>
          <DialogDescription>Upload a CSV with your form fields. Steps are auto-detected from the Step Number column.</DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="rounded-xl border-2 border-dashed border-border p-8 text-center w-full">
              <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-3">Select a CSV file with your form data</p>
              <label>
                <input type="file" accept=".csv" className="hidden" onChange={handleFile} />
                <Button variant="outline" size="sm" asChild><span>Choose File</span></Button>
              </label>
            </div>
          </div>
        )}

        {step === "map" && (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Form Name</label>
              <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g. Wedding Coordination Intake" className="mt-1" />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">Form Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setFormType("external")} className={`flex items-start gap-3 p-3 rounded-lg border-2 text-left transition-colors ${formType === "external" ? "border-blue-500 bg-blue-500/10 ring-2 ring-blue-500/20" : "border-border hover:bg-muted/50"}`}>
                  <Globe className={`w-4 h-4 mt-0.5 shrink-0 ${formType === "external" ? "text-blue-600" : "text-muted-foreground"}`} />
                  <div>
                    <p className={`text-sm font-semibold ${formType === "external" ? "text-blue-700 dark:text-blue-400" : "text-foreground"}`}>External</p>
                    <p className="text-[11px] text-muted-foreground">Creates new contacts. Embeddable.</p>
                  </div>
                </button>
                <button type="button" onClick={() => setFormType("internal")} className={`flex items-start gap-3 p-3 rounded-lg border-2 text-left transition-colors ${formType === "internal" ? "border-purple-500 bg-purple-500/10 ring-2 ring-purple-500/20" : "border-border hover:bg-muted/50"}`}>
                  <FolderOpen className={`w-4 h-4 mt-0.5 shrink-0 ${formType === "internal" ? "text-purple-600" : "text-muted-foreground"}`} />
                  <div>
                    <p className={`text-sm font-semibold ${formType === "internal" ? "text-purple-700 dark:text-purple-400" : "text-foreground"}`}>Internal</p>
                    <p className="text-[11px] text-muted-foreground">For existing contacts. Attachable to events.</p>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-2">Map CSV Columns</h3>
              <div className="space-y-2">
                {DB_FIELDS.map(f => (
                  <div key={f.key} className="flex items-center gap-3">
                    <span className="text-sm text-foreground w-[180px] shrink-0">
                      {f.label}{f.required && <span className="text-destructive ml-0.5">*</span>}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <Select value={mapping[f.key] || "__none__"} onValueChange={(v) => updateMapping(f.key, v)}>
                      <SelectTrigger className="h-8 text-sm flex-1"><SelectValue placeholder="— Skip —" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— Skip —</SelectItem>
                        {headers.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            {previewRows.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-2">Preview ({rows.length} rows total)</h3>
                <div className="rounded-lg border overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow>{headers.map(h => <TableHead key={h} className="text-xs whitespace-nowrap">{h}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>
                      {previewRows.map((r, i) => (
                        <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className="text-xs py-1.5 whitespace-nowrap max-w-[200px] truncate">{c}</TableCell>)}</TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => { reset(); onOpenChange(false); }}>Cancel</Button>
              <Button size="sm" onClick={handleImport} disabled={!mapping.label || !formName.trim()}>
                Import {totalFields} Fields
              </Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <p className="text-sm text-muted-foreground">Creating form…</p>
          </div>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <CheckCircle2 className="w-10 h-10 text-green-500" />
            <p className="text-sm text-foreground font-medium">Created "{formName}"</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { reset(); onOpenChange(false); }}>Done</Button>
              {createdId && (
                <Button size="sm" onClick={() => { const id = createdId; reset(); onOpenChange(false); navigate(`/admin/forms/${id}`); }}>
                  Open Form
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default FormCsvImportDialog;
