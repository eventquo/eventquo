import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Bug, Lightbulb, RefreshCw, Eye, Merge, ExternalLink, Plus, Trash2, SmilePlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";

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
  is_known_issue: boolean;
  admin_title: string | null;
  admin_description: string | null;
  estimated_fix_date: string | null;
  report_count: number;
  parent_bug_id: string | null;
  priority: string;
}

const STATUS_OPTIONS = ["new", "reviewing", "planned", "Working On", "Pending", "Resolved", "dismissed"];
const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-500/20 text-blue-300",
  reviewing: "bg-amber-500/20 text-amber-300",
  planned: "bg-purple-500/20 text-purple-300",
  "Working On": "bg-orange-500/20 text-orange-300",
  "Pending": "bg-yellow-500/20 text-yellow-300",
  "Resolved": "bg-emerald-500/20 text-emerald-300",
  resolved: "bg-emerald-500/20 text-emerald-300",
  dismissed: "bg-gray-500/20 text-gray-400",
};

const PRIORITY_OPTIONS = ["critical", "high", "medium", "low"];
const PRIORITY_COLORS: Record<string, string> = {
  critical: "bg-red-600/20 text-red-300 border border-red-500/30",
  high: "bg-orange-500/20 text-orange-300",
  medium: "bg-yellow-500/20 text-yellow-300",
  low: "bg-gray-500/20 text-gray-400",
};
const PRIORITY_LABELS: Record<string, string> = {
  critical: "🔴 Critical",
  high: "🟠 High",
  medium: "🟡 Medium",
  low: "⚪ Low",
};
const HIDDEN_STATUSES = new Set(["Resolved", "resolved", "dismissed"]);

const SuperAdminBugReports = () => {
  const [reports, setReports] = useState<BugReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BugReport | null>(null);
  const [filterType, setFilterType] = useState<"all" | "bug" | "feature">("all");
  const [filterStatus, setFilterStatus] = useState<string>("active");
  const [filterPriority, setFilterPriority] = useState<string>("all");
  const [search, setSearch] = useState("");

  // Edit state
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [editIsKnownIssue, setEditIsKnownIssue] = useState(false);
  const [editAdminTitle, setEditAdminTitle] = useState("");
  const [editAdminDescription, setEditAdminDescription] = useState("");
  const [editEstimatedFix, setEditEstimatedFix] = useState("");
  const [editPriority, setEditPriority] = useState("medium");

  // Merge state
  const [showMergeDialog, setShowMergeDialog] = useState(false);
  const [mergeSearch, setMergeSearch] = useState("");
  const [mergeTarget, setMergeTarget] = useState<BugReport | null>(null);

  // Create state
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createType, setCreateType] = useState<"bug" | "feature">("bug");
  const [createSubject, setCreateSubject] = useState("");
  const [createDescription, setCreateDescription] = useState("");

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
      if (filterStatus === "active" && HIDDEN_STATUSES.has(r.status)) return false;
      else if (filterStatus !== "all" && filterStatus !== "active" && r.status !== filterStatus) return false;
      if (filterPriority !== "all" && r.priority !== filterPriority) return false;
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
  }, [reports, filterType, filterStatus, filterPriority, search]);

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

  const knownIssues = useMemo(() => reports.filter(r => r.is_known_issue && !r.parent_bug_id), [reports]);

  const openDetail = (r: BugReport) => {
    setSelected(r);
    setEditNotes(r.admin_notes || "");
    setEditStatus(r.status);
    setEditPriority(r.priority || "medium");
    setEditIsKnownIssue(r.is_known_issue);
    setEditAdminTitle(r.admin_title || "");
    setEditAdminDescription(r.admin_description || "");
    setEditEstimatedFix(r.estimated_fix_date || "");
  };

  const saveReport = async () => {
    if (!selected) return;
    const { error } = await supabase
      .from("bug_reports" as any)
      .update({
        status: editStatus,
        priority: editPriority,
        admin_notes: editNotes,
        is_known_issue: editIsKnownIssue,
        admin_title: editAdminTitle || null,
        admin_description: editAdminDescription || null,
        estimated_fix_date: editEstimatedFix || null,
      } as any)
      .eq("id", selected.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Report updated");
    setSelected(null);
    fetchReports();
  };

  const handleCreate = async () => {
    if (!createSubject.trim()) { toast.error("Subject is required"); return; }
    const { error } = await supabase
      .from("bug_reports" as any)
      .insert({
        type: createType,
        subject: createSubject.trim(),
        description: createDescription.trim() || createSubject.trim(),
        status: "new",
        user_name: "Super Admin",
        user_email: "system",
      } as any);
    if (error) { toast.error(error.message); return; }
    toast.success("Report created");
    setShowCreateDialog(false);
    setCreateSubject("");
    setCreateDescription("");
    setCreateType("bug");
    fetchReports();
  };

  const handleMerge = async () => {
    if (!selected || !mergeTarget) return;
    // Link duplicate to master
    const { error: linkErr } = await supabase
      .from("bug_reports" as any)
      .update({ parent_bug_id: mergeTarget.id, status: "dismissed" } as any)
      .eq("id", selected.id);
    if (linkErr) { toast.error(linkErr.message); return; }
    // Increment master report_count
    const { error: incErr } = await supabase.rpc("increment_known_issue_count" as any, { issue_id: mergeTarget.id });
    if (incErr) { toast.error(incErr.message); return; }
    toast.success(`Merged into "${mergeTarget.admin_title || mergeTarget.subject}"`);
    setShowMergeDialog(false);
    setSelected(null);
    setMergeTarget(null);
    setMergeSearch("");
    fetchReports();
  };

  const mergeResults = useMemo(() => {
    if (!mergeSearch || !selected) return [];
    const q = mergeSearch.toLowerCase();
    return knownIssues.filter(r => r.id !== selected.id && (
      (r.admin_title || r.subject).toLowerCase().includes(q)
    )).slice(0, 8);
  }, [mergeSearch, knownIssues, selected]);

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
            {reports.length} total · {newCount} new · {knownIssues.length} known issues
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => setShowCreateDialog(true)}
            className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
          >
            <Plus className="w-4 h-4 mr-1" /> Create Bug
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReports}
            className="border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,18%)]"
          >
            <RefreshCw className="w-4 h-4 mr-1" /> Refresh
          </Button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Bug Reports", value: bugCount, color: "text-red-400", icon: Bug },
          { label: "Feature Requests", value: featureCount, color: "text-blue-400", icon: Lightbulb },
          { label: "New / Unread", value: newCount, color: "text-amber-400", icon: Eye },
          { label: "Known Issues", value: knownIssues.length, color: "text-emerald-400", icon: ExternalLink },
        ].map((s) => (
          <div key={s.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4">
            <p className="text-xs text-[hsl(220,10%,50%)] font-sans uppercase tracking-wider">{s.label}</p>
            <p className={`text-2xl font-semibold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Top submitters */}
      {topSubmitters.length > 0 && (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4 overflow-hidden">
          <h3 className="text-xs text-[hsl(220,10%,50%)] font-sans uppercase tracking-wider mb-3">Top Submitters</h3>
          <div className="space-y-2">
            {topSubmitters.map((s, i) => (
              <div key={s.email} className="flex items-center justify-between gap-2 text-sm min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-full bg-[hsl(210,100%,55%,0.15)] flex items-center justify-center text-[hsl(210,100%,65%)] text-xs font-semibold shrink-0">
                    {i + 1}
                  </span>
                  <span className="text-white truncate">{s.name}</span>
                  <span className="text-[hsl(220,10%,40%)] text-xs truncate hidden sm:inline">{s.email}</span>
                </div>
                <div className="flex items-center gap-2 text-xs shrink-0">
                  <span className="text-red-400">{s.bugs} bugs</span>
                  <span className="text-blue-400">{s.features} feat</span>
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
          className="w-full sm:w-64 bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white placeholder:text-[hsl(220,10%,40%)]"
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
          <option value="active">Active (not resolved/dismissed)</option>
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)]"
        >
          <option value="all">All Priorities</option>
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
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
                  r.status === "Resolved" || r.status === "resolved"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : r.type === "bug" ? "bg-red-500/15 text-red-400" : "bg-blue-500/15 text-blue-400"
                }`}>
                  {r.status === "Resolved" || r.status === "resolved"
                    ? <SmilePlus className="w-4 h-4" />
                    : r.type === "bug" ? <Bug className="w-4 h-4" /> : <Lightbulb className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{r.subject}</p>
                  <p className="text-xs text-[hsl(220,10%,50%)] mt-0.5 line-clamp-1">{r.description}</p>
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-[hsl(220,10%,40%)]">
                    <span>{r.user_name || r.user_email || "Unknown"}</span>
                    <span>·</span>
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    {r.is_known_issue && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-400">Known Issue</span>
                      </>
                    )}
                    {r.parent_bug_id && (
                      <>
                        <span>·</span>
                        <span className="text-orange-400">Merged</span>
                      </>
                    )}
                    {r.report_count > 1 && (
                      <>
                        <span>·</span>
                        <span className="text-amber-400">{r.report_count}× reported</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {r.priority && r.priority !== "medium" && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${PRIORITY_COLORS[r.priority] || ""}`}>
                    {r.priority}
                  </span>
                )}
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
                  {(selected.status === "Resolved" || selected.status === "resolved")
                    ? <SmilePlus className="w-5 h-5 text-emerald-400" />
                    : selected.type === "bug" ? <Bug className="w-5 h-5 text-red-400" /> : <Lightbulb className="w-5 h-5 text-blue-400" />}
                  {selected.subject}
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
                    <p className="text-[hsl(220,10%,50%)] text-xs">Reports</p>
                    <p>{selected.report_count}</p>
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

                {/* Known Issue Toggle */}
                <div className="border-t border-[hsl(220,15%,22%)] pt-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm text-white">Publish to Known Issues</Label>
                    <Switch
                      checked={editIsKnownIssue}
                      onCheckedChange={setEditIsKnownIssue}
                    />
                  </div>

                  {editIsKnownIssue && (
                    <div className="mt-4 space-y-3 bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] rounded p-4">
                      <div>
                        <Label className="text-xs text-[hsl(220,10%,50%)]">Admin Title (public)</Label>
                        <Input
                          value={editAdminTitle}
                          onChange={(e) => setEditAdminTitle(e.target.value)}
                          placeholder="Clear, user-friendly title…"
                          className="mt-1 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-[hsl(220,10%,50%)]">Admin Description (public)</Label>
                        <Textarea
                          value={editAdminDescription}
                          onChange={(e) => setEditAdminDescription(e.target.value)}
                          placeholder="Explain the issue and any workarounds…"
                          rows={3}
                          className="mt-1 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white resize-none"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-[hsl(220,10%,50%)]">Estimated Fix Date</Label>
                        <Input
                          type="date"
                          value={editEstimatedFix}
                          onChange={(e) => setEditEstimatedFix(e.target.value)}
                          className="mt-1 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Merge action */}
                {!selected.parent_bug_id && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowMergeDialog(true)}
                    className="border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,18%)]"
                  >
                    <Merge className="w-4 h-4 mr-1" /> Merge into Existing Bug
                  </Button>
                )}

                {selected.parent_bug_id && (
                  <div className="bg-orange-500/10 border border-orange-500/20 rounded p-3 text-sm text-orange-300">
                    This report has been merged into another known issue.
                  </div>
                )}

                {/* Status, Priority & Notes */}
                <div className="border-t border-[hsl(220,15%,22%)] pt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Status</p>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                        className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] text-white w-full"
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-1">Priority</p>
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value)}
                        className="px-3 py-2 rounded text-sm bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] text-white w-full"
                      >
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
                        ))}
                      </select>
                    </div>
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
                  <div className="flex gap-2">
                    <Button
                      onClick={saveReport}
                      className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white flex-1"
                    >
                      Save Changes
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!window.confirm("Permanently delete this report?")) return;
                        const { error } = await supabase
                          .from("bug_reports" as any)
                          .delete()
                          .eq("id", selected!.id);
                        if (error) { toast.error(error.message); return; }
                        toast.success("Report deleted");
                        setSelected(null);
                        fetchReports();
                      }}
                      className="border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Merge dialog */}
      <Dialog open={showMergeDialog} onOpenChange={setShowMergeDialog}>
        <DialogContent className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Merge className="w-5 h-5" /> Merge into Known Issue
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Input
              placeholder="Search known issues…"
              value={mergeSearch}
              onChange={(e) => setMergeSearch(e.target.value)}
              className="bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
            />
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {mergeResults.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setMergeTarget(r)}
                  className={`p-3 rounded border cursor-pointer transition-colors ${
                    mergeTarget?.id === r.id
                      ? "border-[hsl(210,100%,55%)] bg-[hsl(210,100%,55%,0.1)]"
                      : "border-[hsl(220,15%,25%)] hover:border-[hsl(220,15%,35%)]"
                  }`}
                >
                  <p className="text-sm font-medium">{r.admin_title || r.subject}</p>
                  <p className="text-xs text-[hsl(220,10%,50%)]">{r.report_count}× reported · {r.status}</p>
                </div>
              ))}
              {mergeSearch && mergeResults.length === 0 && (
                <p className="text-sm text-[hsl(220,10%,50%)] text-center py-4">No matching known issues</p>
              )}
            </div>
            <Button
              onClick={handleMerge}
              disabled={!mergeTarget}
              className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white w-full"
            >
              Merge & Close Duplicate
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* Create dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5" /> Create Bug / Suggestion
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-[hsl(220,10%,50%)]">Type</Label>
              <select
                value={createType}
                onChange={(e) => setCreateType(e.target.value as "bug" | "feature")}
                className="mt-1 w-full px-3 py-2 rounded text-sm bg-[hsl(220,15%,18%)] border border-[hsl(220,15%,25%)] text-white"
              >
                <option value="bug">🐛 Bug Report</option>
                <option value="feature">💡 Feature Request</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-[hsl(220,10%,50%)]">Subject</Label>
              <Input
                value={createSubject}
                onChange={(e) => setCreateSubject(e.target.value)}
                placeholder="Brief summary…"
                className="mt-1 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
              />
            </div>
            <div>
              <Label className="text-xs text-[hsl(220,10%,50%)]">Description</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Details…"
                rows={4}
                className="mt-1 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white resize-none"
              />
            </div>
            <Button
              onClick={handleCreate}
              disabled={!createSubject.trim()}
              className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white w-full"
            >
              Create
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminBugReports;
