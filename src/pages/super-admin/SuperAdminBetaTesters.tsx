import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Users,
  Bug,
  Settings,
  Trash2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Check,
  Mail,
  Download,
  ArrowLeft,
  Phone,
  MessageSquare,
  Plus,
  Send,
  Loader2,
  FileText,
  User,
  StickyNote,
  Pencil,
  Paperclip,
  X,
  Braces,
  Save,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";
import SATagPicker from "@/components/super-admin/SATagPicker";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";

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

interface ClientNote {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  comm_type: string;
  subject: string | null;
  file_name?: string | null;
  file_url?: string | null;
}

const COMM_TYPES = [
  { value: "call", label: "Phone Call", icon: Phone },
  { value: "email", label: "Email", icon: Mail },
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "other", label: "Other", icon: FileText },
] as const;

const SECTION_ICONS = {
  contact: { icon: User, color: "bg-blue-500" },
  notes: { icon: StickyNote, color: "bg-amber-500" },
  beta: { icon: Bug, color: "bg-purple-500" },
};

interface MsgTemplate {
  id: string;
  name: string;
  subject: string | null;
  body: string;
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
  const [searchQuery, setSearchQuery] = useState("");

  // Edit state
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ full_name: "", email: "", company_name: "", notes: "" });
  const [saving, setSaving] = useState(false);

  // Notes state
  const [clientNotes, setClientNotes] = useState<ClientNote[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");

  // Compose dialog state
  const [composeMode, setComposeMode] = useState<"email" | "sms" | null>(null);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeSending, setComposeSending] = useState(false);
  const [composeFile, setComposeFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Message templates
  const [msgTemplates, setMsgTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: settings }, { data: testerData }] = await Promise.all([
      supabase
        .from("beta_settings" as any)
        .select("*")
        .limit(1)
        .single(),
      supabase
        .from("beta_testers" as any)
        .select("*")
        .order("created_at", { ascending: false }),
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

  useEffect(() => {
    fetchAll();
  }, []);

  // When selectedTester changes, fetch notes (using beta_tester_id in client_comments is not available,
  // so we use a pseudo-notes approach with a separate lookup if needed. For now, we'll store notes
  // directly on the beta_testers record and add a client_comments-like experience.)
  // Since beta testers don't have client_comments, we'll use their notes field and the bug_reports for history.
  // For the compose & log workflow, we'll create client_comments linked via a mapping approach.
  // Actually, let's just use the beta_testers.notes field for simple notes display,
  // and for the compose/log workflow we'll create entries in client_comments if there's a matching client,
  // otherwise just open the email.

  useEffect(() => {
    setEditing(false);
    setShowAddNote(false);
    setNoteSearch("");
    setClientNotes([]);
  }, [selectedTester]);

  const activeCount = testers.filter((t) => t.status === "active").length;

  const saveSettings = async () => {
    if (!settingsId) return;
    const { error } = await supabase
      .from("beta_settings" as any)
      .update({ max_testers: parseInt(editMax), beta_duration_months: parseInt(editDuration) } as any)
      .eq("id", settingsId);
    if (error) {
      toast.error(error.message);
      return;
    }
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
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Status updated to ${status}`);
    const updated = testers.find((t) => t.id === id);
    if (updated && selectedTester?.id === id) {
      setSelectedTester({ ...updated, status });
    }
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
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Bug count updated to ${newCount}`);
    setAddBugsCount("1");
    if (selectedTester?.id === id) {
      setSelectedTester({ ...tester, bug_count: newCount, last_bug_at: new Date().toISOString() });
    }
    fetchAll();
  };

  const removeTester = async (id: string) => {
    if (!window.confirm("Permanently delete this beta tester?")) return;
    const { error } = await supabase
      .from("beta_testers" as any)
      .delete()
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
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
      <span
        className={`px-2 py-0.5 rounded-full text-xs font-sans font-semibold ${map[status] || "bg-gray-500/20 text-gray-300"}`}
      >
        {status}
      </span>
    );
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(testers.map((t) => t.id)));
  const clearSelection = () => setSelectedIds(new Set());

  const handleExportCsv = () => {
    const selected = testers.filter((t) => selectedIds.has(t.id));
    if (selected.length === 0) return;
    const headers = ["full_name", "email", "company_name", "status", "bug_count", "beta_starts_at", "beta_ends_at"];
    const csvContent = [
      headers.join(","),
      ...selected.map((t) =>
        headers
          .map((h) => {
            const val = String((t as any)[h] ?? "");
            return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
          })
          .join(","),
      ),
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
    const emails = testers.filter((t) => selectedIds.has(t.id) && t.email).map((t) => t.email);
    if (emails.length === 0) {
      toast.error("No emails in selection");
      return;
    }
    const mailto = `mailto:?bcc=${emails.join(",")}`;
    window.open(mailto, "_blank");
    toast.success(`Opened email for ${emails.length} testers`);
  };

  // ── Edit ──
  const startEdit = () => {
    if (!selectedTester) return;
    setEditForm({
      full_name: selectedTester.full_name,
      email: selectedTester.email,
      company_name: selectedTester.company_name || "",
      notes: selectedTester.notes || "",
    });
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!selectedTester) return;
    setSaving(true);
    const { error } = await supabase
      .from("beta_testers" as any)
      .update({
        full_name: editForm.full_name.trim(),
        email: editForm.email.trim(),
        company_name: editForm.company_name.trim() || null,
        notes: editForm.notes.trim() || null,
      } as any)
      .eq("id", selectedTester.id);
    if (error) {
      toast.error("Failed to update");
      setSaving(false);
      return;
    }
    toast.success("Tester updated");
    const updated = {
      ...selectedTester,
      full_name: editForm.full_name.trim(),
      email: editForm.email.trim(),
      company_name: editForm.company_name.trim() || null,
      notes: editForm.notes.trim() || null,
    };
    setSelectedTester(updated);
    setSaving(false);
    setEditing(false);
    fetchAll();
  };

  // ── Compose ──
  const openCompose = async (mode: "email" | "sms") => {
    setComposeMode(mode);
    setComposeSubject("");
    setComposeBody("");
    setComposeFile(null);
    setShowTemplates(false);
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase
      .from("message_templates" as any)
      .select("id, name, subject, body")
      .order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setComposeBody(tpl.body);
    if (tpl.subject) setComposeSubject(tpl.subject);
    setShowTemplates(false);
  };

  const insertToken = (token: string) => {
    setComposeBody((prev) => prev + token);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !composeBody.trim()) return;
    setSavingTemplate(true);
    await (supabase
      .from("message_templates" as any)
      .insert({
        name: saveTemplateName.trim(),
        subject: composeSubject.trim() || null,
        body: composeBody,
        channel: "email",
      } as any) as any);
    toast.success("Template saved");
    setSavingTemplate(false);
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase
      .from("message_templates" as any)
      .select("id, name, subject, body")
      .order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("File must be under 10MB");
        return;
      }
      setComposeFile(file);
    }
  };

  const handleComposeSend = async () => {
    if (!selectedTester || !user) return;
    setComposeSending(true);

    if (composeMode === "email" && selectedTester.email) {
      const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
      await copyAndOpenMailto({ to: selectedTester.email, subject: composeSubject, htmlBody: composeBody });
      toast.success("Formatted email copied — paste into your email body");
    }

    setComposeSending(false);
    setComposeMode(null);
  };

  // ── Filter ──
  const filteredTesters = testers.filter((t) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.full_name.toLowerCase().includes(q) ||
      t.email.toLowerCase().includes(q) ||
      (t.company_name || "").toLowerCase().includes(q)
    );
  });

  if (loading) {
    return <div className="text-[hsl(220,10%,60%)]">Loading beta testers…</div>;
  }

  // ───────── Detail View ─────────
  if (selectedTester) {
    return (
      <div>
        <button
          onClick={() => setSelectedTester(null)}
          className="flex items-center gap-1.5 text-sm text-[hsl(220,10%,50%)] hover:text-white transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Beta Testers
        </button>

        {/* Contact Info Card */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 mb-4">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div
                className={`w-10 h-10 rounded-full ${SECTION_ICONS.contact.color} flex items-center justify-center shrink-0`}
              >
                <User className="w-5 h-5 text-white" />
              </div>
              <div>
                {editing ? (
                  <div className="space-y-3">
                    <input
                      value={editForm.full_name}
                      onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                      placeholder="Full name"
                      className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-white text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                    />
                    <input
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      placeholder="Email"
                      className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                    />
                    <input
                      value={editForm.company_name}
                      onChange={(e) => setEditForm({ ...editForm, company_name: e.target.value })}
                      placeholder="Company"
                      className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]"
                    />
                    <textarea
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                      placeholder="Notes"
                      rows={3}
                      className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)] resize-none"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={saveEdit}
                        disabled={saving}
                        className="px-4 py-2 text-sm bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,50%)] text-white rounded-lg transition-colors flex items-center gap-2"
                      >
                        {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save
                      </button>
                      <button
                        onClick={() => setEditing(false)}
                        className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 mb-1">
                      <h1 className="text-xl font-semibold text-white">{selectedTester.full_name}</h1>
                      {statusBadge(selectedTester.status)}
                    </div>
                    <div className="space-y-1 text-sm">
                      <p className="text-[hsl(220,10%,60%)]">{selectedTester.email}</p>
                      {selectedTester.company_name && (
                        <p className="text-[hsl(220,10%,50%)]">{selectedTester.company_name}</p>
                      )}
                      {selectedTester.notes && (
                        <p className="text-[hsl(220,10%,50%)] italic mt-2">{selectedTester.notes}</p>
                      )}
                    </div>
                    <p className="text-xs text-[hsl(220,10%,40%)] mt-2 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      Joined {format(new Date(selectedTester.created_at), "MMM d, yyyy 'at' h:mm a")}
                    </p>
                    <div className="mt-3">
                      <SATagPicker entityType="client" entityId={selectedTester.id} />
                    </div>
                  </>
                )}
              </div>
            </div>
            {!editing && (
              <div className="flex items-center gap-2 flex-wrap justify-end ml-4">
                <button
                  onClick={() => openCompose("email")}
                  className="w-9 h-9 rounded-full bg-blue-500 text-white flex items-center justify-center hover:bg-blue-600 transition-colors"
                  title="Compose Email"
                >
                  <Mail className="w-4 h-4" />
                </button>
                <button
                  onClick={startEdit}
                  className="w-9 h-9 rounded-full bg-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] flex items-center justify-center hover:bg-[hsl(220,15%,30%)] hover:text-white transition-colors"
                  title="Edit"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => removeTester(selectedTester.id)}
                  className="w-9 h-9 rounded-full bg-[hsl(220,15%,25%)] text-red-400 flex items-center justify-center hover:bg-red-600 hover:text-white transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Beta Details Card */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 mb-4">
          <div className="flex items-center gap-3 mb-4">
            <div
              className={`w-8 h-8 rounded-full ${SECTION_ICONS.beta.color} flex items-center justify-center shrink-0`}
            >
              <Bug className="w-4 h-4 text-white" />
            </div>
            <h2 className="text-base font-semibold text-white">Beta Program Details</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Beta Starts</p>
              <p className="text-white">{format(new Date(selectedTester.beta_starts_at), "MMM d, yyyy")}</p>
            </div>
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Beta Ends</p>
              <p className="text-white">{format(new Date(selectedTester.beta_ends_at), "MMM d, yyyy")}</p>
            </div>
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Bugs Reported</p>
              <p className="text-white flex items-center gap-1">
                <Bug className="w-3 h-3 text-blue-400" /> {selectedTester.bug_count}
              </p>
            </div>
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Last Bug</p>
              <p className="text-white">
                {selectedTester.last_bug_at ? format(new Date(selectedTester.last_bug_at), "MMM d, yyyy") : "Never"}
              </p>
            </div>
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Account Linked</p>
              <p className="text-white">{selectedTester.user_id ? "✅ Yes" : "❌ No"}</p>
            </div>
            <div>
              <p className="text-[hsl(220,10%,50%)] text-xs mb-0.5">Post-Beta Plan</p>
              <p className="text-white">{selectedTester.chosen_post_beta_plan || "package_one"}</p>
            </div>
          </div>

          {/* Add bugs */}
          <div className="flex items-center gap-2 pt-4 mt-4 border-t border-[hsl(220,15%,22%)]">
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
          <div className="flex flex-wrap gap-2 pt-4 mt-4 border-t border-[hsl(220,15%,22%)]">
            {selectedTester.status !== "active" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => updateStatus(selectedTester.id, "active")}
                className="border-emerald-600 text-emerald-400 hover:bg-emerald-600/20"
              >
                <CheckCircle2 className="w-3 h-3 mr-1" /> Activate
              </Button>
            )}
            {selectedTester.status !== "expired" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => updateStatus(selectedTester.id, "expired")}
                className="border-amber-600 text-amber-400 hover:bg-amber-600/20"
              >
                <Clock className="w-3 h-3 mr-1" /> Expire
              </Button>
            )}
            {selectedTester.status !== "removed" && (
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (
                    !window.confirm(
                      `Remove ${selectedTester.full_name} from the beta program? This will set their status to "removed" and downgrade their organization to a trial plan.`,
                    )
                  )
                    return;
                  // Update beta tester status
                  await updateStatus(selectedTester.id, "removed");
                  // If they have a linked user, find and downgrade their org
                  if (selectedTester.user_id) {
                    const { data: orgData } = await supabase
                      .from("organizations")
                      .select("id, plan")
                      .eq("owner_id", selectedTester.user_id)
                      .eq("plan", "beta_tester")
                      .maybeSingle();
                    if (orgData) {
                      const trialEnd = new Date();
                      trialEnd.setDate(trialEnd.getDate() + 14);
                      await supabase
                        .from("organizations")
                        .update({ plan: "trial", trial_ends_at: trialEnd.toISOString() })
                        .eq("id", orgData.id);
                      toast.success("Organization downgraded to 14-day trial");
                    }
                  }
                }}
                className="border-red-600 text-red-400 hover:bg-red-600/20"
              >
                <XCircle className="w-3 h-3 mr-1" /> Remove from Beta
              </Button>
            )}
          </div>
        </div>

        {/* Compose Email Dialog */}
        {composeMode && (
          <Dialog open={!!composeMode} onOpenChange={(open) => !open && setComposeMode(null)}>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle className="text-lg font-semibold flex items-center gap-2">
                  <Mail className="w-5 h-5" />
                  Compose Email
                </DialogTitle>
              </DialogHeader>
              <div className="flex flex-col flex-1 min-h-0 py-4 gap-4">
                {/* Recipient */}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border shrink-0">
                  <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-sm text-muted-foreground">
                    To: <span className="font-medium text-foreground">{selectedTester.email}</span>
                  </span>
                </div>

                {/* Subject */}
                <div className="space-y-1.5 shrink-0">
                  <label className="text-xs font-medium text-muted-foreground">Subject</label>
                  <Input
                    placeholder="Email subject…"
                    value={composeSubject}
                    onChange={(e) => setComposeSubject(e.target.value)}
                  />
                </div>

                {/* Template & Token toolbar */}
                <div className="shrink-0 flex items-center gap-3 flex-wrap">
                  <Popover open={showTemplates} onOpenChange={setShowTemplates}>
                    <PopoverTrigger asChild>
                      <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                        <FileText className="w-3 h-3" />
                        {msgTemplates.length > 0 ? "Use template" : "No templates"}
                      </button>
                    </PopoverTrigger>
                    {msgTemplates.length > 0 && (
                       <PopoverContent className="w-56 p-0" align="start" side="bottom" avoidCollisions={false} onWheel={(e) => e.stopPropagation()}>
                        <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5 overscroll-contain">
                          {msgTemplates.map((tpl) => (
                            <button
                              key={tpl.id}
                              onClick={() => applyTemplate(tpl)}
                              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors truncate text-foreground"
                            >
                              {tpl.name}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    )}
                  </Popover>

                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                        <Braces className="w-3 h-3" />
                        Insert token
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-52 p-1.5" align="start" side="bottom">
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {EMAIL_TOKENS.map((t) => (
                          <button
                            key={t.token}
                            onClick={() => insertToken(t.token)}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors text-foreground flex items-center justify-between gap-2"
                          >
                            <span>{t.label}</span>
                            <span className="text-muted-foreground font-mono text-[10px]">{t.token}</span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>

                  <span className="text-border">|</span>

                  <button
                    onClick={() => setShowSaveTemplate(!showSaveTemplate)}
                    disabled={!composeBody.trim()}
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Save className="w-3 h-3" />
                    Save as template
                  </button>
                </div>

                {/* Save template inline form */}
                {showSaveTemplate && (
                  <div className="shrink-0 flex items-center gap-2">
                    <Input
                      placeholder="Template name…"
                      value={saveTemplateName}
                      onChange={(e) => setSaveTemplateName(e.target.value)}
                      className="h-8 text-xs flex-1"
                      autoFocus
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1"
                      disabled={!saveTemplateName.trim() || savingTemplate}
                      onClick={handleSaveAsTemplate}
                    >
                      {savingTemplate ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                      Save
                    </Button>
                  </div>
                )}

                {/* Body — rich text editor */}
                <div className="flex flex-col flex-1 min-h-0 space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground shrink-0">Message</label>
                  <div className="flex-1 min-h-0 [&_.border]:h-full [&_.border]:flex [&_.border]:flex-col [&_.ProseMirror]:flex-1">
                    <RichTextEditor
                      content={composeBody}
                      onChange={setComposeBody}
                      placeholder="Compose your email…"
                      compact
                    />
                  </div>
                </div>

                {/* File attachment */}
                <div className="shrink-0">
                  {composeFile ? (
                    <div className="flex items-center gap-2 bg-muted/50 border border-border rounded-md px-3 py-2">
                      <Paperclip className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm text-foreground truncate flex-1">{composeFile.name}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {(composeFile.size / 1024).toFixed(0)} KB
                      </span>
                      <button
                        onClick={() => setComposeFile(null)}
                        className="text-muted-foreground hover:text-destructive shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer transition-colors">
                      <Paperclip className="w-3 h-3" /> Attach a file
                      <input type="file" className="hidden" onChange={handleFileSelect} />
                    </label>
                  )}
                </div>

                {/* Footer */}
                <div className="shrink-0 space-y-3 pt-2 border-t border-border">
                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
                    <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      <span className="font-medium text-foreground">Heads up:</span> This will open your default email
                      client with the message pre-filled.
                      {composeFile && " You'll need to manually attach the file in your email client."}
                    </div>
                  </div>
                  <div className="flex gap-3 justify-end">
                    <Button variant="outline" size="sm" onClick={() => setComposeMode(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleComposeSend}
                      disabled={composeSending || !composeBody.trim()}
                      className="gap-1.5"
                    >
                      {composeSending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Open in Email
                    </Button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    );
  }

  // ───────── List View ─────────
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
          <span>
            {activeCount} / {maxTesters}
          </span>
        </div>
        <div className="w-full h-3 bg-[hsl(220,15%,20%)] rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all"
            style={{ width: `${Math.min((activeCount / maxTesters) * 100, 100)}%` }}
          />
        </div>
      </div>

      {/* Search & Select All */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
          <input
            type="text"
            placeholder="Search beta testers…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
          />
        </div>
        {testers.length > 0 && (
          <button
            onClick={selectedIds.size === testers.length ? clearSelection : selectAll}
            className="text-xs text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,65%)] transition-colors font-medium whitespace-nowrap"
          >
            {selectedIds.size === testers.length ? "Deselect All" : "Select All"}
          </button>
        )}
      </div>

      {/* Testers list */}
      <div className="space-y-2">
        {filteredTesters.map((t) => {
          const isSelected = selectedIds.has(t.id);
          return (
            <div
              key={t.id}
              onClick={() => setSelectedTester(t)}
              className={`bg-[hsl(220,15%,15%)] border rounded p-4 cursor-pointer hover:border-[hsl(210,100%,55%,0.3)] transition-colors ${isSelected ? "border-[hsl(210,100%,55%,0.5)]" : "border-[hsl(220,15%,22%)]"}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(t.id);
                    }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm transition-colors shrink-0 ${
                      isSelected
                        ? "bg-[hsl(210,100%,55%)] text-white"
                        : "bg-[hsl(210,100%,55%,0.15)] text-[hsl(210,100%,65%)]"
                    }`}
                  >
                    {isSelected ? <Check className="w-4 h-4" /> : t.full_name.charAt(0)}
                  </button>
                  <div>
                    <p className="text-sm font-medium text-white">{t.full_name}</p>
                    <p className="text-xs text-[hsl(220,10%,50%)]">{t.email}</p>
                    {t.company_name && <p className="text-[10px] text-[hsl(220,10%,40%)]">{t.company_name}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-3">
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

        {filteredTesters.length === 0 && (
          <div className="text-center py-12 text-[hsl(220,10%,50%)]">
            <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="font-sans">{searchQuery ? "No matching testers" : "No beta testers yet"}</p>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-2xl rounded-xl border bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)] shadow-lg px-4 py-3 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 mr-auto">
            <CheckCircle2 className="w-4 h-4 text-[hsl(210,100%,55%)]" />
            <span className="text-sm font-medium text-white">{selectedIds.size} selected</span>
            {selectedIds.size < testers.length && (
              <button
                onClick={selectAll}
                className="text-xs underline text-[hsl(220,10%,55%)] hover:text-white transition-colors"
              >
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
            <button
              onClick={clearSelection}
              className="p-1.5 rounded-md text-[hsl(220,10%,55%)] hover:text-white transition-colors"
            >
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
    </div>
  );
};

export default SuperAdminBetaTesters;
