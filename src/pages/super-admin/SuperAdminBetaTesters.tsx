import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Users, Bug, Settings, Trash2, RefreshCw, CheckCircle2, XCircle, Clock, Check, Mail, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";

interface BetaTester {
  id: string;
  email: string;
  full_name: string;
  company_name: string | null;
  status: string;
  beta_starts_at: string;
  beta_ends_at: string;
  chosen_post_beta_plan: string;
  bug_count: number;
  last_bug_at: string | null;
  notes: string | null;
  user_id: string | null;
  created_at: string;
}

const SuperAdminBetaTesters = () => {
  const { user } = useAuth();
  const [testers, setTesters] = useState<BetaTester[]>([]);
  const [maxTesters, setMaxTesters] = useState(25);
  const [betaDuration, setBetaDuration] = useState(6);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editMax, setEditMax] = useState("25");
  const [editDuration, setEditDuration] = useState("6");
  const [selectedTester, setSelectedTester] = useState<BetaTester | null>(null);
  const [addBugsCount, setAddBugsCount] = useState("1");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: settings }, { data: testerData }] = await Promise.all([
      supabase.from("beta_settings" as any).select("*").limit(1).single(),
      supabase.from("beta_testers" as any).select("*").order("created_at", { ascending: false }),
    ]);
    if (settings) {
      const s = settings as any;
      setMaxTesters(s.max_testers);
      setBetaDuration(s.beta_duration_months);
      setSettingsId(s.id);
      setEditMax(String(s.max_testers));
      setEditDuration(String(s.beta_duration_months));
    }
    setTesters((testerData as any as BetaTester[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, []);

  const activeCount = testers.filter((t) => t.status === "active").length;

  const saveSettings = async () => {
    if (!settingsId) return;
    const { error } = await supabase
      .from("beta_settings" as any)
      .update({ max_testers: parseInt(editMax), beta_duration_months: parseInt(editDuration) } as any)
      .eq("id", settingsId);
    if (error) { toast.error(error.message); return; }
    setMaxTesters(parseInt(editMax));
    setBetaDuration(parseInt(editDuration));
    setSettingsOpen(false);
    toast.success("Beta settings updated");
  };

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from("beta_testers" as any)
      .update({ status } as any)
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Status updated to ${status}`);
    fetchAll();
  };

  const addBugs = async (id: string) => {
    const tester = testers.find((t) => t.id === id);
    if (!tester) return;
    const newCount = tester.bug_count + parseInt(addBugsCount || "1");
    const { error } = await supabase
      .from("beta_testers" as any)
      .update({ bug_count: newCount, last_bug_at: new Date().toISOString() } as any)
      .eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Bug count updated to ${newCount}`);
    setAddBugsCount("1");
    fetchAll();
  };

  const removeTester = async (id: string) => {
    const { error } = await supabase.from("beta_testers" as any).delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Beta tester removed");
    setSelectedTester(null);
    fetchAll();
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      active: "bg-emerald-500/20 text-emerald-300",
      expired: "bg-amber-500/20 text-amber-300",
      removed: "bg-red-500/20 text-red-300",
    };
    return (
      <span className={`px-2 py-0.5 rounded-full text-xs font-sans font-semibold ${map[status] || "bg-gray-500/20 text-gray-300"}`}>
        {status}
      </span>
    );
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(testers.map(t => t.id)));
  const clearSelection = () => setSelectedIds(new Set());

  const selectedEmails = testers.filter(t => selectedIds.has(t.id) && t.email).map(t => t.email);

  const handleExportCsv = () => {
    const selected = testers.filter(t => selectedIds.has(t.id));
    if (selected.length === 0) return;
    const headers = ["full_name", "email", "company_name", "status", "bug_count", "beta_starts_at", "beta_ends_at"];
    const csvContent = [
      headers.join(","),
      ...selected.map(t => headers.map(h => {
        const val = String((t as any)[h] ?? "");
        return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
      }).join(","))
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "beta-testers-export.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selected.length} testers`);
  };

  const handleBulkEmail = () => {
    if (selectedEmails.length === 0) { toast.error("No emails in selection"); return; }
    const mailto = `mailto:?bcc=${selectedEmails.join(",")}`;
    window.open(mailto, "_blank");
    toast.success(`Opened email for ${selectedEmails.length} testers`);
  };

  if (loading) {
    return <div className="text-[hsl(220,10%,60%)]">Loading beta testers…</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Beta Testers</h1>
          <p className="text-sm text-[hsl(220,10%,60%)]">
            {activeCount} / {maxTesters} spots filled
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchAll}
            className="border-[hsl(220,15%,25%)] text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,18%)]"
          >
            <RefreshCw className="w-4 h-4 mr-1" /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => setSettingsOpen(true)}
            className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white"
          >
            <Settings className="w-4 h-4 mr-1" /> Settings
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Active", value: activeCount, color: "text-emerald-400" },
          { label: "Expired", value: testers.filter((t) => t.status === "expired").length, color: "text-amber-400" },
          { label: "Removed", value: testers.filter((t) => t.status === "removed").length, color: "text-red-400" },
          { label: "Total Bugs", value: testers.reduce((s, t) => s + t.bug_count, 0), color: "text-blue-400" },
        ].map((s) => (
          <div key={s.label} className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4">
            <p className="text-xs text-[hsl(220,10%,50%)] font-sans uppercase tracking-wider">{s.label}</p>
            <p className={`text-2xl font-semibold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Progress bar */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded p-4">
        <div className="flex justify-between text-xs text-[hsl(220,10%,50%)] mb-2 font-sans">
          <span>Beta Capacity</span>
          <span>{activeCount} / {maxTesters}</span>
        </div>
        <div className="w-full h-3 bg-[hsl(220,15%,20%)] rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all"
            style={{ width: `${Math.min((activeCount / maxTesters) * 100, 100)}%` }}
          />
        </div>
      </div>

      {/* Testers list header */}
      {testers.length > 0 && (
        <div className="flex items-center justify-between">
          <button
            onClick={selectedIds.size === testers.length ? clearSelection : selectAll}
            className="text-xs text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,65%)] transition-colors font-medium"
          >
            {selectedIds.size === testers.length ? "Deselect All" : "Select All"}
          </button>
        </div>
      )}

      {/* Testers list */}
      <div className="space-y-2">
        {testers.map((t) => {
          const isSelected = selectedIds.has(t.id);
          return (
            <div
              key={t.id}
              className={`bg-[hsl(220,15%,15%)] border rounded p-4 cursor-pointer hover:border-[hsl(210,100%,55%,0.3)] transition-colors ${isSelected ? "border-[hsl(210,100%,55%,0.5)]" : "border-[hsl(220,15%,22%)]"}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleSelect(t.id); }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm transition-colors shrink-0 ${
                      isSelected
                        ? "bg-[hsl(210,100%,55%)] text-white"
                        : "bg-[hsl(210,100%,55%,0.15)] text-[hsl(210,100%,65%)]"
                    }`}
                  >
                    {isSelected ? <Check className="w-4 h-4" /> : t.full_name.charAt(0)}
                  </button>
                  <div onClick={() => setSelectedTester(t)}>
                    <p className="text-sm font-medium text-white">{t.full_name}</p>
                    <p className="text-xs text-[hsl(220,10%,50%)]">{t.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3" onClick={() => setSelectedTester(t)}>
                  <div className="text-right hidden sm:block">
                    <div className="flex items-center gap-1 text-xs text-[hsl(220,10%,50%)]">
                      <Bug className="w-3 h-3" /> {t.bug_count} bugs
                    </div>
                    <p className="text-[10px] text-[hsl(220,10%,40%)]">
                      Ends {new Date(t.beta_ends_at).toLocaleDateString()}
                    </p>
                  </div>
                  {statusBadge(t.status)}
                </div>
              </div>
            </div>
          );
        })}

        {testers.length === 0 && (
          <div className="text-center py-12 text-[hsl(220,10%,50%)]">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="font-sans">No beta testers yet</p>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-2xl rounded-xl border bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)] shadow-lg px-4 py-3 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 mr-auto">
            <CheckCircle2 className="w-4 h-4 text-[hsl(210,100%,55%)]" />
            <span className="text-sm font-medium text-white">
              {selectedIds.size} selected
            </span>
            {selectedIds.size < testers.length && (
              <button onClick={selectAll} className="text-xs underline text-[hsl(220,10%,55%)] hover:text-white transition-colors">
                Select all {testers.length}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={handleBulkEmail}>
              <Mail className="w-3.5 h-3.5" /> Email All
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <button onClick={clearSelection} className="p-1.5 rounded-md text-[hsl(220,10%,55%)] hover:text-white transition-colors">
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Settings dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white">
          <DialogHeader>
            <DialogTitle>Beta Program Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm text-[hsl(220,10%,60%)] mb-1 block">Max Beta Testers</label>
              <Input
                type="number"
                value={editMax}
                onChange={(e) => setEditMax(e.target.value)}
                className="bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
              />
            </div>
            <div>
              <label className="text-sm text-[hsl(220,10%,60%)] mb-1 block">Beta Duration (months)</label>
              <Input
                type="number"
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
                className="bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveSettings} className="bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white">
              Save Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tester detail dialog */}
      <Dialog open={!!selectedTester} onOpenChange={(o) => !o && setSelectedTester(null)}>
        <DialogContent className="bg-[hsl(220,15%,15%)] border-[hsl(220,15%,25%)] text-white max-w-md">
          {selectedTester && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selectedTester.full_name} {statusBadge(selectedTester.status)}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-3 py-2 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Email</p>
                    <p>{selectedTester.email}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Company</p>
                    <p>{selectedTester.company_name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Beta Starts</p>
                    <p>{new Date(selectedTester.beta_starts_at).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Beta Ends</p>
                    <p>{new Date(selectedTester.beta_ends_at).toLocaleDateString()}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Bugs Reported</p>
                    <p className="flex items-center gap-1"><Bug className="w-3 h-3 text-blue-400" /> {selectedTester.bug_count}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Last Bug</p>
                    <p>{selectedTester.last_bug_at ? new Date(selectedTester.last_bug_at).toLocaleDateString() : "Never"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Account Linked</p>
                    <p>{selectedTester.user_id ? "✅ Yes" : "❌ No"}</p>
                  </div>
                  <div>
                    <p className="text-[hsl(220,10%,50%)] text-xs">Post-Beta Plan</p>
                    <p>{selectedTester.chosen_post_beta_plan || "package_one"}</p>
                  </div>
                </div>

                {/* Add bugs */}
                <div className="flex items-center gap-2 pt-2 border-t border-[hsl(220,15%,22%)]">
                  <Input
                    type="number"
                    min="1"
                    value={addBugsCount}
                    onChange={(e) => setAddBugsCount(e.target.value)}
                    className="w-20 bg-[hsl(220,15%,18%)] border-[hsl(220,15%,25%)] text-white"
                  />
                  <Button
                    size="sm"
                    onClick={() => addBugs(selectedTester.id)}
                    className="bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    <Bug className="w-3 h-3 mr-1" /> Add Bugs
                  </Button>
                </div>

                {/* Status actions */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[hsl(220,15%,22%)]">
                  {selectedTester.status !== "active" && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(selectedTester.id, "active")}
                      className="border-emerald-600 text-emerald-400 hover:bg-emerald-600/20">
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Activate
                    </Button>
                  )}
                  {selectedTester.status !== "expired" && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(selectedTester.id, "expired")}
                      className="border-amber-600 text-amber-400 hover:bg-amber-600/20">
                      <Clock className="w-3 h-3 mr-1" /> Expire
                    </Button>
                  )}
                  {selectedTester.status !== "removed" && (
                    <Button size="sm" variant="outline" onClick={() => updateStatus(selectedTester.id, "removed")}
                      className="border-red-600 text-red-400 hover:bg-red-600/20">
                      <XCircle className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                  <Button size="sm" variant="destructive" onClick={() => removeTester(selectedTester.id)}>
                    <Trash2 className="w-3 h-3 mr-1" /> Delete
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

export default SuperAdminBetaTesters;
