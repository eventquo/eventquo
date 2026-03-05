import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Bug, Lightbulb, RefreshCw, Eye, X, ExternalLink, Filter, ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

interface BugReport {
  id: string;
  type: string;
  subject: string;
  description: string;
  screenshot_url: string | null;
  user_email: string | null;
  user_name: string | null;
  org_name: string | null;
  current_page: string | null;
  user_agent: string | null;
  screen_size: string | null;
  submitted_by: string | null;
  beta_tester_id: string | null;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

const STATUS_OPTIONS = ["new", "reviewing", "planned", "resolved", "dismissed"];
const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500/20 text-blue-300",
  reviewing: "bg-amber-500/20 text-amber-300",
  planned: "bg-purple-500/20 text-purple-300",
  resolved: "bg-emerald-500/20 text-emerald-300",
  dismissed: "bg-gray-500/20 text-gray-400",
};

const SuperAdminBugReports = () => {
  const [reports, setReports] = useState<BugReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BugReport | null>(null);
  const [filterType, setFilterType] = useState<"all" | "bug" | "feature">("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState("");

  const fetchReports = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("bug_reports" as any)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setReports((data as any as BugReport[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchReports(); }, []);

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (filterType !== "all" && r.type !== filterType) return false;
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          r.subject.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          (r.user_name || "").toLowerCase().includes(q) ||
          (r.user_email || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, filterType, filterStatus, search]);

  // Top submitters
  const topSubmitters = useMemo(() => {
    const counts: Record<string, { name: string; email: string; bugs: number; features: number }> = {};
    reports.forEach((r) => {
      const key = r.user_email || "unknown";
      if (!counts[key]) counts[key] = { name: r.user_name || "Unknown", email: key, bugs: 0, features: 0 };
      if (r.type === "bug") counts[key].bugs++;
      else counts[key].features++;
    });
    return Object.values(counts).sort((a, b) => (b.bugs + b.features) - (a.bugs + a.features)).slice(0, 5);
  }, [reports]);

  const openDetail = (r: BugReport) => {
    setSelected(r);
    setEditNotes(r.admin_notes || "");
    setEditStatus(r.status);
  };

  const saveReport = async () => {
    if (!selected) return;
    const { error } = await supabase
      .from("bug_reports" as any)
      .update({ status: editStatus, admin_notes: editNotes } as any)
      .eq("id", selected.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Report updated");
    setSelected(null);
    fetchReports();
  };

  const bugCount = reports.filter((r) => r.type === "bug").length;
  const featureCount = reports.filter((r) => r.type === "feature").length;
  const newCount = reports.filter((r) => r.status === "new").length;

  if (loading) {
    return <div className="text-[hsl(220,10%,60%)]">Loading reports…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Bugs & Suggestions</h1>
          <p className="text-sm text-[hsl(220,10%,60%)]">
            {reports.length} total · {newCount} new
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchReports}
          className="border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,18%)]"
        >
          <RefreshCw className="w-4 h-4 mr-1" /> Refresh
        </Button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Bug Reports", value: bugCount, color: "text-red-400", icon: Bug },
          { label: "Feature Requests", value: featureCount, color: "text-blue-400", icon: Lightbulb },
          { label: "New / Unread", value: newCount, color: "text-amber-400", icon: Eye },
          { label: "Resolved", value: reports.filter((r) => r.status === "resolved").length, color: "text-emerald-400", icon: Eye },
        ].map((s) => (
          <div key={s.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4">
            <p className="text-xs text-[hsl(220,10%,50%)] font-sans uppercase tracking-wider">{s.label}</p>
            <p className={`text-2xl font-semibold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Top submitters */}
      {topSubmitters.length > 0 && (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4">
          <h3 className="text-xs text-[hsl(220,10%,50%)] font-sans uppercase tracking-wider mb-3">Top Submitters</h3>
          <div className="space-y-2">
            {topSubmitters.map((s, i) => (
              <div key={s.email} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[hsl(210,100%,55%,0.15)] flex items-center justify-center text-[hsl(210,100%,65%)] text-xs font-semibold">
                    {i + 1}
                  </span>
                  <span className="text-white">{s.name}</span>
                  <span className="text-[hsl(220,10%,40%)] text-xs">{s.email}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-red-400">{s.bugs} bugs</span>
                  <span className="text-blue-400">{s.features} features</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search reports…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-64 bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white placeholder:text-[hsl(220,10%,40%)]"
        />
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as any)}
          className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)]"
        >
          <option value="all">All Types</option>
          <option value="bug">🐛 Bugs Only</option>
          <option value="feature">💡 Features Only</option>
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)]"
        >
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>

      {/* Reports list */}
      <div className="space-y-2">
        {filtered.map((r) => (
          <div
            key={r.id}
            onClick={() => openDetail(r)}
            className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4 cursor-pointer hover:border-[hsl(210,100%,55%,0.3)] transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  r.type === "bug" ? "bg-red-500/15 text-red-400" : "bg-blue-500/15 text-blue-400"
                }`}>
                  {r.type === "bug" ? <Bug className="w-4 h-4" /> : <Lightbulb className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{r.subject}</p>
                  <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5 line-clamp-1">{r.description}</p>
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-[hsl(220,10%,40%)]">
                    <span>{r.user_name || r.user_email || "Unknown"}</span>
                    <span>·</span>
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    {r.beta_tester_id && (
                      <>
                        <span>·</span>
                        <span className="text-cyan-400">Beta Tester</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {r.screenshot_url && <Eye className="w-3.5 h-3.5 text-[hsl(220,10%,40%)]" />}
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${STATUS_COLORS[r.status] || STATUS_COLORS.new}`}>
                  {r.status}
                </span>
              </div>
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-12 text-[hsl(220,10%,50%)]">
            <Bug className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="font-sans">No reports found</p>
          </div>
        )}
      </div>

      {/* Detail dialog */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg">
                  {selected.type === "bug" ? <Bug className="w-5 h-5 text-red-400" /> : <Lightbulb className="w-5 h-5 text-blue-400" />}
                  {selected.subject}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {/* Meta */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Submitted By</p>
                    <p>{selected.user_name || "Unknown"}</p>
                    <p className="text-xs text-[hsl(220,10%,40%)]">{selected.user_email}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Organization</p>
                    <p>{selected.org_name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Page</p>
                    <p className="text-xs">{selected.current_page || "—"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Date</p>
                    <p>{new Date(selected.created_at).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Screen</p>
                    <p>{selected.screen_size || "—"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Beta Tester</p>
                    <p>{selected.beta_tester_id ? "✅ Yes" : "No"}</p>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Description</p>
                  <div className="bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] rounded p-3 text-sm whitespace-pre-wrap">
                    {selected.description}
                  </div>
                </div>

                {/* Screenshot */}
                {selected.screenshot_url && (
                  <div>
                    <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Screenshot</p>
                    <a href={selected.screenshot_url} target="_blank" rel="noopener noreferrer">
                      <img
                        src={selected.screenshot_url}
                        alt="Screenshot"
                        className="w-full rounded border border-[hsl(220,15%,25%)] max-h-64 object-cover object-top"
                      />
                    </a>
                  </div>
                )}

                {/* Status & Notes */}
                <div className="border-t border-[hsl(220,15%,22%)] pt-4 space-y-3">
                  <div>
                    <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Status</p>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] text-white w-full"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Admin Notes</p>
                    <Textarea
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Add internal notes…"
                      rows={3}
                      className="bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white resize-none"
                    />
                  </div>
                  <Button
                    onClick={saveReport}
                    className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white w-full"
                  >
                    Save Changes
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminBugReports;
