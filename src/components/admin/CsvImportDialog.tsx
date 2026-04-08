import { useState, useRef, useEffect, useCallback } from "react";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, FileText, AlertCircle, CheckCircle2, X, Plus, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface CustomFieldMapping {
  id: string;
  field_name: string;
  field_type: string;
  field_options: string[];
  is_required: boolean;
}

interface CsvImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
  table: "clients" | "vendors";
  title: string;
  fieldMappings: { dbColumn: string; label: string; required?: boolean }[];
  /** Optional custom fields to include in the mapping */
  customFields?: CustomFieldMapping[];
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

const CsvImportDialog = ({ open, onOpenChange, onImported, table, title, fieldMappings, customFields = [], tagConfig }: CsvImportDialogProps) => {
  const [step, setStep] = useState<"upload" | "map" | "duplicates" | "importing" | "done">("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [staticValues, setStaticValues] = useState<Record<string, string>>({});
  const [useStatic, setUseStatic] = useState<Record<string, boolean>>({});
  const [customMappings, setCustomMappings] = useState<Record<string, string>>({});
  const [customStaticValues, setCustomStaticValues] = useState<Record<string, string>>({});
  const [useCustomStatic, setUseCustomStatic] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState({ success: 0, failed: 0, updated: 0 });
  const [failedRows, setFailedRows] = useState<{ row: Record<string, any>; reason: string }[]>([]);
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
    setCustomMappings({});
    setCustomStaticValues({});
    setUseCustomStatic({});
    setResults({ success: 0, failed: 0, updated: 0 });
    setFailedRows([]);
    setSelectedTagIds(new Set());
    setTagSearch("");
    setDuplicateEmails([]);
    setDuplicateAction("skip");
    setPreparedRows([]);
    setExistingByEmail({});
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

      const autoMap: Record<string, string> = {};
      fieldMappings.forEach((fm) => {
        const match = headers.find(
          (h) => h.toLowerCase().replace(/[_\s]/g, "") === fm.label.toLowerCase().replace(/[_\s]/g, "")
        ) || headers.find(
          (h) => h.toLowerCase().replace(/[_\s]/g, "") === fm.dbColumn.toLowerCase().replace(/[_\s]/g, "")
        );
        if (match) autoMap[fm.dbColumn] = match;
      });
      setMappings(autoMap);

      // Auto-map custom fields
      const autoCustomMap: Record<string, string> = {};
      customFields.forEach((cf) => {
        const match = headers.find(
          (h) => h.toLowerCase().replace(/[_\s]/g, "") === cf.field_name.toLowerCase().replace(/[_\s]/g, "")
        );
        if (match) autoCustomMap[cf.id] = match;
      });
      setCustomMappings(autoCustomMap);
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
          if (val) record[fm.dbColumn] = val;
        }
      }
      // Extract custom field values and attach as metadata
      const cfValues: Record<string, string> = {};
      for (const cf of customFields) {
        if (useCustomStatic[cf.id]) {
          const val = customStaticValues[cf.id]?.trim();
          if (val) cfValues[cf.id] = val;
        } else {
          const csvHeader = customMappings[cf.id];
          if (!csvHeader) continue;
          const idx = headerIndexMap[csvHeader];
          const val = row[idx]?.trim() || "";
          if (val) cfValues[cf.id] = val;
        }
      }
      record.__customFieldValues = cfValues;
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

    // Check for duplicates by email
    const emailsInCsv = validRows.map((r) => (r.email as string)?.toLowerCase()).filter(Boolean);
    if (emailsInCsv.length > 0) {
      // Fetch existing emails from the table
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

    // Track custom field values per row for later saving
    const rowCustomValues: Record<string, string>[] = [];

    for (const row of validRows) {
      const { __customFieldValues, ...dbRow } = row;
      const email = (dbRow.email as string)?.toLowerCase();
      const existingId = email ? existingMap[email] : undefined;
      if (existingId) {
        if (action === "update") {
          updateRows.push({ id: existingId, data: dbRow });
          rowCustomValues.push(__customFieldValues || {});
        }
      } else {
        newRows.push({ ...dbRow, is_read: true });
        rowCustomValues.push(__customFieldValues || {});
      }
    }

    const insertedIds: string[] = [];
    let newRowIdx = 0;
    const cfValuesForInserted: Record<string, string>[] = [];

    // Batch insert new rows in chunks of 50, fall back to individual on failure
    for (let i = 0; i < newRows.length; i += 50) {
      const chunk = newRows.slice(i, i + 50);
      const { data, error } = await (supabase.from(table) as any).insert(chunk as any).select("id");
      if (error) {
        for (let j = 0; j < chunk.length; j++) {
          const row = chunk[j];
          const { data: singleData, error: singleErr } = await (supabase.from(table) as any).insert(row as any).select("id");
          if (singleErr) {
            console.warn("Row import failed:", singleErr.message, row);
            errors.push({ row, reason: singleErr.message });
            failed++;
          } else {
            success++;
            const id = (singleData as any[])[0].id;
            insertedIds.push(id);
            cfValuesForInserted.push(rowCustomValues[i + j] || {});
          }
        }
      } else {
        const ids = (data as any[]).map((r: any) => r.id);
        success += ids.length;
        insertedIds.push(...ids);
        for (let j = 0; j < ids.length; j++) {
          cfValuesForInserted.push(rowCustomValues[i + j] || {});
        }
      }
    }

    // Update duplicates
    const updateOffset = newRows.length;
    for (let ui = 0; ui < updateRows.length; ui++) {
      const upd = updateRows[ui];
      const { error } = await (supabase.from(table) as any).update(upd.data).eq("id", upd.id);
      if (error) {
        errors.push({ row: upd.data, reason: error.message });
        failed++;
      } else {
        updated++;
        insertedIds.push(upd.id);
        cfValuesForInserted.push(rowCustomValues[updateOffset + ui] || {});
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

    // Save custom field values for all imported/updated records
    if (customFields.length > 0 && insertedIds.length > 0) {
      const cfRows: { custom_field_id: string; entity_id: string; value: string }[] = [];
      for (let i = 0; i < insertedIds.length; i++) {
        const entityId = insertedIds[i];
        const vals = cfValuesForInserted[i] || {};
        for (const [fieldId, value] of Object.entries(vals)) {
          if (value) cfRows.push({ custom_field_id: fieldId, entity_id: entityId, value });
        }
      }
      for (let i = 0; i < cfRows.length; i += 200) {
        await (supabase.from("custom_field_values") as any).upsert(
          cfRows.slice(i, i + 200),
          { onConflict: "custom_field_id,entity_id" }
        );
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
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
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

            {/* Custom fields mapping */}
            {customFields.length > 0 && (
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Custom Fields</p>
                {customFields.map((cf) => (
                  <div key={cf.id} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-sans text-foreground">
                        {cf.field_name}{cf.is_required && <span className="text-destructive ml-0.5">*</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => setUseCustomStatic({ ...useCustomStatic, [cf.id]: !useCustomStatic[cf.id] })}
                        className="text-[11px] font-sans text-accent hover:underline"
                      >
                        {useCustomStatic[cf.id] ? "Map to column" : "Type a value"}
                      </button>
                    </div>
                    {useCustomStatic[cf.id] ? (
                      cf.field_type === "select" || cf.field_type === "multi_select" ? (
                        <select
                          value={customStaticValues[cf.id] || ""}
                          onChange={(e) => setCustomStaticValues({ ...customStaticValues, [cf.id]: e.target.value })}
                          className="w-full px-3 py-1.5 border border-border rounded-sm text-sm bg-background text-foreground"
                        >
                          <option value="">— Select —</option>
                          {cf.field_options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          placeholder={`Value for all rows…`}
                          value={customStaticValues[cf.id] || ""}
                          onChange={(e) => setCustomStaticValues({ ...customStaticValues, [cf.id]: e.target.value })}
                          className="text-sm"
                        />
                      )
                    ) : (
                      <select
                        value={customMappings[cf.id] || ""}
                        onChange={(e) => setCustomMappings({ ...customMappings, [cf.id]: e.target.value })}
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
            )}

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
