import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, CheckCircle2, Circle, Clock, XCircle, AlertTriangle, Filter, ListTodo, CalendarCheck, CalendarClock, Inbox } from "lucide-react";
import { toast } from "sonner";
import { format, isToday, isTomorrow, isThisWeek, isPast, startOfDay } from "date-fns";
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
  { value: "medium", label: "Medium", color: "text-primary" },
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
  const [filterStatus, setFilterStatus] = useState<string>("active");

  const fetchData = async () => {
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

  const handleToggleComplete = async (e: React.MouseEvent, todo: Todo) => {
    e.stopPropagation();
    const newStatus = todo.status === "done" ? "open" : "done";
    const payload: any = {
      status: newStatus,
      completed_at: newStatus === "done" ? new Date().toISOString() : null,
    };
    const { error } = await (supabase.from("todos" as any) as any).update(payload).eq("id", todo.id);
    if (error) { toast.error("Failed to update"); return; }
    
    if (newStatus === "done" && todo.client_id && user) {
      await supabase.from("client_comments").insert({
        client_id: todo.client_id,
        user_id: user.id,
        comm_type: "other" as any,
        subject: `Task Completed: ${todo.title}`,
        content: `Task "${todo.title}" was completed.`,
      } as any);
    }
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

  // Stats
  const activeTodos = todos.filter(t => t.status === "open" || t.status === "in_progress");
  const overdueTodos = activeTodos.filter(t => t.due_date && isPast(new Date(t.due_date + "T23:59:59")));
  const dueTodayTodos = activeTodos.filter(t => t.due_date && isToday(new Date(t.due_date + "T00:00:00")));
  const completedTodos = todos.filter(t => t.status === "done");

  // Grouping
  const groupTodos = (list: Todo[]) => {
    const overdue: Todo[] = [];
    const today: Todo[] = [];
    const tomorrow: Todo[] = [];
    const thisWeek: Todo[] = [];
    const later: Todo[] = [];
    const noDue: Todo[] = [];

    for (const t of list) {
      if (!t.due_date) { noDue.push(t); continue; }
      const d = new Date(t.due_date + "T00:00:00");
      const isActive = t.status !== "done" && t.status !== "cancelled";
      if (isActive && isPast(new Date(t.due_date + "T23:59:59")) && !isToday(d)) { overdue.push(t); }
      else if (isToday(d)) { today.push(t); }
      else if (isTomorrow(d)) { tomorrow.push(t); }
      else if (isThisWeek(d, { weekStartsOn: 1 })) { thisWeek.push(t); }
      else { later.push(t); }
    }

    return [
      { label: "Overdue", items: overdue, color: "text-destructive" },
      { label: "Due Today", items: today, color: "text-foreground" },
      { label: "Tomorrow", items: tomorrow, color: "text-foreground" },
      { label: "This Week", items: thisWeek, color: "text-foreground" },
      { label: "Later", items: later, color: "text-muted-foreground" },
      { label: "No Due Date", items: noDue, color: "text-muted-foreground" },
    ].filter(g => g.items.length > 0);
  };

  const groups = groupTodos(filtered);

  const statCards = [
    { label: "Active", value: activeTodos.length, icon: ListTodo, onClick: () => setFilterStatus("active") },
    { label: "Due Today", value: dueTodayTodos.length, icon: CalendarCheck, onClick: () => setFilterStatus("active") },
    { label: "Overdue", value: overdueTodos.length, icon: AlertTriangle, onClick: () => setFilterStatus("active"), accent: overdueTodos.length > 0 },
    { label: "Completed", value: completedTodos.length, icon: CheckCircle2, onClick: () => setFilterStatus("done") },
  ];

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">To Do</h1>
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

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {statCards.map(card => (
          <Card
            key={card.label}
            className="cursor-pointer hover:border-primary/40 transition-colors"
            onClick={card.onClick}
          >
            <CardContent className="p-4 flex items-center gap-3">
              <div className={cn("p-2 rounded-lg bg-muted", card.accent && "bg-destructive/10")}>
                <card.icon className={cn("w-5 h-5 text-muted-foreground", card.accent && "text-destructive")} />
              </div>
              <div>
                <p className={cn("text-2xl font-semibold tabular-nums", card.accent && "text-destructive")}>{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Grouped Task List */}
      {filtered.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-12 text-center">
          <Inbox className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No tasks found.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(group => (
            <div key={group.label}>
              <h2 className={cn("text-xs font-semibold uppercase tracking-widest mb-2", group.color)}>
                {group.label} <span className="text-muted-foreground font-normal">({group.items.length})</span>
              </h2>
              <div className="space-y-1">
                {group.items.map(todo => {
                  const si = statusInfo(todo.status);
                  const isOverdue = todo.due_date && todo.status !== "done" && todo.status !== "cancelled" && isPast(new Date(todo.due_date + "T23:59:59")) && !isToday(new Date(todo.due_date + "T00:00:00"));
                  const isDone = todo.status === "done";
                  const isCancelled = todo.status === "cancelled";

                  return (
                    <button
                      key={todo.id}
                      onClick={() => navigate(`/admin/todos/${todo.id}`)}
                      className="w-full text-left bg-background border border-border rounded-md p-3 hover:border-primary/30 transition-colors group flex items-center gap-3"
                    >
                      {/* Big circle checkbox */}
                      <div
                        role="checkbox"
                        aria-checked={isDone}
                        onClick={(e) => handleToggleComplete(e, todo)}
                        className={cn(
                          "w-7 h-7 rounded-full border-2 shrink-0 flex items-center justify-center transition-all cursor-pointer",
                          isDone
                            ? "bg-primary border-primary text-primary-foreground"
                            : "border-border hover:border-primary/60 text-transparent hover:text-primary/40"
                        )}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={cn("text-sm font-medium", (isDone || isCancelled) ? "line-through text-muted-foreground" : "text-foreground")}>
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
                        <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground flex-wrap">
                          {todo.due_date && (
                            <span className={isOverdue ? "text-destructive" : ""}>
                              {format(new Date(todo.due_date + "T00:00:00"), "MMM d")}
                            </span>
                          )}
                          {getAssigneeName(todo.assigned_to) && (
                            <span>→ {getAssigneeName(todo.assigned_to)}</span>
                          )}
                          {getClientName(todo.client_id) && (
                            <Link
                              to={`/admin/clients/${todo.client_id}`}
                              onClick={e => e.stopPropagation()}
                              className="text-primary hover:underline"
                            >
                              {getClientName(todo.client_id)}
                            </Link>
                          )}
                        </div>
                      </div>

                      {todo.status === "in_progress" && (
                        <span className="text-[10px] font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                          In Progress
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminTodos;
