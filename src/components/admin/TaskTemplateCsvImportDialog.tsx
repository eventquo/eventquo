import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Upload, ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { encodeDaysAfter } from "@/utils/taskDueDateEncoding";

const PRIORITIES = ["low", "medium", "high", "urgent"];
const CATEGORIES = ["General", "Planning", "Logistics", "Design", "Communication", "Budget", "Companies"];

const DB_FIELDS = [
  { key: "title", label: "Title", required: true },
  { key: "description", label: "Description", required: false },
  { key: "assignee_label", label: "Assignee Role", required: false },
  { key: "days_before_event", label: "Days Before Event", required: false },
  { key: "days_after_event", label: "Days After Event", required: false },
  { key: "priority", label: "Priority", required: false },
  { key: "category", label: "Category", required: false },
  { key: "relative_to", label: "Relative To", required: false },
];

// fuzzy matching helpers
const FUZZY: Record<string, string[]> = {
  title: ["title", "task", "task title", "name", "task name"],
  description: ["description", "desc", "details", "notes"],
  assignee_label: ["assignee", "assignee role", "assignee_label", "role", "assigned to", "assigned"],
  days_before_event: ["days before event", "days_before_event", "days before", "due days"],
  days_after_event: ["days after event", "days_after_event", "days after"],
  priority: ["priority", "prio"],
  category: ["category", "cat", "group"],
  relative_to: ["relative to", "relative_to", "date reference", "date_reference"],
};

function autoMap(csvHeaders: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const field of DB_FIELDS) {
    const candidates = FUZZY[field.key] || [field.key];
    const match = csvHeaders.find(h => candidates.includes(h.trim().toLowerCase()));
    if (match) mapping[field.key] = match;
  }
  return mapping;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; }
    else if (ch === "," && !inQuotes) { result.push(current.trim()); current = ""; }
    else { current += ch; }
  }
  result.push(current.trim());
  return result;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

const TaskTemplateCsvImportDialog = ({ open, onOpenChange, onImported }: Props) => {
  const { orgId } = useOrgId();
  const [step, setStep] = useState<"upload" | "map" | "importing" | "done">("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [templateName, setTemplateName] = useState("");
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  const reset = () => {
    setStep("upload");
    setCsvHeaders([]);
    setCsvRows([]);
    setMapping({});
    setTemplateName("");
    setImporting(false);
    setImportedCount(0);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row"); return; }

    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map(l => parseCsvLine(l));

    setCsvHeaders(headers);
    setCsvRows(rows);
    setMapping(autoMap(headers));
    setTemplateName(file.name.replace(/\.csv$/i, "").replace(/[_-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()));
    setStep("map");
  };

  const handleImport = async () => {
    if (!orgId || !mapping.title) { toast.error("Title mapping is required"); return; }
    if (!templateName.trim()) { toast.error("Please enter a template name"); return; }

    setImporting(true);
    setStep("importing");

    const { data: tpl, error: tplErr } = await (supabase
      .from("event_task_templates" as any)
      .insert({ name: templateName.trim(), org_id: orgId })
      .select()
      .single() as any);

    if (tplErr || !tpl) { toast.error("Failed to create template"); setImporting(false); setStep("map"); return; }

    const headerIndexMap: Record<string, number> = {};
    for (const [dbCol, csvHeader] of Object.entries(mapping)) {
      const idx = csvHeaders.indexOf(csvHeader);
      if (idx >= 0) headerIndexMap[dbCol] = idx;
    }

    const itemsToInsert = csvRows
      .filter(cols => {
        const titleIdx = headerIndexMap["title"];
        return titleIdx !== undefined && cols[titleIdx]?.trim();
      })
      .map((cols, idx) => {
        const get = (key: string) => {
          const i = headerIndexMap[key];
          return i !== undefined ? cols[i]?.trim() || "" : "";
        };
        const priority = get("priority").toLowerCase();
        const category = get("category");
        return {
          template_id: (tpl as any).id,
          title: get("title") || "Untitled",
          description: get("description") || null,
          assignee_label: get("assignee_label") || "Planner",
          days_before_event: (() => {
            const afterVal = parseInt(get("days_after_event"));
            const beforeVal = parseInt(get("days_before_event"));
            if (!isNaN(afterVal) && afterVal > 0) return encodeDaysAfter(afterVal);
            if (!isNaN(beforeVal)) return beforeVal;
            return 7;
          })(),
          priority: PRIORITIES.includes(priority) ? priority : "medium",
          category: CATEGORIES.includes(category) ? category : "General",
          relative_to: (() => {
            const val = get("relative_to").toLowerCase();
            if (val === "creation_date" || val === "creation date" || val === "creation") return "creation_date";
            return "event_date";
          })(),
          sort_order: idx,
        };
      });

    if (itemsToInsert.length > 0) {
      await (supabase.from("event_task_template_items" as any).insert(itemsToInsert) as any);
    }

    setImportedCount(itemsToInsert.length);
    setImporting(false);
    setStep("done");
    onImported();
  };

  const updateMapping = (dbCol: string, csvHeader: string) => {
    setMapping(prev => {
      const next = { ...prev };
      if (csvHeader === "__none__") {
        delete next[dbCol];
      } else {
        next[dbCol] = csvHeader;
      }
      return next;
    });
  };

  const previewRows = csvRows.slice(0, 3);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Task Template from CSV</DialogTitle>
          <DialogDescription>Upload a CSV file and map columns to task fields.</DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="rounded-xl border-2 border-dashed border-border p-8 text-center w-full">
              <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-3">Select a CSV file with your task template data</p>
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
              <label className="text-sm font-medium text-foreground">Template Name</label>
              <Input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="e.g. Wedding Day Checklist"
                className="mt-1"
              />
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-2">Map CSV Columns</h3>
              <div className="space-y-2">
                {DB_FIELDS.map(field => (
                  <div key={field.key} className="flex items-center gap-3">
                    <span className="text-sm text-foreground w-[140px] shrink-0">
                      {field.label}
                      {field.required && <span className="text-destructive ml-0.5">*</span>}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <Select
                      value={mapping[field.key] || "__none__"}
                      onValueChange={(v) => updateMapping(field.key, v)}
                    >
                      <SelectTrigger className="h-8 text-sm flex-1">
                        <SelectValue placeholder="— Skip —" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— Skip —</SelectItem>
                        {csvHeaders.map(h => (
                          <SelectItem key={h} value={h}>{h}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            {previewRows.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-foreground mb-2">Preview ({csvRows.length} rows total)</h3>
                <div className="rounded-lg border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {csvHeaders.map(h => (
                          <TableHead key={h} className="text-xs whitespace-nowrap">{h}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {previewRows.map((row, i) => (
                        <TableRow key={i}>
                          {row.map((cell, j) => (
                            <TableCell key={j} className="text-xs py-1.5 whitespace-nowrap max-w-[200px] truncate">{cell}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => { reset(); onOpenChange(false); }}>Cancel</Button>
              <Button size="sm" onClick={handleImport} disabled={!mapping.title || !templateName.trim()}>
                Import {csvRows.length} Tasks
              </Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <p className="text-sm text-muted-foreground">Importing tasks…</p>
          </div>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <CheckCircle2 className="w-10 h-10 text-green-500" />
            <p className="text-sm text-foreground font-medium">Imported "{templateName}" with {importedCount} tasks</p>
            <Button size="sm" onClick={() => { reset(); onOpenChange(false); }}>Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default TaskTemplateCsvImportDialog;
