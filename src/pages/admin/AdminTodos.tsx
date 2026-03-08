import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Loader2, CalendarIcon, CheckCircle2, Circle, Clock, XCircle, AlertTriangle, Filter } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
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

interface ClientOption {
  id: string;
  first_name: string;
  last_name: string;
}

interface StaffOption {
  user_id: string;
  name: string;
}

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

const AdminTodos = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [todos, setTodos] = useState<Todo[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editTodo, setEditTodo] = useState<Todo | null>(null);
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("active");

  const [form, setForm] = useState({
    title: "", description: "", priority: "medium", status: "open",
    due_date: null as Date | null, assigned_to: "", client_id: "", completion_notes: "",
  });

  const fetchData = async () => {
    // Get org_id first
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    const [{ data: todoData }, { data: clientData }, { data: orgRoles }] = await Promise.all([
      supabase.from("todos" as any).select("*").order("created_at", { ascending: false }),
      supabase.from("clients").select("id, first_name, last_name").order("first_name"),
      orgId
        ? supabase.from("user_roles").select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"] as any[])
        : Promise.resolve({ data: [] }),
    ]);
    setTodos((todoData as any[]) || []);
    setClients((clientData as ClientOption[]) || []);
    const orgUserIds = [...new Set((orgRoles || []).map((r: any) => r.user_id))];
    if (orgUserIds.length > 0) {
      const { data: profileData } = await supabase.from("profiles").select("id, full_name, first_name, last_name").in("id", orgUserIds);
      const staff = (profileData || []).map((p: any) => ({
        user_id: p.id,
        name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown",
      }));
      setStaffMembers(staff);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const resetForm = () => setForm({
    title: "", description: "", priority: "medium", status: "open",
    due_date: null, assigned_to: "", client_id: "", completion_notes: "",
  });

  const openEdit = (todo: Todo) => {
    setEditTodo(todo);
    setForm({
      title: todo.title,
      description: todo.description || "",
      priority: todo.priority,
      status: todo.status,
      due_date: todo.due_date ? new Date(todo.due_date + "T00:00:00") : null,
      assigned_to: todo.assigned_to || "",
      client_id: todo.client_id || "",
      completion_notes: todo.completion_notes || "",
    });
    setShowAdd(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) { toast.error("Title is required"); return; }
    setSaving(true);

    const payload: any = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      status: form.status,
      due_date: form.due_date ? format(form.due_date, "yyyy-MM-dd") : null,
      assigned_to: form.assigned_to || null,
      client_id: form.client_id || null,
      completion_notes: form.completion_notes.trim() || null,
      completed_at: form.status === "done" ? new Date().toISOString() : null,
    };

    if (editTodo) {
      const { error } = await (supabase.from("todos" as any) as any).update(payload).eq("id", editTodo.id);
      if (error) { toast.error("Failed to update"); setSaving(false); return; }

      // If marked as done and has a linked contact, log a note
      if (form.status === "done" && editTodo.status !== "done" && form.client_id && user) {
        await supabase.from("client_comments").insert({
          client_id: form.client_id,
          user_id: user.id,
          comm_type: "other" as any,
          subject: `Task Completed: ${form.title}`,
          content: form.completion_notes.trim() || `Task "${form.title}" was completed.`,
        } as any);
      }
      toast.success("Task updated");
    } else {
      payload.created_by = user?.id;
      payload.org_id = null; // Will be set by trigger
      // Get org_id
      const { data: roleData } = await supabase.from("user_roles").select("org_id").eq("user_id", user!.id).eq("role", "admin" as any).limit(1);
      if (roleData && roleData.length > 0) payload.org_id = roleData[0].org_id;
      
      const { error } = await (supabase.from("todos" as any) as any).insert(payload);
      if (error) { toast.error("Failed to create task"); setSaving(false); return; }
      toast.success("Task created");
    }

    setSaving(false);
    setShowAdd(false);
    setEditTodo(null);
    resetForm();
    fetchData();
  };

  const getClientName = (id: string | null) => {
    if (!id) return null;
    const c = clients.find(c => c.id === id);
    return c ? `${c.first_name} ${c.last_name}` : null;
  };

  const getAssigneeName = (id: string | null) => {
    if (!id) return null;
    return staffMembers.find(s => s.user_id === id)?.name || null;
  };

  const filtered = todos.filter(t => {
    if (filterStatus === "active") return t.status === "open" || t.status === "in_progress";
    if (filterStatus === "all") return true;
    return t.status === filterStatus;
  });

  const priorityColor = (p: string) => PRIORITIES.find(pr => pr.value === p)?.color || "";
  const statusInfo = (s: string) => STATUSES.find(st => st.value === s) || STATUSES[0];

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Tasks</h1>
        <div className="flex items-center gap-2">
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-36 h-9 text-xs">
              <Filter className="w-3 h-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="done">Done</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={async () => {
            const { data: roleData } = await supabase.from("user_roles").select("org_id").eq("user_id", user!.id).eq("role", "admin" as any).limit(1);
            const orgId = roleData && roleData.length > 0 ? roleData[0].org_id : null;
            const { data, error } = await (supabase.from("todos" as any) as any).insert({
              title: "Untitled Task",
              priority: "medium",
              status: "open",
              created_by: user?.id,
              org_id: orgId,
            }).select("id").single();
            if (data?.id) navigate(`/admin/todos/${data.id}`);
            else toast.error("Failed to create task");
          }} className="gap-2">
            <Plus className="w-4 h-4" /> New Task
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No tasks found.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(todo => {
            const si = statusInfo(todo.status);
            const StatusIcon = si.icon;
            const isOverdue = todo.due_date && todo.status !== "done" && todo.status !== "cancelled" && new Date(todo.due_date + "T23:59:59") < new Date();
            return (
              <button
                key={todo.id}
                onClick={() => navigate(`/admin/todos/${todo.id}`)}
                className="w-full text-left bg-background border border-border rounded-sm p-4 hover:border-accent transition-colors group"
              >
                <div className="flex items-start gap-3">
                  <StatusIcon className={cn("w-5 h-5 mt-0.5 shrink-0", todo.status === "done" ? "text-green-500" : todo.status === "cancelled" ? "text-muted-foreground" : "text-accent")} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={cn("text-sm font-medium", todo.status === "done" || todo.status === "cancelled" ? "line-through text-muted-foreground" : "text-foreground")}>
                        {todo.title}
                      </span>
                      <span className={cn("text-[10px] font-semibold tracking-widest uppercase", priorityColor(todo.priority))}>
                        {todo.priority}
                      </span>
                      {isOverdue && (
                        <span className="text-[10px] font-semibold tracking-widest uppercase text-destructive flex items-center gap-0.5">
                          <AlertTriangle className="w-3 h-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                      {todo.due_date && (
                        <span className={isOverdue ? "text-destructive" : ""}>
                          Due {format(new Date(todo.due_date + "T00:00:00"), "MMM d, yyyy")}
                        </span>
                      )}
                      {getAssigneeName(todo.assigned_to) && (
                        <span>→ {getAssigneeName(todo.assigned_to)}</span>
                      )}
                      {getClientName(todo.client_id) && (
                        <Link
                          to={`/admin/clients/${todo.client_id}`}
                          onClick={e => e.stopPropagation()}
                          className="text-accent hover:underline"
                        >
                          {getClientName(todo.client_id)}
                        </Link>
                      )}
                    </div>
                    {todo.description && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{todo.description}</p>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                    {si.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={showAdd} onOpenChange={(open) => { if (!open) { setShowAdd(false); setEditTodo(null); resetForm(); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">{editTodo ? "Edit Task" : "New Task"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input placeholder="Task title *" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <Textarea placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} />
            
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Priority</label>
                <Select value={form.priority} onValueChange={v => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Status</label>
                <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Due Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !form.due_date && "text-muted-foreground")}>
                    <CalendarIcon className="w-4 h-4 mr-2" />
                    {form.due_date ? format(form.due_date, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={form.due_date || undefined} onSelect={(d) => setForm({ ...form, due_date: d || null })} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Assigned To</label>
              <Select value={form.assigned_to || "__none__"} onValueChange={v => setForm({ ...form, assigned_to: v === "__none__" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffMembers.map(s => <SelectItem key={s.user_id} value={s.user_id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Connected Contact</label>
              <Select value={form.client_id || "__none__"} onValueChange={v => setForm({ ...form, client_id: v === "__none__" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {(form.status === "done" || editTodo?.status === "done") && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">Completion Notes</label>
                <Textarea placeholder="Notes about completion…" value={form.completion_notes} onChange={e => setForm({ ...form, completion_notes: e.target.value })} rows={2} />
              </div>
            )}

            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              {editTodo ? "Save Changes" : "Create Task"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminTodos;
