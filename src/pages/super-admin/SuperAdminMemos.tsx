import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Power, PowerOff, Megaphone } from "lucide-react";
import { format } from "date-fns";

interface Memo {
  id: string;
  title: string;
  body: string | null;
  priority: string;
  is_active: boolean;
  created_at: string;
  expires_at: string | null;
}

const PRIORITY_OPTIONS = [
  { value: "info", label: "Info", color: "bg-blue-500/20 text-blue-400" },
  { value: "warning", label: "Warning", color: "bg-yellow-500/20 text-yellow-400" },
  { value: "critical", label: "Critical", color: "bg-red-500/20 text-red-400" },
];

const SuperAdminMemos = () => {
  const { user } = useAuth();
  const [memos, setMemos] = useState<Memo[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState("info");
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchMemos = async () => {
    const { data } = await supabase
      .from("system_memos")
      .select("*")
      .order("created_at", { ascending: false });
    setMemos((data as Memo[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchMemos();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !user) return;
    setSaving(true);
    const { error } = await supabase.from("system_memos").insert({
      title: title.trim(),
      body: body.trim() || null,
      priority,
      created_by: user.id,
      expires_at: expiresAt ? new Date(expiresAt + "T23:59:59Z").toISOString() : null,
    } as any);
    if (error) {
      toast.error("Failed to create memo");
    } else {
      toast.success("Memo published");
      setTitle("");
      setBody("");
      setPriority("info");
      setExpiresAt("");
      setCreating(false);
      fetchMemos();
    }
    setSaving(false);
  };

  const toggleActive = async (memo: Memo) => {
    await supabase
      .from("system_memos")
      .update({ is_active: !memo.is_active } as any)
      .eq("id", memo.id);
    toast.success(memo.is_active ? "Memo deactivated" : "Memo activated");
    fetchMemos();
  };

  const deleteMemo = async (id: string) => {
    await supabase.from("system_memos").delete().eq("id", id);
    toast.success("Memo deleted");
    fetchMemos();
  };

  const getPriorityStyle = (p: string) =>
    PRIORITY_OPTIONS.find((o) => o.value === p)?.color || "bg-blue-500/20 text-blue-400";

  if (loading) return <p className="text-[hsl(220,10%,50%)]">Loading…</p>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white">System Memos</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">
            Broadcast announcements to all planner dashboards
          </p>
        </div>
        <button
          onClick={() => setCreating(!creating)}
          className="flex items-center gap-2 px-4 py-2.5 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white text-sm font-medium rounded-lg transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> New Memo
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-5 mb-6 space-y-4"
        >
          <div>
            <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Scheduled Maintenance — March 10"
              required
              className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
            />
          </div>
          <div>
            <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">
              Body <span className="text-[hsl(220,10%,40%)]">(optional)</span>
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              placeholder="Additional details…"
              className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)] resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
              >
                {PRIORITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[hsl(220,10%,55%)] text-xs font-medium mb-1.5 block">
                Expires <span className="text-[hsl(220,10%,40%)]">(optional)</span>
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[hsl(210,100%,55%)]"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,45%)] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
              Publish
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {memos.length === 0 ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg p-8 text-center">
          <Megaphone className="w-8 h-8 text-[hsl(220,10%,30%)] mx-auto mb-3" />
          <p className="text-[hsl(220,10%,50%)]">No memos yet. Create one to broadcast to all planners.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {memos.map((memo) => (
            <div
              key={memo.id}
              className={`bg-[hsl(220,15%,15%)] border rounded-lg p-4 flex items-start justify-between gap-4 ${
                memo.is_active ? "border-[hsl(220,15%,20%)]" : "border-[hsl(220,15%,18%)] opacity-50"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded ${getPriorityStyle(memo.priority)}`}>
                    {memo.priority}
                  </span>
                  {!memo.is_active && (
                    <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-[hsl(220,15%,25%)] text-[hsl(220,10%,50%)]">
                      Inactive
                    </span>
                  )}
                </div>
                <p className="text-white font-medium text-sm">{memo.title}</p>
                {memo.body && <p className="text-[hsl(220,10%,55%)] text-sm mt-1">{memo.body}</p>}
                <p className="text-[hsl(220,10%,40%)] text-xs mt-2">
                  {format(new Date(memo.created_at), "MMM d, yyyy 'at' h:mm a")}
                  {memo.expires_at && ` · Expires ${format(new Date(memo.expires_at), "MMM d, yyyy")}`}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => toggleActive(memo)}
                  className="p-2 text-[hsl(220,10%,45%)] hover:text-[hsl(210,100%,55%)] transition-colors"
                  title={memo.is_active ? "Deactivate" : "Activate"}
                >
                  {memo.is_active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => deleteMemo(memo.id)}
                  className="p-2 text-[hsl(220,10%,45%)] hover:text-red-400 transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SuperAdminMemos;
