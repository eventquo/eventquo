import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckCircle2, Circle, Clock, Plus, AlertTriangle,
  Loader2, Trash2, ChevronDown, ChevronUp, User, ListChecks, ArrowRight,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";

interface EventTodo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
  assigned_client_id: string | null;
  created_at: string;
}

interface ContactOption {
  id: string;
  first_name: string;
  last_name: string | null;
}

interface EventTodosSectionProps {
  tripId: string;
  clientId: string;
  associatedContacts: ContactOption[];
}

const PRIORITIES = [
  { value: "low", label: "Low", color: "text-muted-foreground" },
  { value: "medium", label: "Medium", color: "text-accent" },
  { value: "high", label: "High", color: "text-orange-500" },
  { value: "urgent", label: "Urgent", color: "text-destructive" },
];

const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const EventTodosSection = ({ tripId, clientId, associatedContacts }: EventTodosSectionProps) => {
  const { user } = useAuth();
  const [todos, setTodos] = useState<EventTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDescription, setNewDescription] = useState("");

  const allContacts: ContactOption[] = [
    ...(clientId ? [{ id: clientId, first_name: "Primary", last_name: "Contact" } as ContactOption] : []),
    ...associatedContacts.filter((c) => c.id !== clientId),
  ];

  const fetchTodos = async () => {
    const { data } = await (supabase.from("event_todos" as any) as any)
      .select("*")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false });
    setTodos(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchTodos(); }, [tripId]);

  const handleAdd = async () => {
    if (!newTitle.trim() || !user) return;
    setSaving(true);
    const { error } = await (supabase.from("event_todos" as any) as any).insert({
      trip_id: tripId,
      title: newTitle.trim(),
      description: newDescription.trim() || null,
      priority: newPriority,
      due_date: newDueDate || null,
      assigned_client_id: newAssignee || null,
      created_by: user.id,
    });
    setSaving(false);
    if (error) { toast.error("Failed to add task"); return; }
    toast.success("Task added");
    setNewTitle(""); setNewDescription(""); setNewPriority("medium"); setNewDueDate(""); setNewAssignee("");
    setShowAddForm(false);
    fetchTodos();
  };

  const toggleComplete = async (todo: EventTodo) => {
    const newStatus = todo.status === "done" ? "open" : "done";
    const { error } = await (supabase.from("event_todos" as any) as any)
      .update({ status: newStatus, completed_at: newStatus === "done" ? new Date().toISOString() : null })
      .eq("id", todo.id);
    if (error) { toast.error("Failed to update"); return; }
    fetchTodos();
  };

  const deleteTodo = async (id: string) => {
    const { error } = await (supabase.from("event_todos" as any) as any).delete().eq("id", id);
    if (error) { toast.error("Failed to delete"); return; }
    fetchTodos();
  };

  const getContactName = (cid: string | null) => {
    if (!cid) return null;
    const contact = allContacts.find((c) => c.id === cid);
    return contact ? `${contact.first_name} ${contact.last_name || ""}`.trim() : null;
  };

  const priorityColor = (p: string) => PRIORITIES.find((pr) => pr.value === p)?.color || "text-muted-foreground";

  const active = todos.filter((t) => t.status === "open" || t.status === "in_progress");
  const completed = todos.filter((t) => t.status === "done" || t.status === "cancelled");

  // Top tasks for the summary card: overdue first, then by priority
  const importantTasks = [...active].sort((a, b) => {
    const aOverdue = a.due_date && new Date(a.due_date + "T23:59:59") < new Date() ? 0 : 1;
    const bOverdue = b.due_date && new Date(b.due_date + "T23:59:59") < new Date() ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    return (PRIORITY_ORDER[a.priority] ?? 3) - (PRIORITY_ORDER[b.priority] ?? 3);
  });

  const overdueCount = active.filter((t) => t.due_date && new Date(t.due_date + "T23:59:59") < new Date()).length;
  const previewTasks = importantTasks.slice(0, 3);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-4">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks…
      </div>
    );
  }

  const renderTodoRow = (todo: EventTodo, isDone = false) => {
    const isOverdue = !isDone && todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
    const assigneeName = getContactName(todo.assigned_client_id);

    return (
      <div
        key={todo.id}
        className={cn(
          "flex items-start gap-3 rounded-lg px-3 py-2.5 group transition-colors",
          isDone ? "bg-muted/50 opacity-60" : isOverdue ? "bg-destructive/5 border border-destructive/20" : "bg-muted"
        )}
      >
        <button onClick={() => toggleComplete(todo)} className="mt-0.5 shrink-0" title={isDone ? "Reopen" : "Mark complete"}>
          {isDone
            ? <CheckCircle2 className="w-4 h-4 text-green-500" />
            : <Circle className="w-4 h-4 text-muted-foreground hover:text-green-500 transition-colors" />
          }
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("text-sm font-medium", isDone ? "text-muted-foreground line-through" : "text-foreground")}>{todo.title}</span>
            {!isDone && (
              <span className={cn("text-[10px] font-semibold tracking-widest uppercase", priorityColor(todo.priority))}>
                {todo.priority}
              </span>
            )}
            {isOverdue && (
              <span className="text-[10px] font-semibold tracking-widest uppercase text-destructive flex items-center gap-0.5">
                <AlertTriangle className="w-3 h-3" /> Overdue
              </span>
            )}
          </div>
          {todo.description && !isDone && <p className="text-xs text-muted-foreground mt-0.5">{todo.description}</p>}
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            {assigneeName && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <User className="w-3 h-3" /> {assigneeName}
              </span>
            )}
            {isDone && todo.completed_at && (
              <span className="text-xs text-muted-foreground">
                Completed {format(new Date(todo.completed_at), "MMM d, yyyy")}
              </span>
            )}
            {!isDone && todo.due_date && (
              <span className={cn("text-xs", isOverdue ? "text-destructive" : "text-muted-foreground")}>
                Due {format(new Date(todo.due_date + "T00:00:00"), "MMM d, yyyy")}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => deleteTodo(todo.id)}
          className="shrink-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
          title="Delete"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <>
      {/* ---- Summary Card ---- */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-accent" /> Event To-Do List
            {active.length > 0 && (
              <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">
                {active.length}
              </span>
            )}
          </h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { setShowAddForm(true); setPanelOpen(true); }} className="gap-1.5 text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Task
            </Button>
          </div>
        </div>

        {/* Quick preview of important tasks */}
        {active.length === 0 && completed.length === 0 && (
          <p className="text-muted-foreground text-sm py-2">No tasks yet. Add a task to get started.</p>
        )}

        {previewTasks.length > 0 && (
          <div className="space-y-1.5">
            {previewTasks.map((todo) => {
              const isOverdue = todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
              return (
                <div
                  key={todo.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm cursor-pointer hover:bg-muted/80 transition-colors",
                    isOverdue ? "bg-destructive/5" : "bg-muted"
                  )}
                  onClick={() => setPanelOpen(true)}
                >
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleComplete(todo); }}
                    className="shrink-0"
                  >
                    <Circle className="w-3.5 h-3.5 text-muted-foreground hover:text-green-500 transition-colors" />
                  </button>
                  <span className="flex-1 truncate text-foreground font-medium">{todo.title}</span>
                  <span className={cn("text-[10px] font-semibold tracking-widest uppercase shrink-0", priorityColor(todo.priority))}>
                    {todo.priority}
                  </span>
                  {isOverdue && <AlertTriangle className="w-3 h-3 text-destructive shrink-0" />}
                </div>
              );
            })}
          </div>
        )}

        {/* Summary bar */}
        {(active.length > 3 || completed.length > 0 || overdueCount > 0) && (
          <button
            onClick={() => setPanelOpen(true)}
            className="mt-3 w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors py-1.5"
          >
            <span className="flex items-center gap-3">
              {active.length > 3 && <span>+{active.length - 3} more task{active.length - 3 !== 1 ? "s" : ""}</span>}
              {overdueCount > 0 && <span className="text-destructive font-medium">{overdueCount} overdue</span>}
              {completed.length > 0 && <span>{completed.length} completed</span>}
            </span>
            <span className="flex items-center gap-1 font-medium">
              View all <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        )}
      </div>

      {/* ---- Full Task Panel ---- */}
      <Dialog open={panelOpen} onOpenChange={setPanelOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-accent" /> Event To-Do List
              {active.length > 0 && (
                <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">
                  {active.length}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="px-6 pb-6 space-y-4 overflow-y-auto max-h-[calc(100vh-10rem)]">
            {/* Add form */}
            <div className="flex justify-end">
              {!showAddForm && (
                <Button variant="outline" size="sm" onClick={() => setShowAddForm(true)} className="gap-1.5 text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add Task
                </Button>
              )}
            </div>

            {showAddForm && (
              <div className="bg-muted rounded-lg p-4 space-y-3">
                <Input
                  placeholder="Task title…"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                  autoFocus
                />
                <Input
                  placeholder="Description (optional)"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Select value={newPriority} onValueChange={setNewPriority}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Priority" /></SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input type="date" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} placeholder="Due date" />
                  <Select value={newAssignee} onValueChange={setNewAssignee}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Assign to…" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {allContacts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name || ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>Cancel</Button>
                  <Button size="sm" onClick={handleAdd} disabled={!newTitle.trim() || saving}>
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add Task"}
                  </Button>
                </div>
              </div>
            )}

            {/* Active tasks */}
            {active.length === 0 && completed.length === 0 && !showAddForm && (
              <p className="text-muted-foreground text-sm py-4 text-center">No tasks yet. Add a task to get started.</p>
            )}

            {active.length > 0 && (
              <div className="space-y-2">
                {importantTasks.map((todo) => renderTodoRow(todo))}
              </div>
            )}

            {/* Completed tasks */}
            {completed.length > 0 && (
              <div>
                <button
                  onClick={() => setShowCompleted(!showCompleted)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 flex items-center gap-1"
                >
                  {showCompleted ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {showCompleted ? "Hide" : "Show"} {completed.length} completed task{completed.length !== 1 ? "s" : ""}
                </button>
                {showCompleted && (
                  <div className="space-y-2">
                    {completed.map((todo) => renderTodoRow(todo, true))}
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EventTodosSection;
