import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Loader2, CalendarIcon, CheckCircle2, Circle, Clock, XCircle,
  AlertTriangle, Send, Trash2, User, MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

interface Todo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  assigned_to: string | null;
  client_id: string | null;
  completion_notes: string | null;
  created_by: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface TodoNote {
  id: string;
  todo_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface ClientOption { id: string; first_name: string; last_name: string; }
interface StaffOption { user_id: string; name: string; }

const PRIORITIES = [
  { value: "low", label: "Low", color: "text-muted-foreground" },
  { value: "medium", label: "Medium", color: "text-accent" },
  { value: "high", label: "High", color: "text-orange-500" },
  { value: "urgent", label: "Urgent", color: "text-destructive" },
];

const STATUSES = [
  { value: "open", label: "Open", icon: Circle },
  { value: "in_progress", label: "In Progress", icon: Clock },
  { value: "done", label: "Done", icon: CheckCircle2 },
  { value: "cancelled", label: "Cancelled", icon: XCircle },
];

const AdminTodoDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [todo, setTodo] = useState<Todo | null>(null);
  const [notes, setNotes] = useState<TodoNote[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffOption[]>([]);
  const [profileMap, setProfileMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  // Editable fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("open");
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [assignedTo, setAssignedTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [completionNotes, setCompletionNotes] = useState("");

  const fetchTodo = useCallback(async () => {
    if (!id) return;
    const { data } = await (supabase.from("todos" as any).select("*").eq("id", id).limit(1) as any);
    if (!data || data.length === 0) { navigate("/admin/todos"); return; }
    const t = data[0] as Todo;
    setTodo(t);
    setTitle(t.title);
    setDescription(t.description || "");
    setPriority(t.priority);
    setStatus(t.status);
    setDueDate(t.due_date ? new Date(t.due_date + "T00:00:00") : null);
    setAssignedTo(t.assigned_to || "");
    setClientId(t.client_id || "");
    setCompletionNotes(t.completion_notes || "");
  }, [id, navigate]);

  const fetchNotes = useCallback(async () => {
    if (!id) return;
    const { data } = await (supabase.from("todo_notes" as any).select("*").eq("todo_id", id).order("created_at", { ascending: true }) as any);
    setNotes((data as TodoNote[]) || []);
  }, [id]);

  const fetchSupport = useCallback(async () => {
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    const [{ data: clientData }, { data: orgRoles }] = await Promise.all([
      supabase.from("clients").select("id, first_name, last_name").order("first_name"),
      orgId
        ? supabase.from("user_roles").select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"] as any[])
        : Promise.resolve({ data: [] }),
    ]);
    setClients((clientData as ClientOption[]) || []);
    const orgUserIds = [...new Set((orgRoles || []).map((r: any) => r.user_id))];
    if (orgUserIds.length > 0) {
      const { data: profileData } = await supabase.from("profiles").select("id, full_name, first_name, last_name").in("id", orgUserIds);
      const staff: StaffOption[] = [];
      const pMap: Record<string, string> = {};
      (profileData || []).forEach((p: any) => {
        const name = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown";
        staff.push({ user_id: p.id, name });
        pMap[p.id] = name;
      });
      setStaffMembers(staff);
      setProfileMap(pMap);
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchTodo(), fetchNotes(), fetchSupport()]).then(() => setLoading(false));
  }, [fetchTodo, fetchNotes, fetchSupport]);

  const handleSave = async () => {
    if (!title.trim() || !todo) return;
    setSaving(true);
    const payload: any = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      status,
      due_date: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
      assigned_to: assignedTo || null,
      client_id: clientId || null,
      completion_notes: completionNotes.trim() || null,
      completed_at: status === "done" && todo.status !== "done" ? new Date().toISOString() : (status === "done" ? todo.completed_at : null),
    };

    const { error } = await (supabase.from("todos" as any) as any).update(payload).eq("id", todo.id);
    if (error) { toast.error("Failed to save"); setSaving(false); return; }

    // If just marked done and has a linked contact, log a note
    if (status === "done" && todo.status !== "done" && clientId && user) {
      await supabase.from("client_comments").insert({
        client_id: clientId,
        user_id: user.id,
        comm_type: "other" as any,
        subject: `Task Completed: ${title}`,
        content: completionNotes.trim() || `Task "${title}" was completed.`,
      } as any);
    }

    toast.success("Task saved");
    setSaving(false);
    fetchTodo();
  };

  const handleDelete = async () => {
    if (!todo) return;
    if (!confirm("Delete this task permanently?")) return;
    setDeleting(true);
    await (supabase.from("todos" as any) as any).delete().eq("id", todo.id);
    toast.success("Task deleted");
    navigate("/admin/todos");
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !id || !user) return;
    setAddingNote(true);
    const { error } = await (supabase.from("todo_notes" as any) as any).insert({
      todo_id: id,
      user_id: user.id,
      content: newNote.trim(),
    });
    if (error) { toast.error("Failed to add note"); setAddingNote(false); return; }
    setNewNote("");
    setAddingNote(false);
    fetchNotes();
  };

  const handleQuickStatus = async (newStatus: string) => {
    if (!todo) return;
    setStatus(newStatus);
    const payload: any = {
      status: newStatus,
      completed_at: newStatus === "done" ? new Date().toISOString() : null,
    };
    await (supabase.from("todos" as any) as any).update(payload).eq("id", todo.id);
    toast.success(`Marked as ${STATUSES.find(s => s.value === newStatus)?.label}`);
    fetchTodo();
  };

  const getClientName = (cid: string | null) => {
    if (!cid) return null;
    const c = clients.find(c => c.id === cid);
    return c ? `${c.first_name} ${c.last_name}` : null;
  };

  if (loading) return <p className="text-muted-foreground text-sm p-8">Loading…</p>;
  if (!todo) return null;

  const isOverdue = todo.due_date && todo.status !== "done" && todo.status !== "cancelled" && new Date(todo.due_date + "T23:59:59") < new Date();
  const statusInfo = STATUSES.find(s => s.value === todo.status) || STATUSES[0];
  const StatusIcon = statusInfo.icon;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/todos")} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <div className="flex-1" />
        {todo.status !== "done" && (
          <Button
            size="sm"
            onClick={() => handleQuickStatus("done")}
            className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
          >
            <CheckCircle2 className="w-4 h-4" /> Mark Complete
          </Button>
        )}
        {todo.status === "done" && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleQuickStatus("open")}
            className="gap-1.5"
          >
            <Circle className="w-4 h-4" /> Reopen
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status banner */}
          <div className={cn(
            "flex items-center gap-2 px-4 py-3 rounded-sm border",
            todo.status === "done" ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900" :
            isOverdue ? "bg-destructive/5 border-destructive/20" :
            "bg-muted border-border"
          )}>
            <StatusIcon className={cn("w-5 h-5", todo.status === "done" ? "text-green-600" : isOverdue ? "text-destructive" : "text-accent")} />
            <span className="text-sm font-medium text-foreground">{statusInfo.label}</span>
            {isOverdue && (
              <span className="text-xs text-destructive flex items-center gap-1 ml-2">
                <AlertTriangle className="w-3 h-3" /> Overdue
              </span>
            )}
            {todo.completed_at && (
              <span className="text-xs text-muted-foreground ml-auto">
                Completed {format(new Date(todo.completed_at), "MMM d, yyyy 'at' h:mm a")}
              </span>
            )}
          </div>

          {/* Title & Description */}
          <div className="bg-background border border-border rounded-sm p-5 space-y-4">
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="text-lg font-serif font-medium border-0 px-0 h-auto focus-visible:ring-0 bg-transparent"
              placeholder="Task title"
            />
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Add a description…"
              rows={4}
              className="resize-none"
            />
            {(status === "done" || todo.status === "done") && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Completion Notes</label>
                <Textarea
                  value={completionNotes}
                  onChange={e => setCompletionNotes(e.target.value)}
                  placeholder="Notes about how this was completed…"
                  rows={2}
                  className="resize-none"
                />
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={handleSave} disabled={saving} size="sm">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />} Save Changes
              </Button>
            </div>
          </div>

          {/* Notes / Activity */}
          <div className="bg-background border border-border rounded-sm">
            <div className="px-5 py-3 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MessageSquare className="w-4 h-4" /> Notes & Activity
              </h2>
            </div>
            <div className="p-5 space-y-4">
              {notes.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No notes yet. Add one below.</p>
              )}
              {notes.map(note => (
                <div key={note.id} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {profileMap[note.user_id] || "Team Member"}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(note.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{note.content}</p>
                  </div>
                </div>
              ))}

              <Separator />

              {/* Add note form */}
              <div className="flex gap-2">
                <Textarea
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Write a note…"
                  rows={2}
                  className="resize-none flex-1"
                  onKeyDown={e => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleAddNote();
                  }}
                />
                <Button
                  size="sm"
                  onClick={handleAddNote}
                  disabled={addingNote || !newNote.trim()}
                  className="self-end"
                >
                  {addingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="bg-background border border-border rounded-sm p-4 space-y-4">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Details</h3>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Status</label>
              <Select value={status} onValueChange={v => setStatus(v)}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Priority</label>
              <Select value={priority} onValueChange={v => setPriority(v)}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Due Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("w-full justify-start text-left font-normal text-xs", !dueDate && "text-muted-foreground")}>
                    <CalendarIcon className="w-3.5 h-3.5 mr-1.5" />
                    {dueDate ? format(dueDate, "MMM d, yyyy") : "No date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={dueDate || undefined} onSelect={(d) => setDueDate(d || null)} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
              {dueDate && (
                <button onClick={() => setDueDate(null)} className="text-[10px] text-muted-foreground hover:text-destructive mt-1">
                  Clear date
                </button>
              )}
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Assigned To</label>
              <Select value={assignedTo || "__none__"} onValueChange={v => setAssignedTo(v === "__none__" ? "" : v)}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffMembers.map(s => <SelectItem key={s.user_id} value={s.user_id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Linked Contact</label>
              <Select value={clientId || "__none__"} onValueChange={v => setClientId(v === "__none__" ? "" : v)}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
              {clientId && (
                <Link to={`/admin/clients/${clientId}`} className="text-[10px] text-accent hover:underline mt-1 inline-block">
                  View contact →
                </Link>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button onClick={handleSave} disabled={saving} size="sm" className="w-full">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />} Save Changes
              </Button>
            </div>
          </div>

          {/* Meta info */}
          <div className="bg-background border border-border rounded-sm p-4 space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Info</h3>
            <p className="text-xs text-muted-foreground">
              Created {format(new Date(todo.created_at), "MMM d, yyyy")}
            </p>
            {todo.created_by && profileMap[todo.created_by] && (
              <p className="text-xs text-muted-foreground">
                By {profileMap[todo.created_by]}
              </p>
            )}
          </div>

          {/* Danger zone */}
          <div className="bg-background border border-destructive/20 rounded-sm p-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="text-destructive hover:text-destructive hover:bg-destructive/10 w-full gap-1.5 text-xs"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete Task
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminTodoDetail;
