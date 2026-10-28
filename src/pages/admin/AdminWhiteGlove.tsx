import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Sparkles, Upload, FileText, X, CheckCircle2, Loader2, ArrowLeft, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import WhiteGlovePlanPicker from "@/components/admin/WhiteGlovePlanPicker";
import { cn } from "@/lib/utils";
import { isPaidSubscriber } from "@/lib/whiteGloveEligibility";

const SOURCES: { id: string; label: string; steps: string[] }[] = [
  { id: "honeybook", label: "HoneyBook", steps: [
    "Log in to HoneyBook and click Contacts in the top menu.",
    "Click the three dots (⋯) or Export button in the top right and choose Export to CSV.",
    "Go to Projects (or Pipeline), select All Projects, and export to CSV the same way.",
    "Optional: from Company Settings → Services, take a screenshot or export of your packages.",
    "Upload the downloaded files below." ] },
  { id: "dubsado", label: "Dubsado", steps: [
    "Log in to Dubsado and click the gear icon (Settings) on the left.",
    "Open Export Data (under Business Settings).",
    "Download Clients, then download Projects / Jobs.",
    "Optional: download your Packages export too.",
    "Upload the downloaded files below." ] },
  { id: "aisle_planner", label: "Aisle Planner", steps: [
    "Log in to Aisle Planner and open Contacts.",
    "Click Export and save the CSV.",
    "Open Projects and export your project list (or screenshot it if export isn't available).",
    "Upload the files below." ] },
  { id: "rock_paper_coin", label: "Rock Paper Coin", steps: [
    "Log in to Rock Paper Coin and open Clients.",
    "Click Export Clients (CSV).",
    "Open Events / Contracts and export or screenshot your upcoming events.",
    "Upload the files below." ] },
  { id: "spreadsheet", label: "Excel / Google Sheets", steps: [
    "Open your spreadsheet.",
    "Google Sheets: File → Download → Comma-separated values (.csv). Excel: File → Save As → CSV.",
    "One tab per file is perfect (e.g. Contacts, Events, Vendors). Messy is fine — we'll clean it up.",
    "Upload the files below." ] },
  { id: "other", label: "Something else", steps: [
    "Look for an Export, Download, or Backup option in your current system's settings.",
    "If there isn't one, screenshots or PDFs work too.",
    "Or turn on “Do it for me” below and we'll take care of it.",
    "Upload whatever you have below." ] },
];

const DATA_TYPES = ["Contacts & Clients", "Events / Projects", "Companies / Vendors", "Packages & Pricing", "Invoices & Payments"];

type Req = { id: string; status: string; source_system: string; created_at: string; files: any[] };

const AdminWhiteGlove = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [source, setSource] = useState<string>("");
  const [types, setTypes] = useState<string[]>(["Contacts & Clients", "Events / Projects"]);
  const [files, setFiles] = useState<File[]>([]);
  const [doItForMe, setDoItForMe] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [existing, setExisting] = useState<Req | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [paid, setPaid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const [{ data: org }, { data: reqs }] = await Promise.all([
        supabase.from("organizations").select("white_glove_enabled, plan, is_active, trial_ends_at, stripe_subscription_id").eq("id", orgId).maybeSingle(),
        supabase.from("white_glove_requests").select("id,status,source_system,created_at,files").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1),
      ]);
      setEnabled(!!org?.white_glove_enabled);
      setPaid(isPaidSubscriber(org as any));
      setExisting((reqs?.[0] as Req) || null);
    })();
  }, [orgId]);

  const src = SOURCES.find((s) => s.id === source);
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const arr = Array.from(list).filter((f) => f.size <= 50 * 1024 * 1024);
    if (arr.length < list.length) toast.error("Files over 50MB were skipped");
    setFiles((prev) => [...prev, ...arr]);
  };

  const submit = async () => {
    if (!orgId || !user) return;
    if (!files.length && !doItForMe) { toast.error("Add at least one file, or turn on “Do it for me”"); return; }
    setSubmitting(true);
    try {
      const uploaded: { name: string; path: string; size: number }[] = [];
      for (const f of files) {
        const path = `${orgId}/${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
        const { error } = await supabase.storage.from("white-glove").upload(path, f);
        if (error) throw error;
        uploaded.push({ name: f.name, path, size: f.size });
      }
      const { data, error } = await supabase.from("white_glove_requests").insert({
        org_id: orgId, submitted_by: user.id, source_system: src?.label || "Other", data_types: types,
        notes: notes.trim() || null, wants_us_to_export: doItForMe, files: uploaded,
      }).select("id,status,source_system,created_at,files").single();
      if (error) throw error;
      supabase.functions.invoke("white-glove", { body: { action: "submitted", request_id: data.id } }).catch(() => {});
      setExisting(data as Req);
      toast.success("Sent! Our team is on it.");
    } catch (e: any) {
      toast.error(e?.message || "Upload failed");
    } finally { setSubmitting(false); }
  };

  if (enabled === null) return <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  if (!enabled) return (
    <div className="max-w-xl mx-auto p-8 text-center text-muted-foreground">White Glove Onboarding isn't available on this account.</div>
  );

  if (existing) return (
    <div className="max-w-xl mx-auto p-6 md:p-10">
      <div className="rounded-2xl border bg-card p-8 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
        <h1 className="text-2xl font-semibold">{existing.status === "complete" ? "Your migration is complete!" : "We've got your data"}</h1>
        <p className="text-muted-foreground">
          {existing.status === "complete"
            ? "Everything has been moved into EventQuo. Take a look around!"
            : "Our team is moving your information into EventQuo. We'll email you as soon as it's ready — usually within 2 business days."}
        </p>
        <p className="text-xs text-muted-foreground">From {existing.source_system} · {(existing.files || []).length} file(s) · sent {new Date(existing.created_at).toLocaleDateString()}</p>
        <Button asChild><Link to="/admin">Back to dashboard</Link></Button>
      </div>
    </div>
  );

  // Trial subscribers start on a "Subscribe to a plan" step; paid users skip it.
  const trial = !paid;
  const base = trial ? 1 : 0;
  const effStep = step - base; // 0 = subscribe (trial only), 1 = data, 2 = export, 3 = upload
  const dotStep = trial ? effStep : effStep - 1;
  const stepLabels = trial
    ? ["Subscribe", "Where's your data?", "Export it", "Upload"]
    : ["Where's your data?", "Export it", "Upload"];

  const StepDot = ({ n, label }: { n: number; label: string }) => (
    <div className="flex items-center gap-2">
      <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border",
        dotStep >= n ? "bg-primary text-primary-foreground border-primary" : "bg-muted text-muted-foreground")}>{n + 1}</div>
      <span className={cn("text-sm hidden sm:inline", dotStep === n ? "font-semibold" : "text-muted-foreground")}>{label}</span>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto p-4 md:p-8 space-y-6">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-accent/40 px-3 py-1 text-xs font-semibold"><Sparkles className="w-3.5 h-3.5" /> Free White Glove Onboarding</div>
        <h1 className="text-2xl md:text-3xl font-semibold">Let's move your data into EventQuo</h1>
        <p className="text-muted-foreground">{stepLabels.length} quick steps. Send us what you have — we'll do the rest.</p>
      </div>

      <div className="flex items-center gap-3 md:gap-6">
        {stepLabels.map((label, i) => (
          <div key={label} className="contents">
            {i > 0 && <div className="flex-1 h-px bg-border" />}
            <StepDot n={i} label={label} />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border bg-card p-5 md:p-7 space-y-5">
        {effStep === 0 && (
          <>
            <h2 className="font-semibold text-lg">Step 1 — Subscribe to a plan</h2>
            <p className="text-sm text-muted-foreground -mt-3">White Glove Onboarding is free once you're on a paid plan. Pick your package to end the trial and continue.</p>
            <WhiteGlovePlanPicker onPaid={() => setPaid(true)} preferred={(user?.user_metadata as any)?.selected_package} />
          </>
        )}

        {effStep === 1 && (
          <>
            <h2 className="font-semibold text-lg">Step {dotStep + 1} — Where is your data right now?</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {SOURCES.map((s) => (
                <button key={s.id} type="button" onClick={() => setSource(s.id)}
                  className={cn("rounded-xl border p-4 text-left text-sm font-medium transition-colors",
                    source === s.id ? "border-primary bg-primary/5 ring-2 ring-primary/30" : "hover:bg-muted")}>
                  {s.label}
                </button>
              ))}
            </div>
            <div>
              <p className="text-sm font-medium mb-2">What should we bring over?</p>
              <div className="flex flex-wrap gap-2">
                {DATA_TYPES.map((t) => {
                  const on = types.includes(t);
                  return (
                    <button key={t} type="button" onClick={() => setTypes(on ? types.filter((x) => x !== t) : [...types, t])}
                      className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", on ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")}>
                      {on ? "✓ " : ""}{t}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end"><Button disabled={!source} onClick={() => setStep(effStep + 1)}>Next <ArrowRight className="w-4 h-4 ml-1" /></Button></div>
          </>
        )}

        {effStep === 2 && src && (
          <>
            <h2 className="font-semibold text-lg">Step {dotStep + 1} — Export from {src.label}</h2>
            <ol className="space-y-3">
              {src.steps.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-muted text-xs font-semibold flex items-center justify-center">{i + 1}</span>
                  <span className="text-sm pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
            <div className="rounded-xl border bg-muted/40 p-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">Rather we do it for you?</p>
                <p className="text-xs text-muted-foreground">Add hello@eventquo.com as a team member in your old system (or leave login details in the notes), and we'll export it ourselves.</p>
              </div>
              <Switch checked={doItForMe} onCheckedChange={setDoItForMe} />
            </div>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(effStep - 1)}><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button>
              <Button onClick={() => setStep(effStep + 1)}>Next <ArrowRight className="w-4 h-4 ml-1" /></Button>
            </div>
          </>
        )}

        {effStep === 3 && (
          <>
            <h2 className="font-semibold text-lg">Step {dotStep + 1} — Upload your files</h2>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
              onClick={() => inputRef.current?.click()}
              className="rounded-xl border-2 border-dashed p-8 text-center cursor-pointer hover:bg-muted/50">
              <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm font-medium">Drag files here or tap to choose</p>
              <p className="text-xs text-muted-foreground">CSV, Excel, PDF, screenshots, ZIP — anything works (up to 50MB each)</p>
              <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </div>
            {files.length > 0 && (
              <ul className="space-y-2">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                    <FileText className="w-4 h-4 text-muted-foreground" />
                    <span className="flex-1 truncate">{f.name}</span>
                    <span className="text-xs text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</span>
                    <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove file"><X className="w-4 h-4" /></button>
                  </li>
                ))}
              </ul>
            )}
            <div>
              <p className="text-sm font-medium mb-1.5">Anything we should know? (optional)</p>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="text-base"
                placeholder="e.g. Only bring over 2026+ events, or login details if you want us to export for you" />
            </div>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(effStep - 1)}><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button>
              <Button onClick={submit} disabled={submitting}>
                {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}Send to EventQuo
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminWhiteGlove;
