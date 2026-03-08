import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, Circle, Clock, AlertTriangle, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface Todo {
  id: string;
  title: string;
  priority: string;
  status: string;
  due_date: string | null;
  client_id: string | null;
}

const TodosWidget = () => {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await (supabase.from("todos" as any) as any)
        .select("id, title, priority, status, due_date, client_id")
        .in("status", ["open", "in_progress"])
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(5);
      setTodos(data || []);
      setLoading(false);
    };
    fetch();
  }, []);

  const priorityColor = (p: string) => {
    if (p === "urgent") return "text-destructive";
    if (p === "high") return "text-orange-500";
    if (p === "medium") return "text-accent";
    return "text-muted-foreground";
  };

  return (
    <div className="bg-background border border-border rounded-sm p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <CheckCircle2 className="w-4 h-4 text-accent" />
          </span>
          Tasks
        </h3>
        <Link to="/admin/todos" className="text-xs text-accent hover:underline flex items-center gap-1">
          View All <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : todos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active tasks.</p>
      ) : (
        <div className="space-y-2">
          {todos.map(todo => {
            const isOverdue = todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
            const StatusIcon = todo.status === "in_progress" ? Clock : Circle;
            return (
              <Link
                key={todo.id}
                to={`/admin/todos/${todo.id}`}
                className="flex items-center gap-3 p-2 rounded-sm hover:bg-muted/50 transition-colors group"
              >
                <StatusIcon className={cn("w-4 h-4 shrink-0", todo.status === "in_progress" ? "text-accent" : "text-muted-foreground")} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground group-hover:text-accent transition-colors truncate">{todo.title}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className={priorityColor(todo.priority)}>{todo.priority}</span>
                    {todo.due_date && (
                      <span className={isOverdue ? "text-destructive flex items-center gap-0.5" : ""}>
                        {isOverdue && <AlertTriangle className="w-3 h-3" />}
                        {format(new Date(todo.due_date + "T00:00:00"), "MMM d")}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TodosWidget;
