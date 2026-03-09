import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckCircle2, Circle, Clock, XCircle, Plus, AlertTriangle,
  Loader2, Trash2, ChevronDown, ChevronUp, User, ListChecks,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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

const EventTodosSection = ({ tripId, clientId, associatedContacts }: EventTodosSectionProps) => {
  const { user } = useAuth();
  const [todos, setTodos] = useState<EventTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add form
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDescription, setNewDescription] = useState("");

  // All contacts including primary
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

  useEffect(() => {
    fetchTodos();
  }, [tripId]);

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
    if (error) {
      toast.error("Failed to add task");
      return;
    }
    toast.success("Task added");
    setNewTitle("");
    setNewDescription("");
    setNewPriority("medium");
    setNewDueDate("");
    setNewAssignee("");
    setShowAddForm(false);
    fetchTodos();
  };

  const toggleComplete = async (todo: EventTodo) => {
    const newStatus = todo.status === "done" ? "open" : "done";
    const { error } = await (supabase.from("event_todos" as any) as any)
      .update({
        status: newStatus,
        completed_at: newStatus === "done" ? new Date().toISOString() : null,
      })
      .eq("id", todo.id);
    if (error) {
      toast.error("Failed to update");
      return;
    }
    fetchTodos();
  };

  const deleteTodo = async (id: string) => {
    const { error } = await (supabase.from("event_todos" as any) as any)
      .delete()
      .eq("id", id);
    if (error) {
      toast.error("Failed to delete");
      return;
    }
    fetchTodos();
  };

  const getContactName = (clientId: string | null) => {
    if (!clientId) return null;
    const contact = allContacts.find((c) => c.id === clientId);
    if (!contact) return null;
    return `${contact.first_name} ${contact.last_name || ""}`.trim();
  };

  const active = todos.filter((t) => t.status === "open" || t.status === "in_progress");
  const completed = todos.filter((t) => t.status === "done" || t.status === "cancelled");

  const priorityColor = (p: string) => PRIORITIES.find((pr) => pr.value === p)?.color || "text-muted-foreground";

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-4">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks…
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
          <ListChecks className="w-5 h-5 text-accent" /> Event To-Do List
          {active.length > 0 && (
            <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">
              {active.length}
            </span>
          )}
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowAddForm(!showAddForm)}
          className="gap-1.5 text-xs"
        >
          <Plus className="w-3.5 h-3.5" /> Add Task
        </Button>
      </div>

      {/* Add form */}
      {showAddForm && (
        <div className="bg-muted rounded-lg p-4 mb-4 space-y-3">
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
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              placeholder="Due date"
            />

            <Select value={newAssignee} onValueChange={setNewAssignee}>
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Assign to…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {allContacts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.first_name} {c.last_name || ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAdd} disabled={!newTitle.trim() || saving}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add Task"}
            </Button>
          </div>
        </div>
      )}

      {/* Active tasks */}
      {active.length === 0 && completed.length === 0 && !showAddForm && (
        <p className="text-muted-foreground text-sm py-2">No tasks yet. Add a task to get started.</p>
      )}

      {active.length > 0 && (
        <div className="space-y-2 mb-3">
          {active.map((todo) => {
            const isOverdue = todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
            const assigneeName = getContactName(todo.assigned_client_id);
            return (
              <div
                key={todo.id}
                className={cn(
                  "flex items-start gap-3 rounded-lg px-3 py-2.5 group transition-colors",
                  isOverdue ? "bg-destructive/5 border border-destructive/20" : "bg-muted"
                )}
              >
                <button
                  onClick={() => toggleComplete(todo)}
                  className="mt-0.5 shrink-0"
                  title="Mark complete"
                >
                  <Circle className="w-4 h-4 text-muted-foreground hover:text-green-500 transition-colors" />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-foreground">{todo.title}</span>
                    <span
                      className={cn(
                        "text-[10px] font-semibold tracking-widest uppercase",
                        priorityColor(todo.priority)
                      )}
                    >
                      {todo.priority}
                    </span>
                    {isOverdue && (
                      <span className="text-[10px] font-semibold tracking-widest uppercase text-destructive flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" /> Overdue
                      </span>
                    )}
                  </div>
                  {todo.description && (
                    <p className="text-xs text-muted-foreground mt-0.5">{todo.description}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                    {assigneeName && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <User className="w-3 h-3" /> {assigneeName}
                      </span>
                    )}
                    {todo.due_date && (
                      <span
                        className={cn(
                          "text-xs",
                          isOverdue ? "text-destructive" : "text-muted-foreground"
                        )}
                      >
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
          })}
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
            {showCompleted ? "Hide" : "Show"} {completed.length} completed task
            {completed.length !== 1 ? "s" : ""}
          </button>
          {showCompleted && (
            <div className="space-y-2">
              {completed.map((todo) => {
                const assigneeName = getContactName(todo.assigned_client_id);
                return (
                  <div
                    key={todo.id}
                    className="flex items-start gap-3 bg-muted/50 rounded-lg px-3 py-2.5 opacity-60 group"
                  >
                    <button
                      onClick={() => toggleComplete(todo)}
                      className="mt-0.5 shrink-0"
                      title="Reopen"
                    >
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-medium text-muted-foreground line-through">
                        {todo.title}
                      </span>
                      <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                        {assigneeName && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <User className="w-3 h-3" /> {assigneeName}
                          </span>
                        )}
                        {todo.completed_at && (
                          <span className="text-xs text-muted-foreground">
                            Completed {format(new Date(todo.completed_at), "MMM d, yyyy")}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => deleteTodo(todo.id)}
                      className="shrink-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default EventTodosSection;
