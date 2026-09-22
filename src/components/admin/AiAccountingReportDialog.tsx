import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Sparkles, Zap, Loader2, FileText, FileSpreadsheet, AlertTriangle, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import { useQuos } from "@/hooks/useQuos";
import { useOrgId } from "@/hooks/useOrgId";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const QUO_COST = 5;

type TaxCountry = "US" | "CA" | "AU";

interface ReportData {
  title: string;
  date_range_label: string;
  summary: string;
  kpis: { label: string; value: string }[];
  columns: string[];
  rows: string[][];
  notes?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COUNTRY_META: Record<TaxCountry, { label: string; flag: string; authority: string }> = {
  US: { label: "United States", flag: "🇺🇸", authority: "IRS-aware" },
  CA: { label: "Canada", flag: "🇨🇦", authority: "CRA-aware" },
  AU: { label: "Australia", flag: "🇦🇺", authority: "ATO-aware" },
};

const SAMPLE_PROMPTS: Record<TaxCountry, string[]> = {
  US: [
    "Schedule C summary for 2024",
    "1099-NEC companies over $600 last year",
    "Sales tax collected by state — Q1 2025",
    "Quarterly estimated tax — Q1 2025",
    "Profit & Loss for last quarter",
  ],
  CA: [
    "T2125 summary for 2024",
    "GST/HST return for Q1 2025",
    "Contractor T4A summary for 2024",
    "ITCs claimable this quarter",
    "Profit & Loss for last quarter",
  ],
  AU: [
    "BAS for Q1 2025 (G1, 1A, 1B, W1)",
    "P&L aligned to ATO categories — FY24/25",
    "TPAR contractors for FY24/25",
    "PAYG instalment summary",
    "GST collected last quarter",
  ],
};

export default function AiAccountingReportDialog({ open, onOpenChange }: Props) {
  const { totalQuos, deductQuos, refreshBalance } = useQuos();
  const { orgId } = useOrgId();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);
  const [showTopUp, setShowTopUp] = useState(false);
  const [orgCountry, setOrgCountry] = useState<TaxCountry>("US");
  const [overrideCountry, setOverrideCountry] = useState<TaxCountry | null>(null);

  // Load org's tax country
  useEffect(() => {
    if (!orgId || !open) return;
    (async () => {
      const { data } = await (supabase.from("organizations") as any)
        .select("tax_country")
        .eq("id", orgId)
        .maybeSingle();
      const c = (data as any)?.tax_country;
      if (c === "US" || c === "CA" || c === "AU") setOrgCountry(c);
    })();
  }, [orgId, open]);

  const activeCountry = overrideCountry || orgCountry;
  const meta = COUNTRY_META[activeCountry];

  const reset = () => { setReport(null); setPrompt(""); setOverrideCountry(null); };

  const generate = async () => {
    if (!prompt.trim()) { toast.error("Describe the report you'd like"); return; }
    if (totalQuos < QUO_COST) { setShowTopUp(true); return; }

    setLoading(true);
    setReport(null);
    try {
      const ok = await deductQuos("ai_accounting_report", QUO_COST);
      if (!ok) { setShowTopUp(true); setLoading(false); return; }

      const { data, error } = await supabase.functions.invoke("ai-accounting-report", {
        body: { prompt, country_override: overrideCountry || undefined },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setReport(data.report);
    } catch (e: any) {
      console.error("AI report error:", e);
      toast.error(e.message || "Failed to generate report");
      refreshBalance();
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(report.title, 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(report.date_range_label, 14, 25);
    doc.setTextColor(40);
    doc.setFontSize(11);
    const summaryLines = doc.splitTextToSize(report.summary, 180);
    doc.text(summaryLines, 14, 33);

    let cursorY = 33 + summaryLines.length * 5 + 5;

    if (report.kpis?.length) {
      autoTable(doc, {
        startY: cursorY,
        head: [["Metric", "Value"]],
        body: report.kpis.map(k => [k.label, k.value]),
        theme: "grid",
        headStyles: { fillColor: [99, 102, 241] },
        styles: { fontSize: 10 },
      });
      cursorY = (doc as any).lastAutoTable.finalY + 8;
    }

    if (report.rows?.length) {
      autoTable(doc, {
        startY: cursorY,
        head: [report.columns],
        body: report.rows,
        theme: "striped",
        headStyles: { fillColor: [99, 102, 241] },
        styles: { fontSize: 9 },
      });
      cursorY = (doc as any).lastAutoTable.finalY + 8;
    }

    if (report.notes) {
      doc.setFontSize(9);
      doc.setTextColor(100);
      const noteLines = doc.splitTextToSize(`Notes: ${report.notes}`, 180);
      doc.text(noteLines, 14, cursorY);
    }

    doc.save(`${report.title.replace(/[^a-z0-9]+/gi, "_")}.pdf`);
  };

  const downloadCSV = () => {
    if (!report) return;
    const escape = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines: string[] = [];
    lines.push(escape(report.title));
    lines.push(escape(report.date_range_label));
    lines.push("");
    lines.push(escape(report.summary));
    lines.push("");
    if (report.kpis?.length) {
      lines.push("Metric,Value");
      report.kpis.forEach(k => lines.push([k.label, k.value].map(escape).join(",")));
      lines.push("");
    }
    if (report.rows?.length) {
      lines.push(report.columns.map(escape).join(","));
      report.rows.forEach(r => lines.push(r.map(escape).join(",")));
    }
    if (report.notes) {
      lines.push("");
      lines.push(escape(`Notes: ${report.notes}`));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.title.replace(/[^a-z0-9]+/gi, "_")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleClose = (val: boolean) => { if (!val) reset(); onOpenChange(val); };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-3xl flex flex-col h-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Sparkles className="w-5 h-5 text-purple-600" />
              Ask Quo AI for a Report
            </DialogTitle>
          </DialogHeader>

          {!report && (
            <div className="space-y-4 pt-2 flex-1 overflow-y-auto">
              <p className="text-sm text-foreground">
                Describe the accounting report you need in plain English. Quo AI will pull from your payments, invoices, expenses, write-offs and tax data — then generate a downloadable PDF or CSV.
              </p>

              {/* Country chip + override */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-50 border border-purple-200 text-purple-900 text-xs font-medium">
                  <Globe className="w-3.5 h-3.5" />
                  <span>{meta.flag} {meta.label} — {meta.authority}</span>
                </div>
                <div className="flex items-center gap-1">
                  {(["US", "CA", "AU"] as TaxCountry[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setOverrideCountry(c === orgCountry ? null : c)}
                      disabled={loading}
                      className={`text-[11px] px-2 py-1 rounded-md border transition-colors ${
                        activeCountry === c
                          ? "bg-foreground text-background border-foreground"
                          : "bg-card text-muted-foreground border-border hover:bg-muted"
                      }`}
                    >
                      {COUNTRY_META[c].flag} {c}
                    </button>
                  ))}
                </div>
                {overrideCountry && overrideCountry !== orgCountry && (
                  <span className="text-[10px] text-muted-foreground italic">
                    (one-time override — default is {COUNTRY_META[orgCountry].label})
                  </span>
                )}
              </div>

              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`e.g. ${SAMPLE_PROMPTS[activeCountry][0]}`}
                rows={4}
                disabled={loading}
                className="resize-none"
              />

              <div className="space-y-2">
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Try one of these — {meta.label}
                </p>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PROMPTS[activeCountry].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPrompt(s)}
                      disabled={loading}
                      className="text-xs px-3 py-1.5 rounded-full border border-border bg-card hover:bg-muted text-foreground transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs">
                  AI-generated reports are drafts based on your accounting data. Always review numbers with your accountant before submitting to {activeCountry === "US" ? "the IRS" : activeCountry === "CA" ? "the CRA" : "the ATO"} or sharing externally.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-2 text-sm text-foreground">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Cost: <strong>{QUO_COST} Quos</strong></span>
                  <span className="text-muted-foreground">• Balance: {totalQuos} Quos</span>
                </div>
                <Button
                  onClick={generate}
                  disabled={loading || !prompt.trim()}
                  className="bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700"
                >
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                  Generate Report
                </Button>
              </div>
            </div>
          )}

          {loading && !report && (
            <div className="flex flex-col items-center justify-center gap-3 py-8">
              <p className="text-sm text-muted-foreground">Crunching the numbers…</p>
            </div>
          )}

          {report && (
            <div className="flex-1 overflow-y-auto space-y-4 pt-2">
              <div>
                <h3 className="text-lg font-semibold text-foreground">{report.title}</h3>
                <p className="text-xs text-muted-foreground">{report.date_range_label}</p>
              </div>

              <p className="text-sm text-foreground">{report.summary}</p>

              {report.kpis?.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {report.kpis.map((k, i) => (
                    <div key={i} className="rounded-lg border border-border bg-card p-3">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">{k.label}</p>
                      <p className="text-lg font-semibold text-foreground mt-0.5">{k.value}</p>
                    </div>
                  ))}
                </div>
              )}

              {report.rows?.length > 0 && (
                <div className="border border-border rounded-lg overflow-hidden">
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-xs">
                      <thead className="bg-muted sticky top-0">
                        <tr>
                          {report.columns.map((c, i) => (
                            <th key={i} className="text-left px-3 py-2 font-medium text-foreground">{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {report.rows.map((row, ri) => (
                          <tr key={ri} className="border-t border-border">
                            {row.map((cell, ci) => (
                              <td key={ci} className="px-3 py-2 text-foreground">{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {report.notes && (
                <p className="text-xs text-muted-foreground italic">{report.notes}</p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-border">
                <Button variant="outline" onClick={reset}>New Report</Button>
                <Button variant="outline" onClick={downloadCSV}>
                  <FileSpreadsheet className="w-4 h-4 mr-2" /> Download CSV
                </Button>
                <Button onClick={downloadPDF} className="bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700">
                  <FileText className="w-4 h-4 mr-2" /> Download PDF
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <QuoTopUpModal open={showTopUp} onOpenChange={setShowTopUp} />
    </>
  );
}
