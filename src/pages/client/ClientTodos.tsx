import { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import {
  CheckCircle2, Loader2, AlertTriangle, CalendarDays,
  FolderOpen, ChevronDown, ChevronUp, User,
} from "lucide-react";
import { format, isToday, isTomorrow, isPast, startOfDay } from "date-fns";
import { cn } from "@/lib/utils";

interface ClientTodo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  due_date: string | null;
  category: string;
  status: string;
  completed_at: string | null;
  trip_id: string;
  trip_name?: string;
  assigned_client_id: string | null;
  assigned_type: string;
  assigned_vendor_id: string | null;
  assignee_name?: string;
}

type GroupMode = "none" | "category" | "due_date" | "priority";

const PriorityDot = ({ priority }: { priority: string }) => {
  const dotColor =
    priority === "urgent" ? "bg-destructive" :
    priority === "high" ? "bg-orange-500" :
    priority === "medium" ? "bg-accent" : "bg-muted-foreground/40";
  return <span className={cn("w-2 h-2 rounded-full shrink-0", dotColor)} title={priority} />;
};

const ClientTodos = () => {
  const { clientId: myClientId, clientIds, loading: ctxLoading, isPreview } = useClientPortal();
  const [todos, setTodos] = useState<ClientTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState<string | null>(null);
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [showCompleted, setShowCompleted] = useState(false);
  const [showOnlyMine, setShowOnlyMine] = useState(false);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setLoading(false);
      return;
    }
    const fetchTodos = async () => {
      setLoading(true);

      // Get trip IDs this client is associated with
      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase.from("trips").select("id, name").in("client_id", clientIds),
        supabase.from("trip_clients").select("trip_id, trips:trip_id(id, name)").in("client_id", clientIds),
      ]);

      const tripMap: Record<string, string> = {};
      (primaryTrips || []).forEach((t: any) => { tripMap[t.id] = t.name; });
      ((linkedRows || []) as any[]).forEach(tc => {
        if (tc.trips) tripMap[tc.trips.id] = tc.trips.name;
      });

      const tripIds = Object.keys(tripMap);
      if (tripIds.length === 0) { setTodos([]); setLoading(false); return; }

      const { data } = await supabase
        .from("event_todos")
        .select("id, title, description, priority, due_date, category, status, completed_at, trip_id, assigned_client_id, assigned_type, assigned_vendor_id")
        .in("trip_id", tripIds)
        .order("due_date", { ascending: true, nullsFirst: false });

      const items = (data || []) as ClientTodo[];

      // Fetch assignee names (clients)
      const assignedClientIds = [...new Set(items.filter(t => t.assigned_client_id).map(t => t.assigned_client_id!))];
      const clientMap: Record<string, string> = {};
      if (assignedClientIds.length > 0) {
        const { data: clients } = await supabase
          .from("clients")
          .select("id, first_name, last_name")
          .in("id", assignedClientIds);
        (clients || []).forEach((c: any) => {
          clientMap[c.id] = [c.first_name, c.last_name].filter(Boolean).join(" ");
        });
      }

      items.forEach(t => {
        t.trip_name = tripMap[t.trip_id] || "Event";
        if (t.assigned_client_id && clientMap[t.assigned_client_id]) {
          t.assignee_name = clientMap[t.assigned_client_id];
        } else if (t.assigned_type === "planner") {
          t.assignee_name = "Planner";
        }
      });

      setTodos(items);
      setLoading(false);
    };
    fetchTodos();
  }, [clientIds, ctxLoading]);

  const filteredTodos = useMemo(() => {
    if (showOnlyMine && myClientId) {
      return todos.filter(t => t.assigned_client_id === myClientId);
    }
    return todos;
  }, [todos, showOnlyMine, myClientId]);

  const activeTodos = useMemo(() => filteredTodos.filter(t => t.status !== "done"), [filteredTodos]);
  const completedTodos = useMemo(() => filteredTodos.filter(t => t.status === "done"), [filteredTodos]);

  const groupTasks = (tasks: ClientTodo[]): { label: string; tasks: ClientTodo[] }[] => {
    if (groupMode === "category") {
      const groups: Record<string, ClientTodo[]> = {};
      tasks.forEach(t => {
        const cat = t.category || "General";
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(t);
      });
      return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([label, tasks]) => ({ label, tasks }));
    }
    if (groupMode === "due_date") {
      const overdue: ClientTodo[] = [];
      const today: ClientTodo[] = [];
      const tomorrow: ClientTodo[] = [];
      const upcoming: ClientTodo[] = [];
      const noDue: ClientTodo[] = [];
      tasks.forEach(t => {
        if (!t.due_date) { noDue.push(t); return; }
        const d = new Date(t.due_date + "T00:00:00");
        if (isPast(startOfDay(d)) && !isToday(d)) overdue.push(t);
        else if (isToday(d)) today.push(t);
        else if (isTomorrow(d)) tomorrow.push(t);
        else upcoming.push(t);
      });
      return [
        ...(overdue.length ? [{ label: "Overdue", tasks: overdue }] : []),
        ...(today.length ? [{ label: "Today", tasks: today }] : []),
        ...(tomorrow.length ? [{ label: "Tomorrow", tasks: tomorrow }] : []),
        ...(upcoming.length ? [{ label: "Upcoming", tasks: upcoming }] : []),
        ...(noDue.length ? [{ label: "No due date", tasks: noDue }] : []),
      ];
    }
    if (groupMode === "priority") {
      const order = ["urgent", "high", "medium", "low"];
      const groups: Record<string, ClientTodo[]> = {};
      tasks.forEach(t => {
        const p = t.priority || "low";
        if (!groups[p]) groups[p] = [];
        groups[p].push(t);
      });
      return order
        .filter(p => groups[p]?.length)
        .map(p => ({ label: p.charAt(0).toUpperCase() + p.slice(1), tasks: groups[p] }));
    }
    return [{ label: "", tasks }];
  };

  const handleComplete = useCallback(async (todoId: string) => {
    if (isPreview) { toast.info("Preview mode — no changes saved"); return; }
    setCompleting(todoId);
    const { error } = await supabase
      .from("event_todos")
      .update({ status: "done", completed_at: new Date().toISOString() })
      .eq("id", todoId);
    setCompleting(null);
    if (error) { toast.error("Failed to complete task"); return; }
    toast.success("Task completed!");
    setTodos(prev => prev.map(t => t.id === todoId ? { ...t, status: "done", completed_at: new Date().toISOString() } : t));
  }, [isPreview]);

  const grouped = groupTasks(activeTodos);

  const TodoRow = ({ todo, isDone = false }: { todo: ClientTodo; isDone?: boolean }) => {
    const isOverdue = !isDone && todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
    const isMyTask = myClientId && todo.assigned_client_id === myClientId;
    const isCompleting = completing === todo.id;

    return (
      <div
        className={cn(
          "flex items-start gap-3 rounded-xl border px-4 py-3 transition-all",
          isDone ? "border-border/50 bg-muted/30" :
          isOverdue ? "border-destructive/30 bg-destructive/5" :
          isMyTask ? "border-primary/20 bg-primary/5" :
          "border-border bg-card"
        )}
      >
        <div className="pt-0.5">
          {isDone ? (
            <CheckCircle2 className="w-5 h-5 text-green-500" />
          ) : (
            <button
              onClick={() => handleComplete(todo.id)}
              disabled={isCompleting}
              title="Mark complete"
              className={cn(
                "w-5 h-5 rounded-full border-2 transition-colors hover:border-green-500 hover:bg-green-500/10",
                isOverdue ? "border-destructive" : "border-muted-foreground/30",
                isCompleting && "animate-pulse"
              )}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <PriorityDot priority={todo.priority} />
            <span className={cn("text-sm font-medium truncate", isDone && "line-through text-muted-foreground")}>
              {todo.title}
            </span>
            {isMyTask && !isDone && (
              <span className="text-[10px] font-semibold text-primary bg-primary/10 rounded-full px-1.5 py-0.5 shrink-0">
                You
              </span>
            )}
          </div>
          {todo.description && (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{todo.description}</p>
          )}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {todo.trip_name && (
              <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                {todo.trip_name}
              </span>
            )}
            {todo.assignee_name && !isMyTask && (
              <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-2 py-0.5 inline-flex items-center gap-0.5">
                <User className="w-2.5 h-2.5" /> {todo.assignee_name}
              </span>
            )}
            {todo.category && todo.category !== "General" && groupMode !== "category" && (
              <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                {todo.category}
              </span>
            )}
            {todo.due_date && (
              <span className={cn(
                "text-[10px] font-medium rounded-full px-2 py-0.5 inline-flex items-center gap-0.5",
                isOverdue ? "bg-destructive/10 text-destructive" : "text-muted-foreground bg-muted"
              )}>
                <CalendarDays className="w-2.5 h-2.5" />
                {isOverdue && <AlertTriangle className="w-2.5 h-2.5" />}
                {format(new Date(todo.due_date + "T00:00:00"), "MMM d")}
              </span>
            )}
            {isDone && todo.completed_at && (
              <span className="text-[10px] text-muted-foreground">
                Done {format(new Date(todo.completed_at), "MMM d")}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const myTaskCount = myClientId ? todos.filter(t => t.assigned_client_id === myClientId && t.status !== "done").length : 0;

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My To-Dos</h1>
      <p className="text-sm text-muted-foreground mb-6">All tasks across your events. Keep track of what needs to be done.</p>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm py-8">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks…
        </div>
      ) : todos.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground font-sans">No tasks on your events yet.</p>
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground font-medium mr-1">Group by:</span>
              {(["category", "due_date", "priority"] as const).map(mode => {
                const labels: Record<string, { label: string; icon: React.ReactNode }> = {
                  category: { label: "Category", icon: <FolderOpen className="w-3 h-3" /> },
                  due_date: { label: "Due Date", icon: <CalendarDays className="w-3 h-3" /> },
                  priority: { label: "Priority", icon: <AlertTriangle className="w-3 h-3" /> },
                };
                const { label, icon } = labels[mode];
                return (
                  <button
                    key={mode}
                    onClick={() => setGroupMode(groupMode === mode ? "none" : mode)}
                    className={cn(
                      "inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border transition-all",
                      groupMode === mode
                        ? "border-primary bg-primary/5 text-primary font-medium"
                        : "border-border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {icon} {label}
                  </button>
                );
              })}
            </div>

            {/* My Tasks toggle */}
            <button
              onClick={() => setShowOnlyMine(!showOnlyMine)}
              className={cn(
                "inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-all",
                showOnlyMine
                  ? "border-primary bg-primary/5 text-primary font-medium"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              <User className="w-3 h-3" />
              My Tasks
              {myTaskCount > 0 && (
                <span className={cn(
                  "text-[10px] rounded-full px-1.5 py-0.5 font-semibold",
                  showOnlyMine ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"
                )}>
                  {myTaskCount}
                </span>
              )}
            </button>
          </div>

          {/* Active tasks */}
          {activeTodos.length === 0 ? (
            <div className="bg-background border border-border rounded-sm p-6 text-center">
              <p className="text-sm text-muted-foreground">
                {showOnlyMine ? "No active tasks assigned to you." : "All tasks are complete!"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((group, gi) => (
                <div key={gi}>
                  {group.label && (
                    <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 flex items-center gap-2">
                      {group.label}
                      <span className="text-[10px] bg-muted rounded-full px-1.5 py-0.5 normal-case tracking-normal font-medium">
                        {group.tasks.length}
                      </span>
                    </h3>
                  )}
                  <div className="space-y-2">
                    {group.tasks.map(todo => (
                      <TodoRow key={todo.id} todo={todo} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Completed tasks */}
          {completedTodos.length > 0 && (
            <div className="mt-6">
              <button
                onClick={() => setShowCompleted(!showCompleted)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {showCompleted ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                {showCompleted ? "Hide" : "Show"} completed ({completedTodos.length})
              </button>
              {showCompleted && (
                <div className="space-y-2 mt-3">
                  {completedTodos.map(todo => (
                    <TodoRow key={todo.id} todo={todo} isDone />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ClientTodos;
