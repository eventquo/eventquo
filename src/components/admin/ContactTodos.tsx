import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Circle, Clock, XCircle, Plus, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface Todo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completion_notes: string | null;
  completed_at: string | null;
  created_at: string;
}

interface ContactTodosProps {
  clientId: string;
  onTaskCompleted?: () => void;
}

const ContactTodos = ({ clientId, onTaskCompleted }: ContactTodosProps) => {
  const { user } = useAuth();
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);

  const fetchTodos = async () => {
    const { data } = await (supabase.from("todos" as any) as any)
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    setTodos(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchTodos(); }, [clientId]);

  const quickComplete = async (todo: Todo) => {
    const { error } = await (supabase.from("todos" as any) as any)
      .update({ status: "done", completed_at: new Date().toISOString() })
      .eq("id", todo.id);
    if (error) { toast.error("Failed to update"); return; }

    // Log completion note on the contact
    if (user) {
      await supabase.from("client_comments").insert({
        client_id: clientId,
        user_id: user.id,
        comm_type: "other" as any,
        subject: `Task Completed: ${todo.title}`,
        content: `Task "${todo.title}" was completed.`,
      } as any);
    }

    toast.success("Task completed");
    fetchTodos();
    onTaskCompleted?.();
  };

  const active = todos.filter(t => t.status === "open" || t.status === "in_progress");
  const completed = todos.filter(t => t.status === "done" || t.status === "cancelled");

  const priorityColor = (p: string) => {
    if (p === "urgent") return "text-destructive";
    if (p === "high") return "text-orange-500";
    if (p === "medium") return "text-accent";
    return "text-muted-foreground";
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading tasks…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5" /> Tasks
          {active.length > 0 && (
            <span className="bg-muted text-muted-foreground text-xs font-semibold px-2 py-0.5 rounded-full">
              {active.length}
            </span>
          )}
        </h2>
      </div>

      {active.length === 0 && completed.length === 0 && (
        <p className="text-muted-foreground text-sm">No tasks linked to this contact.</p>
      )}

      {active.length > 0 && (
        <div className="space-y-2 mb-3">
          {active.map(todo => {
            const isOverdue = todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
            const StatusIcon = todo.status === "in_progress" ? Clock : Circle;
            return (
              <div key={todo.id} className="flex items-start gap-3 bg-muted rounded-sm px-3 py-2.5 group">
                <button onClick={() => quickComplete(todo)} className="mt-0.5 shrink-0" title="Mark complete">
                  <StatusIcon className={cn("w-4 h-4 hover:text-green-500 transition-colors", todo.status === "in_progress" ? "text-accent" : "text-muted-foreground")} />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-foreground">{todo.title}</span>
                    <span className={cn("text-[10px] font-semibold tracking-widest uppercase", priorityColor(todo.priority))}>
                      {todo.priority}
                    </span>
                    {isOverdue && (
                      <span className="text-[10px] font-semibold tracking-widest uppercase text-destructive flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" /> Overdue
                      </span>
                    )}
                  </div>
                  {todo.due_date && (
                    <p className={cn("text-xs mt-0.5", isOverdue ? "text-destructive" : "text-muted-foreground")}>
                      Due {format(new Date(todo.due_date + "T00:00:00"), "MMM d, yyyy")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {completed.length > 0 && (
        <div>
          <button
            onClick={() => setShowCompleted(!showCompleted)}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors mb-2"
          >
            {showCompleted ? "Hide" : "Show"} {completed.length} completed task{completed.length !== 1 ? "s" : ""}
          </button>
          {showCompleted && (
            <div className="space-y-2">
              {completed.map(todo => (
                <div key={todo.id} className="flex items-start gap-3 bg-muted/50 rounded-sm px-3 py-2.5 opacity-60">
                  {todo.status === "done" ? (
                    <CheckCircle2 className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-muted-foreground line-through">{todo.title}</span>
                    {todo.completed_at && (
                      <p className="text-xs text-muted-foreground">
                        {todo.status === "done" ? "Completed" : "Cancelled"} {format(new Date(todo.completed_at), "MMM d, yyyy")}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ContactTodos;
