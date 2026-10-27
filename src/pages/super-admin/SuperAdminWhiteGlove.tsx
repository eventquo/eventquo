import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Download, Loader2, Sparkles, FileText, CheckCircle2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseCsv, autoMap, FIELDS, type ImportKind } from "@/lib/whiteGloveImport";

type Req = {
  id: string; org_id: string; source_system: string; data_types: string[]; notes: string | null;
  wants_us_to_export: boolean; files: { name: string; path: string; size: number }[]; status: string;
  import_summary: Record<string, { created: number; skipped: number; failed: number }> | null; created_at: string;
  org_name?: string;
};

const STATUS_STYLE: Record<string, string> = { new: "bg-amber-500/15 text-amber-700", in_progress: "bg-blue-500/15 text-blue-700", complete: "bg-emerald-500/15 text-emerald-700" };

const SuperAdminWhiteGlove = () => {
  const [reqs, setReqs] = useState<Req[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Req | null>(null);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("white_glove_requests").select("*").order("created_at", { ascending: false });
    const rows = (data || []) as unknown as Req[];
    const ids = [...new Set(rows.map((r) => r.org_id))];
    if (ids.length) {
      const { data: orgs } = await supabase.from("organizations").select("id,name").in("id", ids);
      const m = new Map((orgs || []).map((o) => [o.id, o.name]));
      rows.forEach((r) => (r.org_name = m.get(r.org_id) || "Unknown"));
    }
    setReqs(rows);
    setSelected((s) => (s ? rows.find((r) => r.id === s.id) || null : rows[0] || null));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-6">
      <AdminPageHeader title="White Glove Queue" description="Subscriber data uploads waiting to be imported." />
      {loading ? <Loader2 className="w-6 h-6 animate-spin mx-auto text-muted-foreground" /> : reqs.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">No submissions yet. Turn on White Glove for a subscriber from their Subscription page.</div>
      ) : (
        <div className="grid lg:grid-cols-[320px_1fr] gap-6">
          <div className="space-y-2">
            {reqs.map((r) => (
              <button key={r.id} onClick={() => setSelected(r)}
                className={`w-full text-left rounded-xl border p-3 bg-card ${selected?.id === r.id ? "ring-2 ring-primary/40 border-primary" : "hover:bg-muted"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{r.org_name}</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full capitalize ${STATUS_STYLE[r.status] || ""}`}>{r.status.replace("_", " ")}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{r.source_system} · {r.files.length} file(s) · {new Date(r.created_at).toLocaleDateString()}</p>
              </button>
            ))}
          </div>
          {selected && <RequestDetail key={selected.id} req={selected} onChanged={load} />}
        </div>
      )}
    </div>
  );
};

const RequestDetail = ({ req, onChanged }: { req: Req; onChanged: () => void }) => {
  const [completing, setCompleting] = useState(false);

  const download = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from("white-glove").download(path);
    if (error || !data) { toast.error("Download failed"); return; }
    const url = URL.createObjectURL(data);
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const complete = async () => {
    setCompleting(true);
    const { data, error } = await supabase.functions.invoke("white-glove", { body: { action: "complete", request_id: req.id } });
    setCompleting(false);
    if (error) { toast.error("Couldn't mark complete"); return; }
    toast.success(data?.emailed ? "Marked complete — subscriber emailed" : "Marked complete (no email on file)");
    onChanged();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-lg font-semibold">{req.org_name}</h2>
            <p className="text-sm text-muted-foreground">From {req.source_system}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild><Link to={`/super-admin/subscriptions/${req.org_id}`}>Subscriber</Link></Button>
            <Button size="sm" onClick={complete} disabled={completing || req.status === "complete"}>
              {completing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1" />}
              {req.status === "complete" ? "Completed" : "Mark complete & email"}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">{req.data_types.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</div>
        {req.wants_us_to_export && <p className="text-sm font-medium text-amber-700">⚠ They want us to do the export for them.</p>}
        {req.notes && <p className="text-sm whitespace-pre-wrap rounded-lg bg-muted/50 p-3">{req.notes}</p>}
        <div className="space-y-1.5">
          {req.files.map((f) => (
            <div key={f.path} className="flex items-center gap-2 text-sm rounded-lg border px-3 py-2">
              <FileText className="w-4 h-4 text-muted-foreground" /><span className="flex-1 truncate">{f.name}</span>
              <Button size="sm" variant="ghost" onClick={() => download(f.path, f.name)}><Download className="w-4 h-4" /></Button>
            </div>
          ))}
        </div>
        {req.import_summary && (
          <div className="text-xs text-muted-foreground">
            {Object.entries(req.import_summary).map(([k, v]) => <div key={k} className="capitalize">{k}: {v.created} added, {v.skipped} skipped, {v.failed} failed</div>)}
          </div>
        )}
      </div>
      <ImportStudio req={req} onImported={onChanged} />
    </div>
  );
};

const ImportStudio = ({ req, onImported }: { req: Req; onImported: () => void }) => {
  const csvFiles = req.files.filter((f) => /\.csv$/i.test(f.name));
  const [kind, setKind] = useState<ImportKind>("contacts");
  const [fileName, setFileName] = useState<string>("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const loadText = (name: string, text: string) => {
    const parsed = parseCsv(text);
    if (parsed.length < 2) { toast.error("No rows found in that file"); return; }
    setFileName(name); setHeaders(parsed[0]); setRows(parsed.slice(1).filter((r) => r.some((c) => c.trim())));
    setMapping(autoMap(parsed[0], kind));
  };
  const loadStored = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from("white-glove").download(path);
    if (error || !data) { toast.error("Couldn't open file"); return; }
    loadText(name, await data.text());
  };
  useEffect(() => { if (headers.length) setMapping(autoMap(headers, kind)); }, [kind]);

  const mapped = useMemo(() => rows.map((r) => {
    const o: Record<string, string> = {};
    Object.entries(mapping).forEach(([field, h]) => { const i = headers.indexOf(h); if (i >= 0 && r[i]) o[field] = r[i]; });
    return o;
  }), [rows, mapping, headers]);

  const run = async () => {
    setBusy(true);
    let tot = { created: 0, skipped: 0, failed: 0 };
    try {
      for (let i = 0; i < mapped.length; i += 500) {
        const { data, error } = await supabase.functions.invoke("white-glove", { body: { action: "import", request_id: req.id, kind, rows: mapped.slice(i, i + 500) } });
        if (error) throw error;
        tot = { created: tot.created + data.created, skipped: tot.skipped + data.skipped, failed: tot.failed + data.failed };
      }
      toast.success(`Imported: ${tot.created} added, ${tot.skipped} skipped${tot.failed ? `, ${tot.failed} failed` : ""}`);
      onImported();
    } catch { toast.error("Import failed"); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <h3 className="font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4" /> Import Studio</h3>
      <p className="text-xs text-muted-foreground">Pick a CSV, check the auto-matched columns, and import straight into this subscriber's account. Duplicates (same email / name) are skipped. Excel files: open and save as CSV, then use "Upload CSV".</p>
      <div className="flex flex-wrap gap-2 items-center">
        <Select value={kind} onValueChange={(v) => setKind(v as ImportKind)}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="contacts">Contacts</SelectItem>
            <SelectItem value="events">Events (+ contacts)</SelectItem>
            <SelectItem value="companies">Companies</SelectItem>
          </SelectContent>
        </Select>
        {csvFiles.map((f) => (
          <Button key={f.path} size="sm" variant={fileName === f.name ? "default" : "outline"} onClick={() => loadStored(f.path, f.name)}>{f.name}</Button>
        ))}
        <label className="inline-flex items-center gap-1.5 text-sm border rounded-md px-3 py-1.5 cursor-pointer hover:bg-muted">
          <Upload className="w-4 h-4" /> Upload CSV
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(f.name, await f.text()); e.target.value = ""; }} />
        </label>
      </div>

      {headers.length > 0 && (
        <>
          <div className="grid sm:grid-cols-2 gap-2">
            {FIELDS[kind].map((f) => (
              <div key={f.key} className="flex items-center gap-2">
                <span className="text-sm w-32 shrink-0">{f.label}</span>
                <Select value={mapping[f.key] || "__none"} onValueChange={(v) => setMapping({ ...mapping, [f.key]: v === "__none" ? "" : v })}>
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">— skip —</SelectItem>
                    {headers.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="text-xs w-full">
              <thead className="bg-muted/50"><tr>{FIELDS[kind].filter((f) => mapping[f.key]).map((f) => <th key={f.key} className="text-left p-2 font-medium">{f.label}</th>)}</tr></thead>
              <tbody>{mapped.slice(0, 5).map((r, i) => <tr key={i} className="border-t">{FIELDS[kind].filter((f) => mapping[f.key]).map((f) => <td key={f.key} className="p-2 truncate max-w-[160px]">{r[f.key]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-sm">Found <strong>{rows.length}</strong> rows in {fileName}</p>
            <Button onClick={run} disabled={busy}>{busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Import into {req.org_name}</Button>
          </div>
        </>
      )}
    </div>
  );
};

export default SuperAdminWhiteGlove;
