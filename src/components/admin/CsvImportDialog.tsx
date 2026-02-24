import { useState, useRef } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface FieldMapping {
  csvHeader: string;
  dbColumn: string;
  required?: boolean;
}

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
  table: "clients" | "vendors";
  title: string;
  fieldMappings: { dbColumn: string; label: string; required?: boolean }[];
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
  }
  result.push(current.trim());
  return result;
}

const CsvImportDialog = ({ open, onOpenChange, onImported, table, title, fieldMappings }: CsvImportDialogProps) => {
  const [step, setStep] = useState<"upload" | "map" | "importing" | "done">("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [staticValues, setStaticValues] = useState<Record<string, string>>({});
  const [useStatic, setUseStatic] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState({ success: 0, failed: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStep("upload");
    setCsvHeaders([]);
    setCsvRows([]);
    setMappings({});
    setStaticValues({});
    setUseStatic({});
    setResults({ success: 0, failed: 0 });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        toast.error("CSV must have a header row and at least one data row");
        return;
      }
      const headers = parseCsvLine(lines[0]);
      const rows = lines.slice(1).map(parseCsvLine);
      setCsvHeaders(headers);
      setCsvRows(rows);

      // Auto-map by fuzzy matching
      const autoMap: Record<string, string> = {};
      fieldMappings.forEach((fm) => {
        const match = headers.find(
          (h) =>
            h.toLowerCase().replace(/[_\s]/g, "") ===
            fm.label.toLowerCase().replace(/[_\s]/g, "")
        ) || headers.find(
          (h) =>
            h.toLowerCase().replace(/[_\s]/g, "") ===
            fm.dbColumn.toLowerCase().replace(/[_\s]/g, "")
        );
        if (match) autoMap[fm.dbColumn] = match;
      });
      setMappings(autoMap);
      setStep("map");
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    const requiredFields = fieldMappings.filter((f) => f.required);
    for (const rf of requiredFields) {
      if (!mappings[rf.dbColumn] && !useStatic[rf.dbColumn]) {
        toast.error(`"${rf.label}" is required — please map it to a column or type a value`);
        return;
      }
      if (useStatic[rf.dbColumn] && !staticValues[rf.dbColumn]?.trim()) {
        toast.error(`"${rf.label}" is required — please enter a value`);
        return;
      }
    }

    setStep("importing");
    let success = 0;
    let failed = 0;

    const headerIndexMap: Record<string, number> = {};
    csvHeaders.forEach((h, i) => (headerIndexMap[h] = i));

    const rows = csvRows.map((row) => {
      const record: Record<string, any> = {};
      for (const fm of fieldMappings) {
        if (useStatic[fm.dbColumn]) {
          const val = staticValues[fm.dbColumn]?.trim();
          if (val) record[fm.dbColumn] = val;
        } else {
          const csvHeader = mappings[fm.dbColumn];
          if (!csvHeader) continue;
          const idx = headerIndexMap[csvHeader];
          const val = row[idx]?.trim() || "";
          if (val) record[fm.dbColumn] = val;
        }
      }
      return record;
    });

    // Filter out rows missing required fields
    const validRows = rows.filter((r) => {
      return requiredFields.every((rf) => r[rf.dbColumn]);
    });
    failed += rows.length - validRows.length;

    // Batch insert in chunks of 50
    for (let i = 0; i < validRows.length; i += 50) {
      const chunk = validRows.slice(i, i + 50);
      const { error } = await supabase.from(table).insert(chunk as any);
      if (error) {
        failed += chunk.length;
      } else {
        success += chunk.length;
      }
    }

    setResults({ success, failed });
    setStep("done");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif">{title}</DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload a CSV file with headers matching your data fields. The first row should contain column names.
            </p>
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-border rounded-sm p-8 flex flex-col items-center gap-3 cursor-pointer hover:border-accent/50 transition-colors"
            >
              <Upload className="w-8 h-8 text-muted-foreground" />
              <p className="text-sm font-sans text-muted-foreground">Click to select a CSV file</p>
            </div>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
          </div>
        )}

        {step === "map" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="w-4 h-4" />
              <span>{csvRows.length} rows found</span>
            </div>
            <p className="text-sm text-muted-foreground">Map your CSV columns to the database fields:</p>
            <div className="space-y-3">
              {fieldMappings.map((fm) => (
                <div key={fm.dbColumn} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-sans text-foreground">
                      {fm.label}{fm.required && <span className="text-destructive ml-0.5">*</span>}
                    </label>
                    <button
                      type="button"
                      onClick={() => setUseStatic({ ...useStatic, [fm.dbColumn]: !useStatic[fm.dbColumn] })}
                      className="text-[11px] font-sans text-accent hover:underline"
                    >
                      {useStatic[fm.dbColumn] ? "Map to column" : "Type a value"}
                    </button>
                  </div>
                  {useStatic[fm.dbColumn] ? (
                    <Input
                      placeholder={`Value for all rows…`}
                      value={staticValues[fm.dbColumn] || ""}
                      onChange={(e) => setStaticValues({ ...staticValues, [fm.dbColumn]: e.target.value })}
                      className="text-sm"
                    />
                  ) : (
                    <select
                      value={mappings[fm.dbColumn] || ""}
                      onChange={(e) => setMappings({ ...mappings, [fm.dbColumn]: e.target.value })}
                      className="w-full px-3 py-1.5 border border-border rounded-sm text-sm bg-background text-foreground"
                    >
                      <option value="">— Skip —</option>
                      {csvHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => { reset(); }}>Cancel</Button>
              <Button size="sm" onClick={handleImport}>Import {csvRows.length} Rows</Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="flex flex-col items-center py-8 gap-3">
            <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Importing…</p>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <div className="flex flex-col items-center py-4 gap-3">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
              <p className="text-sm font-sans font-medium text-foreground">Import Complete</p>
            </div>
            <div className="flex justify-center gap-6 text-sm">
              <span className="text-green-600 font-medium">{results.success} imported</span>
              {results.failed > 0 && (
                <span className="text-destructive font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {results.failed} failed
                </span>
              )}
            </div>
            <Button className="w-full" onClick={() => { reset(); onOpenChange(false); onImported(); }}>
              Done
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CsvImportDialog;
