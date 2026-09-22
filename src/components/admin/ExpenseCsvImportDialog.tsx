import { useState, useRef, useCallback } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Upload, FileText, AlertCircle, CheckCircle2, Loader2, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";

interface ExpenseCsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
  categories: { id: string; name: string; color: string }[];
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { result.push(current.trim()); current = ""; }
      else current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

type Step = "upload" | "map" | "preview" | "importing" | "done";

const BANK_FIELDS = [
  { key: "date", label: "Date", required: true },
  { key: "description", label: "Description", required: true },
  { key: "amount", label: "Amount", required: false, hint: "Use this if your bank has a single amount column (negative = expense)" },
  { key: "debit", label: "Debit / Withdrawal", required: false, hint: "If your bank splits debit/credit into separate columns" },
  { key: "credit", label: "Credit / Deposit", required: false },
  { key: "vendor", label: "Company / Payee", required: false },
];

const ExpenseCsvImportDialog = ({ open, onOpenChange, onImported, categories }: ExpenseCsvImportDialogProps) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [step, setStep] = useState<Step>("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [defaultCategory, setDefaultCategory] = useState("");
  const [skipCredits, setSkipCredits] = useState(true);
  const [isTaxDeductible, setIsTaxDeductible] = useState(true);
  const [parsedExpenses, setParsedExpenses] = useState<any[]>([]);
  const [results, setResults] = useState({ success: 0, failed: 0, skipped: 0 });
  const fileRef = useRef<HTMLInputElement>(null);
  const isPickingFile = useRef(false);

  const reset = () => {
    setStep("upload");
    setCsvHeaders([]);
    setCsvRows([]);
    setMappings({});
    setDefaultCategory("");
    setSkipCredits(true);
    setIsTaxDeductible(true);
    setParsedExpenses([]);
    setResults({ success: 0, failed: 0, skipped: 0 });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    isPickingFile.current = false;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) { toast.error("CSV needs a header row and at least one data row"); return; }
      const headers = parseCsvLine(lines[0]);
      const rows = lines.slice(1).map(parseCsvLine);
      setCsvHeaders(headers);
      setCsvRows(rows);

      // Auto-map common bank column names
      const autoMap: Record<string, string> = {};
      const find = (patterns: string[]) => headers.find(h => patterns.some(p => h.toLowerCase().replace(/[_\s]/g, "").includes(p)));
      const dateCol = find(["date", "transactiondate", "postdate", "postingdate"]);
      const descCol = find(["description", "memo", "narrative", "details", "transactiondetail", "name"]);
      const amtCol = find(["amount", "total"]);
      const debitCol = find(["debit", "withdrawal", "expense", "charges"]);
      const creditCol = find(["credit", "deposit", "payment"]);
      const vendorCol = find(["vendor", "payee", "merchant"]);
      if (dateCol) autoMap.date = dateCol;
      if (descCol) autoMap.description = descCol;
      if (amtCol && !debitCol) autoMap.amount = amtCol;
      if (debitCol) autoMap.debit = debitCol;
      if (creditCol) autoMap.credit = creditCol;
      if (vendorCol) autoMap.vendor = vendorCol;
      setMappings(autoMap);
      setStep("map");
    };
    reader.readAsText(file);
  };

  const parseAmount = (val: string): number => {
    if (!val) return 0;
    // Remove currency symbols, spaces, and handle parentheses for negatives
    let clean = val.replace(/[$€£¥,\s]/g, "");
    if (clean.startsWith("(") && clean.endsWith(")")) clean = "-" + clean.slice(1, -1);
    return parseFloat(clean) || 0;
  };

  const parseDate = (val: string): string => {
    if (!val) return new Date().toISOString().split("T")[0];
    // Try common date formats
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d.toISOString().split("T")[0];
    // Try DD/MM/YYYY
    const parts = val.split(/[\/\-\.]/);
    if (parts.length === 3) {
      const [a, b, c] = parts.map(Number);
      if (c > 100) return `${c}-${String(b).padStart(2, "0")}-${String(a).padStart(2, "0")}`;
      if (a > 100) return `${a}-${String(b).padStart(2, "0")}-${String(c).padStart(2, "0")}`;
    }
    return new Date().toISOString().split("T")[0];
  };

  const handlePreview = () => {
    if (!mappings.date || !mappings.description) {
      toast.error("Date and Description columns are required");
      return;
    }
    if (!mappings.amount && !mappings.debit) {
      toast.error("Map either an Amount column or a Debit column");
      return;
    }

    const headerIdx: Record<string, number> = {};
    csvHeaders.forEach((h, i) => headerIdx[h] = i);

    const expenses: any[] = [];
    let skipped = 0;

    for (const row of csvRows) {
      const getVal = (key: string) => {
        const header = mappings[key];
        if (!header) return "";
        return row[headerIdx[header]]?.trim() || "";
      };

      let amount: number;
      if (mappings.amount) {
        amount = parseAmount(getVal("amount"));
        // Negative amounts are expenses in most bank CSVs
        if (amount > 0 && skipCredits) { skipped++; continue; }
        amount = Math.abs(amount);
      } else {
        const debit = parseAmount(getVal("debit"));
        const credit = parseAmount(getVal("credit"));
        if (debit > 0) {
          amount = debit;
        } else if (credit > 0 && !skipCredits) {
          amount = credit;
        } else if (debit === 0 && credit === 0) {
          skipped++;
          continue;
        } else {
          skipped++;
          continue;
        }
      }

      if (amount === 0) { skipped++; continue; }

      expenses.push({
        description: getVal("description") || "Bank transaction",
        amount: Number(amount.toFixed(2)),
        expense_date: parseDate(getVal("date")),
        vendor_name: getVal("vendor") || null,
        category_id: defaultCategory || null,
        is_tax_deductible: isTaxDeductible,
        tax_amount: 0,
      });
    }

    setParsedExpenses(expenses);
    setResults(r => ({ ...r, skipped }));
    setStep("preview");
  };

  const handleImport = async () => {
    if (!user || !orgId) return;
    setStep("importing");
    let success = 0;
    let failed = 0;

    const rows = parsedExpenses.map(e => ({
      ...e,
      org_id: orgId,
      created_by: user.id,
      currency: "CAD",
      notes: null,
      trip_id: null,
      receipt_url: null,
      receipt_file_name: null,
    }));

    // Batch insert in chunks of 50
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      const { data, error } = await supabase.from("expenses").insert(chunk as any).select("id");
      if (error) {
        for (const row of chunk) {
          const { error: sErr } = await supabase.from("expenses").insert(row as any);
          if (sErr) failed++;
          else success++;
        }
      } else {
        success += (data as any[]).length;
      }
    }

    setResults({ success, failed, skipped: results.skipped });
    setStep("done");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && isPickingFile.current) return; if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Import Bank Statement</DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload a CSV export from your bank. We'll help you map the columns and import transactions as expenses.
            </p>
            <div
              onClick={() => { isPickingFile.current = true; fileRef.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("border-accent", "bg-accent/5"); }}
              onDragLeave={(e) => { e.preventDefault(); e.currentTarget.classList.remove("border-accent", "bg-accent/5"); }}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("border-accent", "bg-accent/5");
                const file = e.dataTransfer.files?.[0];
                if (file && (file.type === "text/csv" || file.name.endsWith(".csv"))) {
                  const dt = new DataTransfer();
                  dt.items.add(file);
                  if (fileRef.current) { fileRef.current.files = dt.files; fileRef.current.dispatchEvent(new Event("change", { bubbles: true })); }
                } else { toast.error("Please drop a CSV file"); }
              }}
              className="border-2 border-dashed border-border rounded-xl p-10 flex flex-col items-center gap-3 cursor-pointer hover:border-accent/50 transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <Upload className="w-5 h-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">Drop your bank CSV here</p>
              <p className="text-xs text-muted-foreground">or click to browse</p>
            </div>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
          </div>
        )}

        {step === "map" && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="w-4 h-4" />
              <span className="font-medium">{csvRows.length} transactions found</span>
            </div>

            <div className="space-y-3">
              {BANK_FIELDS.map(f => (
                <div key={f.key}>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">
                      {f.label}{f.required && <span className="text-destructive ml-0.5">*</span>}
                    </span>
                  </div>
                  {f.hint && <p className="text-[10px] text-muted-foreground mb-1">{f.hint}</p>}
                  <select
                    value={mappings[f.key] || ""}
                    onChange={e => setMappings(m => ({ ...m, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-background text-foreground"
                  >
                    <option value="">— Skip —</option>
                    {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Default Category</label>
                <Select value={defaultCategory || "none"} onValueChange={v => setDefaultCategory(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Assign later" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Assign later (in table)</SelectItem>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Skip credits / deposits</span>
                <Switch checked={skipCredits} onCheckedChange={setSkipCredits} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Mark all as tax deductible</span>
                <Switch checked={isTaxDeductible} onCheckedChange={setIsTaxDeductible} />
              </div>
            </div>

            <Button onClick={handlePreview} className="w-full gap-2">
              Preview Transactions <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-sm">
              <span className="px-2 py-1 rounded-md bg-primary/10 text-primary font-semibold text-xs">{parsedExpenses.length} expenses</span>
              {results.skipped > 0 && (
                <span className="px-2 py-1 rounded-md bg-muted text-muted-foreground font-semibold text-xs">{results.skipped} skipped</span>
              )}
            </div>

            <div className="border border-border rounded-lg overflow-hidden max-h-[40vh] overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted border-b border-border">
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Date</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Description</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedExpenses.slice(0, 50).map((e, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{e.expense_date}</td>
                      <td className="px-3 py-2 text-foreground truncate max-w-[200px]">{e.description}</td>
                      <td className="px-3 py-2 text-right font-medium text-foreground">${e.amount.toFixed(2)}</td>
                    </tr>
                  ))}
                  {parsedExpenses.length > 50 && (
                    <tr><td colSpan={3} className="px-3 py-2 text-center text-muted-foreground">…and {parsedExpenses.length - 50} more</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-muted-foreground">
              You can categorize each expense after import using the inline category picker in the table.
            </p>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("map")} className="flex-1">Back</Button>
              <Button onClick={handleImport} className="flex-1 gap-2">
                Import {parsedExpenses.length} Expenses
              </Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="flex flex-col items-center py-12 gap-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Importing expenses…</p>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <div className="flex flex-col items-center py-8 gap-3">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
              <p className="text-lg font-semibold text-foreground">Import Complete</p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-green-500/10 p-3">
                <p className="text-xl font-bold text-green-600">{results.success}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Imported</p>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xl font-bold text-muted-foreground">{results.skipped}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Skipped</p>
              </div>
              {results.failed > 0 && (
                <div className="rounded-lg bg-destructive/10 p-3">
                  <p className="text-xl font-bold text-destructive">{results.failed}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Failed</p>
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Use the category badges in the table to quickly categorize your imported expenses.
            </p>
            <Button onClick={() => { onOpenChange(false); reset(); onImported(); }} className="w-full">
              Done — Categorize Now
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ExpenseCsvImportDialog;
