import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckCircle2, Loader2, AlertTriangle, CalendarDays,
  FolderOpen, Tag, User, ChevronDown, ChevronUp,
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
  const { user } = useAuth();
  const [todos, setTodos] = useState<ClientTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      setLoading(true);
      // Get client id for current user
      const { data: clientId } = await supabase.rpc("get_client_id_for_user");
      if (!clientId) { setLoading(false); return; }

      // Fetch todos assigned to this client
      const { data } = await supabase
        .from("event_todos")
        .select("id, title, description, priority, due_date, category, status, completed_at, trip_id")
        .eq("assigned_client_id", clientId)
        .order("due_date", { ascending: true, nullsFirst: false });

      const items = (data || []) as ClientTodo[];

      // Fetch trip names
      if (items.length > 0) {
        const tripIds = [...new Set(items.map(t => t.trip_id))];
        const { data: trips } = await supabase
          .from("trips")
          .select("id, name")
          .in("id", tripIds);
        const tripMap: Record<string, string> = {};
        (trips || []).forEach((t: any) => { tripMap[t.id] = t.name; });
        items.forEach(t => { t.trip_name = tripMap[t.trip_id] || "Event"; });
      }

      setTodos(items);
      setLoading(false);
    };
    fetch();
  }, [user]);

  const activeTodos = useMemo(() => todos.filter(t => t.status !== "done"), [todos]);
  const completedTodos = useMemo(() => todos.filter(t => t.status === "done"), [todos]);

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

  const grouped = groupTasks(activeTodos);

  const TodoRow = ({ todo, isDone = false }: { todo: ClientTodo; isDone?: boolean }) => {
    const isOverdue = !isDone && todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();

    return (
      <div
        className={cn(
          "flex items-start gap-3 rounded-xl border px-4 py-3 transition-all",
          isDone ? "border-border/50 bg-muted/30" : isOverdue ? "border-destructive/30 bg-destructive/5" : "border-border bg-card"
        )}
      >
        {/* Status icon */}
        <div className="pt-0.5">
          {isDone ? (
            <CheckCircle2 className="w-5 h-5 text-green-500" />
          ) : (
            <div className={cn("w-5 h-5 rounded-full border-2", isOverdue ? "border-destructive" : "border-muted-foreground/30")} />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <PriorityDot priority={todo.priority} />
            <span className={cn("text-sm font-medium truncate", isDone && "line-through text-muted-foreground")}>
              {todo.title}
            </span>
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

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-serif font-bold text-foreground mb-1">My To-Dos</h1>
      <p className="text-sm text-muted-foreground mb-6">Tasks assigned to you across all your events.</p>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm py-8">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks…
        </div>
      ) : todos.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground font-sans">No tasks assigned to you yet.</p>
        </div>
      ) : (
        <>
          {/* Grouping toolbar */}
          <div className="flex items-center gap-2 mb-4 flex-wrap">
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

          {/* Active tasks */}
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
