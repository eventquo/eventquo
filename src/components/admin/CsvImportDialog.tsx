import { useState, useRef, useEffect, useCallback } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, FileText, AlertCircle, CheckCircle2, X, Plus, Loader2, Package, icons as LucideIcons } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const CATEGORY_ICONS = [
  "package", "calendar", "heart", "party-popper", "cake", "music", "camera", "mic",
  "sparkles", "gem", "wine", "gift", "star", "crown", "flower-2", "palette",
  "tent", "building-2", "trees", "mountain", "umbrella", "wand-2", "glasses",
  "utensils", "car", "plane", "hotel", "scissors", "video", "printer",
  "shirt", "headphones", "lamp", "armchair", "store", "truck", "hand-heart", "map-pin",
];

const CATEGORY_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
  "#c9a96e", "#6b7280",
];

const CategoryIcon = ({ name }: { name: string }) => {
  const pascal = name.split("-").map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join("");
  const Comp = (LucideIcons as any)[pascal];
  if (!Comp) return <Package className="w-4 h-4" />;
  return <Comp className="w-4 h-4" />;
};

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
  table: "clients" | "vendors";
  title: string;
  fieldMappings: { dbColumn: string; label: string; required?: boolean; selectOptions?: { value: string; label: string }[]; aliases?: string[] }[];
  /** Optional example CSV content shown in the upload step + downloadable as a template */
  exampleCsv?: { headers: string[]; rows: string[][]; filename?: string };
  /** Optional extra instructions shown in the upload step */
  instructions?: string[];
  /** Optional category resolver — when provided, prompts the user to create unknown category values with icon + color before import */
  categoryConfig?: {
    /** dbColumn the category lives in (e.g. "category") */
    field: string;
    /** Names of existing categories (case-insensitive comparison) */
    existing: string[];
    /** Called with new categories to create before import proceeds */
    onCreateCategories: (cats: { name: string; icon: string; color: string }[]) => Promise<void>;
  };
  /** Optional tag config — when provided, shows a tag picker in the mapping step */
  tagConfig?: {
    /** Table that holds all tags, e.g. "tags" or "sa_tags" */
    tagTable: string;
    /** Junction table, e.g. "contact_tags" or "sa_lead_tags" */
    junctionTable: string;
    /** FK column in the junction table pointing to the imported entity, e.g. "client_id" */
    fkColumn: string;
    /** Extra select columns beyond id/name/color, e.g. "group_name" */
    extraColumns?: string;
    /** For org-scoped tags: function to get org_id filter value */
    getOrgId?: () => Promise<string | null>;
    /** For creating new tags: extra fields to include */
    createExtras?: () => Promise<Record<string, any>>;
  };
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

interface TagOption {
  id: string;
  name: string;
  color: string;
}

const CsvImportDialog = ({ open, onOpenChange, onImported, table, title, fieldMappings, tagConfig, exampleCsv, instructions, categoryConfig }: CsvImportDialogProps) => {
  const [step, setStep] = useState<"upload" | "map" | "categories" | "duplicates" | "importing" | "done">("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [staticValues, setStaticValues] = useState<Record<string, string>>({});
  const [useStatic, setUseStatic] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState({ success: 0, failed: 0, updated: 0 });
  const [failedRows, setFailedRows] = useState<{ row: Record<string, any>; reason: string }[]>([]);
  // Unknown category review
  const [unknownCategories, setUnknownCategories] = useState<{ name: string; icon: string; color: string; skip: boolean }[]>([]);
  // Duplicate detection state
  const [duplicateEmails, setDuplicateEmails] = useState<string[]>([]);
  const [duplicateAction, setDuplicateAction] = useState<"skip" | "update">("skip");
  const [preparedRows, setPreparedRows] = useState<Record<string, any>[]>([]);
  const [existingByEmail, setExistingByEmail] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const isPickingFile = useRef(false);

  // Tag state
  const [allTags, setAllTags] = useState<TagOption[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(new Set());
  const [tagSearch, setTagSearch] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);

  const fetchTags = useCallback(async () => {
    if (!tagConfig) return;
    const cols = `id, name, color${tagConfig.extraColumns ? `, ${tagConfig.extraColumns}` : ""}`;
    let query = (supabase.from(tagConfig.tagTable as any) as any).select(cols).order("name");
    const { data } = await query;
    setAllTags((data as TagOption[]) || []);
  }, [tagConfig]);

  useEffect(() => {
    if (open && tagConfig) fetchTags();
  }, [open, fetchTags]);

  const reset = () => {
    setStep("upload");
    setCsvHeaders([]);
    setCsvRows([]);
    setMappings({});
    setStaticValues({});
    setUseStatic({});
    setResults({ success: 0, failed: 0, updated: 0 });
    setFailedRows([]);
    setSelectedTagIds(new Set());
    setTagSearch("");
    setDuplicateEmails([]);
    setDuplicateAction("skip");
    setPreparedRows([]);
    setExistingByEmail({});
    setUnknownCategories([]);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    isPickingFile.current = false;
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

      const norm = (s: string) => s.toLowerCase().replace(/[_\s-]/g, "");
      const autoMap: Record<string, string> = {};
      fieldMappings.forEach((fm) => {
        const candidates = [fm.label, fm.dbColumn, ...(fm.aliases || [])].map(norm);
        const match = headers.find((h) => candidates.includes(norm(h)));
        if (match) autoMap[fm.dbColumn] = match;
      });
      setMappings(autoMap);
      setStep("map");
    };
    reader.readAsText(file);
  };

  const createTag = async () => {
    if (!tagConfig || !tagSearch.trim()) return;
    setCreatingTag(true);
    const extras = tagConfig.createExtras ? await tagConfig.createExtras() : {};
    const { data, error } = await (supabase.from(tagConfig.tagTable as any) as any)
      .insert({ name: tagSearch.trim(), color: "#6b7280", ...extras })
      .select("id, name, color")
      .single();
    if (error || !data) {
      toast.error("Failed to create tag");
      setCreatingTag(false);
      return;
    }
    const newTag = data as TagOption;
    setAllTags((prev) => [...prev, newTag].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedTagIds((prev) => new Set(prev).add(newTag.id));
    setTagSearch("");
    setCreatingTag(false);
    toast.success(`Tag "${newTag.name}" created`);
  };

  const handleImport = async () => {
    const requiredFieldsList = fieldMappings.filter((f) => f.required);
    for (const rf of requiredFieldsList) {
      if (!mappings[rf.dbColumn] && !useStatic[rf.dbColumn]) {
        toast.error(`"${rf.label}" is marked as required — please map it to a column or type a value`);
        return;
      }
      if (useStatic[rf.dbColumn] && !staticValues[rf.dbColumn]?.trim()) {
        toast.error(`"${rf.label}" is marked as required — please enter a value`);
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
          if (val) {
            // For fields with selectOptions, match CSV value to option label (case-insensitive)
            if (fm.selectOptions && fm.selectOptions.length > 0) {
              const matched = fm.selectOptions.find(
                (opt) => opt.label.toLowerCase() === val.toLowerCase() || opt.value.toLowerCase() === val.toLowerCase()
              );
              record[fm.dbColumn] = matched ? matched.value : val;
            } else {
              record[fm.dbColumn] = val;
            }
          }
        }
      }
      return record;
    });

    const validRows: Record<string, any>[] = [];
    const skippedRequired: { row: Record<string, any>; reason: string }[] = [];
    for (const r of rows) {
      const missingFields = requiredFieldsList.filter((rf) => !r[rf.dbColumn]).map((rf) => rf.label);
      if (missingFields.length > 0) {
        skippedRequired.push({ row: r, reason: `Missing required: ${missingFields.join(", ")}` });
      } else {
        validRows.push(r);
      }
    }
    setPreparedRows(validRows);
    setFailedRows(skippedRequired);

    // Check for unknown categories first
    if (categoryConfig) {
      const used = new Set<string>();
      for (const r of validRows) {
        const v = (r[categoryConfig.field] as string)?.trim();
        if (v) used.add(v);
      }
      const existingLower = new Set(categoryConfig.existing.map((c) => c.toLowerCase()));
      const unknown = Array.from(used).filter((c) => !existingLower.has(c.toLowerCase()));
      if (unknown.length > 0) {
        setUnknownCategories(unknown.map((name) => ({ name, icon: "package", color: "#6b7280", skip: false })));
        setStep("categories");
        return;
      }
    }

    await checkDuplicatesAndProceed(validRows);
  };

  const checkDuplicatesAndProceed = async (validRows: Record<string, any>[]) => {
    // Check for duplicates by email
    const emailsInCsv = validRows.map((r) => (r.email as string)?.toLowerCase()).filter(Boolean);
    if (emailsInCsv.length > 0) {
      const { data: existing } = await (supabase.from(table) as any)
        .select("id, email")
        .in("email", emailsInCsv);
      const existingMap: Record<string, string> = {};
      ((existing as any[]) || []).forEach((e: any) => {
        if (e.email) existingMap[e.email.toLowerCase()] = e.id;
      });
      const dupes = emailsInCsv.filter((e) => existingMap[e]);
      const uniqueDupes = [...new Set(dupes)];
      if (uniqueDupes.length > 0) {
        setExistingByEmail(existingMap);
        setDuplicateEmails(uniqueDupes);
        setStep("duplicates");
        return;
      }
    }

    // No duplicates — proceed directly
    await proceedImport(validRows, {});
  };

  const handleCategoriesContinue = async () => {
    if (!categoryConfig) {
      await checkDuplicatesAndProceed(preparedRows);
      return;
    }
    const toCreate = unknownCategories.filter((c) => !c.skip).map(({ name, icon, color }) => ({ name, icon, color }));
    const skipNames = new Set(unknownCategories.filter((c) => c.skip).map((c) => c.name.toLowerCase()));

    // Strip skipped categories from the rows
    const cleaned = preparedRows.map((r) => {
      const v = (r[categoryConfig.field] as string)?.trim();
      if (v && skipNames.has(v.toLowerCase())) {
        const next = { ...r };
        delete next[categoryConfig.field];
        return next;
      }
      return r;
    });

    if (toCreate.length > 0) {
      try {
        await categoryConfig.onCreateCategories(toCreate);
      } catch (err: any) {
        toast.error("Failed to create categories: " + (err?.message || "Unknown error"));
        return;
      }
    }

    setPreparedRows(cleaned);
    await checkDuplicatesAndProceed(cleaned);
  };

  const proceedImport = async (
    validRows: Record<string, any>[],
    existingMap: Record<string, string>,
    action: "skip" | "update" = "skip"
  ) => {
    setStep("importing");
    let success = 0;
    let failed = 0;
    let updated = 0;
    const errors: { row: Record<string, any>; reason: string }[] = [];

    const newRows: Record<string, any>[] = [];
    const updateRows: { id: string; data: Record<string, any> }[] = [];

    for (const row of validRows) {
      const email = (row.email as string)?.toLowerCase();
      const existingId = email ? existingMap[email] : undefined;
      if (existingId) {
        if (action === "update") {
          updateRows.push({ id: existingId, data: row });
        }
        // skip: do nothing
      } else {
        newRows.push({ ...row, is_read: true });
      }
    }

    const insertedIds: string[] = [];

    // Batch insert new rows in chunks of 50, fall back to individual on failure
    for (let i = 0; i < newRows.length; i += 50) {
      const chunk = newRows.slice(i, i + 50);
      const { data, error } = await (supabase.from(table) as any).insert(chunk as any).select("id");
      if (error) {
        // Batch failed — try inserting individually so one bad row doesn't kill the whole chunk
        for (const row of chunk) {
          const { data: singleData, error: singleErr } = await (supabase.from(table) as any).insert(row as any).select("id");
          if (singleErr) {
            console.warn("Row import failed:", singleErr.message, row);
            errors.push({ row, reason: singleErr.message });
            failed++;
          } else {
            success++;
            insertedIds.push((singleData as any[])[0].id);
          }
        }
      } else {
        success += (data as any[]).length;
        insertedIds.push(...(data as any[]).map((r: any) => r.id));
      }
    }

    // Update duplicates
    for (const upd of updateRows) {
      const { error } = await (supabase.from(table) as any).update(upd.data).eq("id", upd.id);
      if (error) {
        errors.push({ row: upd.data, reason: error.message });
        failed++;
      } else {
        updated++;
        insertedIds.push(upd.id); // so tags get applied
      }
    }

    // Apply selected tags to all imported/updated records
    if (tagConfig && selectedTagIds.size > 0 && insertedIds.length > 0) {
      const tagRows = insertedIds.flatMap((entityId) =>
        Array.from(selectedTagIds).map((tagId) => ({
          [tagConfig.fkColumn]: entityId,
          tag_id: tagId,
        }))
      );
      for (let i = 0; i < tagRows.length; i += 200) {
        const { error: tagError } = await (supabase.from(tagConfig.junctionTable as any) as any).insert(tagRows.slice(i, i + 200));
        if (tagError) {
          console.error("Tag insert error:", tagError);
          toast.error("Some tags could not be applied");
        }
      }
    }

    // Trigger flow processing for imported contacts (org-scoped)
    if (insertedIds.length > 0) {
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      if (orgId) {
        supabase.functions.invoke("process-flows", { body: { org_id: orgId } }).catch(() => {});
      }
    }

    setFailedRows((prev) => {
      const all = [...prev, ...errors];
      setResults({ success, failed: all.length, updated });
      return all;
    });
    setStep("done");
  };

  const filteredTags = allTags.filter((t) => t.name.toLowerCase().includes(tagSearch.toLowerCase()));
  const exactMatch = allTags.some((t) => t.name.toLowerCase() === tagSearch.trim().toLowerCase());

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && isPickingFile.current) return; if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif">{title}</DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Upload a CSV file with headers matching your data fields. The first row should contain column names.
            </p>
            <div
              onClick={() => { isPickingFile.current = true; fileRef.current?.click(); }}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add("border-accent", "bg-accent/5"); }}
              onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove("border-accent", "bg-accent/5"); }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.classList.remove("border-accent", "bg-accent/5");
                const file = e.dataTransfer.files?.[0];
                if (file && (file.type === "text/csv" || file.name.endsWith(".csv"))) {
                  const dt = new DataTransfer();
                  dt.items.add(file);
                  if (fileRef.current) {
                    fileRef.current.files = dt.files;
                    fileRef.current.dispatchEvent(new Event("change", { bubbles: true }));
                  }
                } else {
                  toast.error("Please drop a CSV file");
                }
              }}
              className="border-2 border-dashed border-border rounded-sm p-8 flex flex-col items-center gap-3 cursor-pointer hover:border-accent/50 transition-colors"
            >
              <Upload className="w-8 h-8 text-muted-foreground" />
              <p className="text-sm font-sans text-muted-foreground">Click or drag a CSV file here</p>
            </div>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />

            {/* Instructions */}
            <div className="rounded-sm border border-border bg-muted/30 p-3 space-y-1.5">
              <p className="text-xs font-sans font-medium text-foreground">Tips</p>
              <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
                <li>The first row must contain column headers.</li>
                <li>Required fields are marked with <span className="text-destructive">*</span> on the next step.</li>
                {tagConfig && <li>Multiple tags in one column? Separate them with commas (e.g. <code className="px-1 rounded bg-background">Premium, Referral</code>).</li>}
                <li>Existing records are matched by email — you can choose to skip or update duplicates.</li>
                <li>Common header names like <code className="px-1 rounded bg-background">Company Name</code>, <code className="px-1 rounded bg-background">Primary Contact</code>, <code className="px-1 rounded bg-background">Rating</code> auto-map to the correct field.</li>
                {instructions?.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </div>

            {/* Example CSV + template download */}
            {exampleCsv && (
              <details className="rounded-sm border border-border">
                <summary className="cursor-pointer select-none px-3 py-2 text-xs font-sans font-medium text-foreground hover:bg-muted/30 flex items-center justify-between gap-2">
                  <span>Show example CSV</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const escape = (v: string) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
                      const lines = [exampleCsv.headers, ...exampleCsv.rows].map((r) => r.map(escape).join(","));
                      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = exampleCsv.filename || "template.csv";
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    }}
                    className="text-[11px] text-primary font-medium hover:underline"
                  >
                    Download template
                  </button>
                </summary>
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-[11px]">
                    <thead className="bg-muted/40">
                      <tr>
                        {exampleCsv.headers.map((h) => (
                          <th key={h} className="text-left font-sans font-medium text-foreground px-2 py-1 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {exampleCsv.rows.map((row, i) => (
                        <tr key={i} className="border-t border-border">
                          {row.map((cell, j) => (
                            <td key={j} className="px-2 py-1 text-muted-foreground whitespace-nowrap">{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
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
                    <span className="text-sm font-sans text-foreground">
                       {fm.label}{fm.required && <span className="text-destructive ml-0.5">*</span>}
                     </span>
                    <button
                      type="button"
                      onClick={() => setUseStatic({ ...useStatic, [fm.dbColumn]: !useStatic[fm.dbColumn] })}
                      className="text-[11px] font-sans text-primary font-medium hover:underline"
                    >
                      {useStatic[fm.dbColumn] ? "Map to column" : (fm.selectOptions ? "Select a value" : "Type a value")}
                    </button>
                  </div>
                  {useStatic[fm.dbColumn] ? (
                    fm.selectOptions ? (
                      <select
                        value={staticValues[fm.dbColumn] || ""}
                        onChange={(e) => setStaticValues({ ...staticValues, [fm.dbColumn]: e.target.value })}
                        className="w-full px-3 py-1.5 border border-border rounded-sm text-sm bg-background text-foreground"
                      >
                        <option value="">— Select —</option>
                        {fm.selectOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        placeholder={`Value for all rows…`}
                        value={staticValues[fm.dbColumn] || ""}
                        onChange={(e) => setStaticValues({ ...staticValues, [fm.dbColumn]: e.target.value })}
                        className="text-sm"
                      />
                    )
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

            {/* Tag assignment section */}
            {tagConfig && (
              <div className="border-t border-border pt-4 space-y-2">
                <label className="text-sm font-sans font-medium text-foreground">Apply Tags to All Imported Records</label>
                <p className="text-xs text-muted-foreground">Select tags to automatically assign to every imported row.</p>
                
                {/* Selected tags */}
                {selectedTagIds.size > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {allTags.filter((t) => selectedTagIds.has(t.id)).map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-border bg-card"
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                        {tag.name}
                        <button
                          onClick={() => setSelectedTagIds((prev) => { const n = new Set(prev); n.delete(tag.id); return n; })}
                          className="text-muted-foreground hover:text-destructive transition-colors ml-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Tag search & picker */}
                <Input
                  placeholder="Search or create tags…"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  className="h-8 text-xs"
                />
                <div className="max-h-32 overflow-y-auto space-y-0.5 border border-border rounded-sm p-1">
                  {filteredTags.length === 0 && !tagSearch.trim() && (
                    <p className="text-xs text-muted-foreground text-center py-2">No tags yet. Type a name to create one.</p>
                  )}
                  {filteredTags.map((tag) => {
                    const isSelected = selectedTagIds.has(tag.id);
                    return (
                      <button
                        key={tag.id}
                        onClick={() =>
                          setSelectedTagIds((prev) => {
                            const n = new Set(prev);
                            if (isSelected) n.delete(tag.id); else n.add(tag.id);
                            return n;
                          })
                        }
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left ${isSelected ? "bg-accent/10 text-accent" : "hover:bg-muted text-foreground"}`}
                      >
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                        <span className="truncate flex-1">{tag.name}</span>
                        {isSelected && <span className="text-accent text-[10px]">✓</span>}
                      </button>
                    );
                  })}
                  {tagSearch.trim() && !exactMatch && tagConfig.createExtras && (
                    <button
                      onClick={createTag}
                      disabled={creatingTag}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors text-left hover:bg-muted text-primary border-t border-border mt-1 pt-1.5"
                    >
                      {creatingTag ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      <span>Create "{tagSearch.trim()}"</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => { reset(); }}>Cancel</Button>
              <Button size="sm" onClick={handleImport}>Import {csvRows.length} Rows</Button>
            </div>
          </div>
        )}

        {step === "categories" && categoryConfig && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-amber-600">
              <AlertCircle className="w-4 h-4" />
              <span className="font-medium">
                {unknownCategories.length} new categor{unknownCategories.length === 1 ? "y" : "ies"} found
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Pick an icon and color for each new category, or skip it (companies with that category will be imported uncategorized).
            </p>
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {unknownCategories.map((cat, idx) => {
                const update = (patch: Partial<typeof cat>) =>
                  setUnknownCategories((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
                return (
                  <div
                    key={cat.name}
                    className={`border border-border rounded-md p-3 space-y-2.5 ${cat.skip ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                        >
                          <CategoryIcon name={cat.icon} />
                        </span>
                        <span className="text-sm font-medium text-foreground truncate">{cat.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => update({ skip: !cat.skip })}
                        className="text-[11px] font-sans font-medium text-primary hover:underline shrink-0"
                      >
                        {cat.skip ? "Create instead" : "Skip"}
                      </button>
                    </div>
                    {!cat.skip && (
                      <>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Icon</p>
                          <div className="grid grid-cols-9 gap-1 max-h-24 overflow-y-auto p-0.5">
                            {CATEGORY_ICONS.map((iconName) => (
                              <button
                                key={iconName}
                                type="button"
                                onClick={() => update({ icon: iconName })}
                                className={`w-7 h-7 rounded-md flex items-center justify-center transition-all border ${
                                  cat.icon === iconName
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                                }`}
                              >
                                <CategoryIcon name={iconName} />
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Color</p>
                          <div className="flex flex-wrap gap-1.5">
                            {CATEGORY_COLORS.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => update({ color: c })}
                                className="w-6 h-6 rounded-full border-2 transition-all"
                                style={{
                                  backgroundColor: c,
                                  borderColor: cat.color === c ? "hsl(var(--foreground))" : "transparent",
                                  transform: cat.color === c ? "scale(1.15)" : "scale(1)",
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setStep("map")}>Back</Button>
              <Button size="sm" onClick={handleCategoriesContinue}>Continue</Button>
            </div>
          </div>
        )}

        {step === "duplicates" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-amber-600">
              <AlertCircle className="w-4 h-4" />
              <span className="font-medium">{duplicateEmails.length} duplicate email{duplicateEmails.length > 1 ? "s" : ""} found</span>
            </div>
            <div className="max-h-32 overflow-y-auto border border-border rounded-sm p-2 space-y-1">
              {duplicateEmails.map((email) => (
                <p key={email} className="text-xs text-muted-foreground font-mono truncate">{email}</p>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">What would you like to do with these duplicates?</p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dup-action"
                  checked={duplicateAction === "skip"}
                  onChange={() => setDuplicateAction("skip")}
                  className="accent-primary"
                />
                <span className="text-sm text-foreground">Skip duplicates — only import new contacts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dup-action"
                  checked={duplicateAction === "update"}
                  onChange={() => setDuplicateAction("update")}
                  className="accent-primary"
                />
                <span className="text-sm text-foreground">Update duplicates — overwrite existing records with CSV data</span>
              </label>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setStep("map")}>Back</Button>
              <Button size="sm" onClick={() => proceedImport(preparedRows, existingByEmail, duplicateAction)}>
                Continue Import
              </Button>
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
            <div className="flex justify-center gap-6 text-sm flex-wrap">
              {results.success > 0 && <span className="text-green-600 font-medium">{results.success} imported</span>}
              {results.updated > 0 && <span className="text-blue-600 font-medium">{results.updated} updated</span>}
            {results.failed > 0 && (
                <span className="text-destructive font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {results.failed} failed
                </span>
              )}
            </div>
            {failedRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest">Failure Details</p>
                <div className="max-h-40 overflow-y-auto border border-border rounded-lg p-2 space-y-2 bg-muted/30">
                  {failedRows.map((f, i) => {
                    const identifier = f.row.name || f.row.first_name ? `${f.row.first_name || ""} ${f.row.last_name || ""}`.trim() : f.row.email || `Row ${i + 1}`;
                    return (
                      <div key={i} className="text-xs space-y-0.5">
                        <p className="font-medium text-foreground truncate">{identifier}</p>
                        <p className="text-destructive/80 font-mono break-all">{f.reason}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
