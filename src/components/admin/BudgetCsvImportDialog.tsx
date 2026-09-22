import { useState, useRef } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Upload, FileText, CheckCircle2, Loader2, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";

interface Category { id: string; name: string; sort_order: number; }
interface Vendor { id: string; name: string; }

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
  tripId: string;
  categories: Category[];
  vendors: Vendor[];
}

type Step = "upload" | "map" | "preview" | "importing" | "done";

const FIELDS = [
  { key: "item_name", label: "Item / Line Item", required: true },
  { key: "category", label: "Category", required: false, hint: "Optional. If blank, we detect category section headers from the CSV." },
  { key: "estimated_budget", label: "Estimated", required: false },
  { key: "negotiated", label: "Negotiated / Quoted", required: false, hint: "Used as Cost if > 0, else falls back to Actual" },
  { key: "actual", label: "Actual / Final", required: false },
  { key: "deposit_amount", label: "Paid To Date", required: false },
  { key: "vendor", label: "Company", required: false, hint: "Matched by name to existing companies" },
  { key: "confirmation_number", label: "Confirmation #", required: false },
  { key: "notes", label: "Notes", required: false },
];

function splitLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === delim) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseAmount(v: string): number {
  if (!v) return 0;
  let c = v.replace(/[$€£¥,\s]/g, "");
  if (c.startsWith("(") && c.endsWith(")")) c = "-" + c.slice(1, -1);
  return parseFloat(c) || 0;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const BudgetCsvImportDialog = ({ open, onOpenChange, onImported, tripId, categories, vendors }: Props) => {
  const { orgId } = useOrgId();
  const [step, setStep] = useState<Step>("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState("");
  const [defaultCategory, setDefaultCategory] = useState("");
  const [skipTotals, setSkipTotals] = useState(true);
  const [detectHeaders, setDetectHeaders] = useState(true);
  const [createMissing, setCreateMissing] = useState(true);
  const [parsed, setParsed] = useState<any[]>([]);
  const [stats, setStats] = useState({ skippedTotals: 0, detectedHeaders: 0, newCategories: [] as string[] });
  const [results, setResults] = useState({ success: 0, failed: 0 });
  const fileRef = useRef<HTMLInputElement>(null);
  const isPicking = useRef(false);

  const reset = () => {
    setStep("upload"); setCsvHeaders([]); setCsvRows([]); setMappings({}); setPasteText("");
    setDefaultCategory(""); setSkipTotals(true); setDetectHeaders(true); setCreateMissing(true);
    setParsed([]); setStats({ skippedTotals: 0, detectedHeaders: 0, newCategories: [] }); setResults({ success: 0, failed: 0 });
  };

  const parseText = (text: string) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { toast.error("Need a header row + at least one data row"); return; }
    const delim = (lines[0].split("\t").length > lines[0].split(",").length) ? "\t" : ",";
    const headers = splitLine(lines[0], delim);
    const rows = lines.slice(1).map(l => splitLine(l, delim));
    setCsvHeaders(headers);
    setCsvRows(rows);

    const auto: Record<string, string> = {};
    const find = (...patterns: string[]) => headers.find(h => patterns.some(p => norm(h).includes(p)));
    const item = find("lineitem", "item", "description", "name");
    const cat = find("category", "section", "group");
    const est = find("estimated", "budget", "estimate");
    const neg = find("negotiated", "quoted");
    const act = find("actual", "final");
    const paid = find("paidtodate", "paid", "deposit");
    const vend = find("vendor", "payee", "supplier");
    const conf = find("confirmation", "ref");
    const note = find("note", "memo", "comment");
    if (item) auto.item_name = item;
    if (cat) auto.category = cat;
    if (est) auto.estimated_budget = est;
    if (neg) auto.negotiated = neg;
    if (act) auto.actual = act;
    if (paid) auto.deposit_amount = paid;
    if (vend) auto.vendor = vend;
    if (conf) auto.confirmation_number = conf;
    if (note) auto.notes = note;
    setMappings(auto);
    setStep("map");
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    isPicking.current = false;
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => parseText(ev.target?.result as string);
    r.readAsText(f);
    e.target.value = "";
  };

  const matchCategory = (name: string): string | null => {
    const n = norm(name);
    const exact = categories.find(c => norm(c.name) === n);
    if (exact) return exact.name;
    const partial = categories.find(c => norm(c.name).includes(n) || n.includes(norm(c.name)));
    return partial?.name || null;
  };

  const matchVendor = (name: string): string | null => {
    if (!name) return null;
    const n = norm(name);
    const exact = vendors.find(v => norm(v.name) === n);
    return exact?.id || null;
  };

  const handlePreview = () => {
    if (!mappings.item_name) { toast.error("Map the Item / Line Item column"); return; }
    const idx: Record<string, number> = {};
    csvHeaders.forEach((h, i) => idx[h] = i);
    const get = (row: string[], key: string) => {
      const h = mappings[key]; if (!h) return ""; return row[idx[h]]?.trim() || "";
    };

    let activeCategory = defaultCategory || "";
    let skippedTotals = 0, detectedHeaders = 0;
    const out: any[] = [];
    const newCats = new Set<string>();

    for (let r = 0; r < csvRows.length; r++) {
      const row = csvRows[r];
      const name = get(row, "item_name");
      if (!name) continue;
      if (skipTotals && name.toUpperCase() === "TOTAL") { skippedTotals++; continue; }

      const est = parseAmount(get(row, "estimated_budget"));
      const neg = parseAmount(get(row, "negotiated"));
      const act = parseAmount(get(row, "actual"));
      const paid = parseAmount(get(row, "deposit_amount"));

      const csvCat = get(row, "category");

      // Detect category header: all numeric cols are 0 AND next row is TOTAL (also all zero)
      if (detectHeaders && !csvCat && est === 0 && neg === 0 && act === 0 && paid === 0) {
        const next = csvRows[r + 1];
        if (next) {
          const nextName = get(next, "item_name");
          if (nextName && nextName.toUpperCase() === "TOTAL") {
            // It's a category header
            activeCategory = name.trim();
            const matched = matchCategory(activeCategory);
            if (!matched) newCats.add(activeCategory);
            else activeCategory = matched;
            detectedHeaders++;
            continue;
          }
        }
      }

      // Determine category
      let category = csvCat || activeCategory || defaultCategory || "";
      if (category) {
        const matched = matchCategory(category);
        if (matched) category = matched;
        else if (createMissing) newCats.add(category);
      }

      // Truncate long item names; remainder -> notes
      let itemName = name;
      let extraNote = get(row, "notes");
      if (itemName.length > 200) {
        const overflow = itemName.slice(200);
        itemName = itemName.slice(0, 200);
        extraNote = (extraNote ? extraNote + "\n\n" : "") + overflow;
      }

      const cost = neg > 0 ? neg : (act > 0 ? act : null);
      const vendorName = get(row, "vendor");

      out.push({
        item_name: itemName,
        category: category || null,
        estimated_budget: est || 0,
        cost,
        deposit_amount: paid || 0,
        notes: extraNote || null,
        confirmation_number: get(row, "confirmation_number") || null,
        vendor_id: matchVendor(vendorName),
        _vendor_name: vendorName,
      });
    }

    if (out.length === 0) { toast.error("No items parsed. Check column mapping."); return; }
    setParsed(out);
    setStats({ skippedTotals, detectedHeaders, newCategories: Array.from(newCats) });
    setStep("preview");
  };

  const handleImport = async () => {
    if (!orgId) return;
    setStep("importing");

    // Create missing categories first
    if (createMissing && stats.newCategories.length > 0) {
      const maxSort = Math.max(0, ...categories.map(c => c.sort_order || 0));
      const rows = stats.newCategories.map((name, i) => ({
        org_id: orgId, name, sort_order: maxSort + (i + 1) * 10, is_default: false,
      }));
      await (supabase.from("event_budget_categories" as any) as any).insert(rows);
    }

    let success = 0, failed = 0;
    const payload = parsed.map(p => ({
      trip_id: tripId,
      item_name: p.item_name,
      category: p.category,
      estimated_budget: p.estimated_budget,
      cost: p.cost,
      extras: 0,
      deposit_amount: p.deposit_amount,
      notes: p.notes,
      confirmation_number: p.confirmation_number,
      vendor_id: p.vendor_id,
      charge_mgmt_fee: true,
    }));

    for (let i = 0; i < payload.length; i += 50) {
      const chunk = payload.slice(i, i + 50);
      const { data, error } = await (supabase.from("trip_vendors" as any) as any).insert(chunk).select("id");
      if (error) {
        for (const row of chunk) {
          const { error: e2 } = await (supabase.from("trip_vendors" as any) as any).insert(row);
          if (e2) failed++; else success++;
        }
      } else {
        success += (data as any[])?.length || chunk.length;
      }
    }

    setResults({ success, failed });
    setStep("done");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && isPicking.current) return; if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Import Budget Items</DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload or paste a CSV of budget items. Works with Planning Pod exports — TOTAL rows and category headers are detected automatically.
            </p>
            <div
              onClick={() => { isPicking.current = true; fileRef.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("border-accent", "bg-accent/5"); }}
              onDragLeave={(e) => { e.preventDefault(); e.currentTarget.classList.remove("border-accent", "bg-accent/5"); }}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("border-accent", "bg-accent/5");
                const f = e.dataTransfer.files?.[0];
                if (f) { const r = new FileReader(); r.onload = (ev) => parseText(ev.target?.result as string); r.readAsText(f); }
              }}
              className="border-2 border-dashed border-border rounded-xl p-8 flex flex-col items-center gap-3 cursor-pointer hover:border-accent/50 transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <Upload className="w-5 h-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">Drop your CSV here</p>
              <p className="text-xs text-muted-foreground">or click to browse (.csv, .tsv, .txt)</p>
            </div>
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={handleFile} />

            <div className="flex items-center gap-3">
              <div className="h-px bg-border flex-1" />
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Or paste</span>
              <div className="h-px bg-border flex-1" />
            </div>

            <Textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"Line Item,Estimated,Negotiated,Actual,Paid To Date\nVenue,5000,4500,4500,1000\nFlorist,1500,,,0"}
              className="font-mono text-xs min-h-[140px]"
            />
            <Button onClick={() => parseText(pasteText)} disabled={!pasteText.trim()} className="w-full">
              Parse pasted data
            </Button>
          </div>
        )}

        {step === "map" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="w-4 h-4" />
              <span className="font-medium">{csvRows.length} rows found</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FIELDS.map(f => (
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
                <label className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-1.5 block">Default category (fallback)</label>
                <Select value={defaultCategory || "none"} onValueChange={v => setDefaultCategory(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {categories.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Skip TOTAL / subtotal rows</span>
                <Switch checked={skipTotals} onCheckedChange={setSkipTotals} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Detect category headers (all-zero rows)</span>
                <Switch checked={detectHeaders} onCheckedChange={setDetectHeaders} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Auto-create missing categories</span>
                <Switch checked={createMissing} onCheckedChange={setCreateMissing} />
              </div>
            </div>

            <Button onClick={handlePreview} className="w-full gap-2">
              Preview <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm flex-wrap">
              <span className="px-2 py-1 rounded-md bg-primary/10 text-primary font-semibold text-xs">{parsed.length} items</span>
              {stats.detectedHeaders > 0 && <span className="px-2 py-1 rounded-md bg-muted text-muted-foreground font-semibold text-xs">{stats.detectedHeaders} category headers detected</span>}
              {stats.skippedTotals > 0 && <span className="px-2 py-1 rounded-md bg-muted text-muted-foreground font-semibold text-xs">{stats.skippedTotals} TOTAL rows skipped</span>}
              {stats.newCategories.length > 0 && createMissing && (
                <span className="px-2 py-1 rounded-md bg-amber-500/10 text-amber-600 font-semibold text-xs">{stats.newCategories.length} new categories will be created</span>
              )}
            </div>

            <div className="border border-border rounded-lg overflow-hidden max-h-[40vh] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0">
                  <tr className="bg-muted border-b border-border">
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Item</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Category</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Est.</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Cost</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.slice(0, 50).map((e, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-3 py-2 text-foreground truncate max-w-[220px]">{e.item_name}</td>
                      <td className="px-3 py-2 text-muted-foreground truncate max-w-[140px]">{e.category || "—"}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">${(e.estimated_budget || 0).toFixed(0)}</td>
                      <td className="px-3 py-2 text-right text-foreground">{e.cost ? `$${e.cost.toFixed(0)}` : "—"}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">${(e.deposit_amount || 0).toFixed(0)}</td>
                    </tr>
                  ))}
                  {parsed.length > 50 && (
                    <tr><td colSpan={5} className="px-3 py-2 text-center text-muted-foreground">…and {parsed.length - 50} more</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("map")} className="flex-1">Back</Button>
              <Button onClick={handleImport} className="flex-1">Import {parsed.length} Items</Button>
            </div>
          </div>
        )}

        {step === "importing" && (
          <div className="flex flex-col items-center py-12 gap-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Importing budget items…</p>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <div className="flex flex-col items-center py-6 gap-3">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
              <p className="text-lg font-semibold text-foreground">Import Complete</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-green-500/10 p-3">
                <p className="text-xl font-bold text-green-600">{results.success}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Imported</p>
              </div>
              {results.failed > 0 && (
                <div className="rounded-lg bg-destructive/10 p-3">
                  <p className="text-xl font-bold text-destructive">{results.failed}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Failed</p>
                </div>
              )}
            </div>
            <Button onClick={() => { onOpenChange(false); reset(); onImported(); }} className="w-full">Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default BudgetCsvImportDialog;
