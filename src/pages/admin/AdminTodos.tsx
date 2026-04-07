import { useEffect, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, CheckCircle2, Circle, Clock, XCircle, AlertTriangle, Filter, ListTodo, CalendarCheck, Inbox, Check, X, Trash2, UserPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { format, isToday, isTomorrow, isThisWeek, isPast } from "date-fns";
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
  batch_count?: number;
  _source?: "event_todo";
  _real_id?: string;
  _trip_name?: string;
  _category?: string;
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
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [reassignOpen, setReassignOpen] = useState(false);

  const fetchData = async () => {
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    const [{ data: todoData }, { data: clientData }, { data: orgRoles }, { data: eventTodoData }] = await Promise.all([
      orgId
        ? (supabase.from("todos" as any) as any).select("*").eq("org_id", orgId).order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      orgId
        ? supabase.from("clients").select("id, first_name, last_name").eq("org_id", orgId).order("first_name").limit(10000)
        : Promise.resolve({ data: [] }),
      orgId
        ? supabase.from("user_roles").select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"] as any[])
        : Promise.resolve({ data: [] }),
      // Fetch event todos assigned to "planner"
      orgId
        ? supabase.from("event_todos")
          .select("id, title, description, priority, status, due_date, category, completed_at, created_at, updated_at, created_by, trip_id, assigned_type")
          .eq("org_id", orgId)
          .eq("assigned_type", "planner")
          .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    // Get trip names for event todos
    const rawEventTodos = (eventTodoData || []) as any[];
    let tripMap: Record<string, string> = {};
    if (rawEventTodos.length > 0) {
      const tripIds = [...new Set(rawEventTodos.map((t: any) => t.trip_id))];
      const { data: trips } = await supabase.from("trips").select("id, name").in("id", tripIds);
      (trips || []).forEach((t: any) => { tripMap[t.id] = t.name; });
    }

    // Map event_todos to the Todo interface shape
    const mappedEventTodos: Todo[] = rawEventTodos.map((et: any) => ({
      id: `event_todo:${et.id}`,
      _real_id: et.id,
      title: et.title,
      description: et.description,
      priority: et.priority,
      status: et.status === "open" ? "open" : et.status === "done" ? "done" : et.status,
      due_date: et.due_date,
      assigned_to: null,
      client_id: null,
      completion_notes: null,
      created_by: et.created_by,
      completed_at: et.completed_at,
      created_at: et.created_at,
      updated_at: et.updated_at,
      _source: "event_todo" as const,
      _trip_name: tripMap[et.trip_id] || "Event",
      _category: et.category,
    }));

    setTodos([...((todoData as any[]) || []), ...mappedEventTodos]);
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
    if (todo._source === "event_todo" && todo._real_id) {
      const newStatus = todo.status === "done" ? "open" : "done";
      const { error } = await supabase.from("event_todos").update({
        status: newStatus,
        completed_at: newStatus === "done" ? new Date().toISOString() : null,
      }).eq("id", todo._real_id);
      if (error) { toast.error("Failed to update"); return; }
      fetchData();
      return;
    }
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

  // Selection
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const allSelected = filtered.length > 0 && filtered.every(t => selectedIds.has(t.id));
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(t => t.id)));
  };

  // Bulk actions
  const bulkComplete = async () => {
    const ids = Array.from(selectedIds);
    const now = new Date().toISOString();
    for (let i = 0; i < ids.length; i += 50) {
      await (supabase.from("todos" as any) as any).update({ status: "done", completed_at: now }).in("id", ids.slice(i, i + 50));
    }
    // Log completion notes for linked contacts
    if (user) {
      const linkedTodos = todos.filter(t => selectedIds.has(t.id) && t.client_id);
      for (const t of linkedTodos) {
        await supabase.from("client_comments").insert({
          client_id: t.client_id!,
          user_id: user.id,
          comm_type: "other" as any,
          subject: `Task Completed: ${t.title}`,
          content: `Task "${t.title}" was completed.`,
        } as any);
      }
    }
    setSelectedIds(new Set());
    toast.success(`Completed ${ids.length} tasks`);
    fetchData();
  };

  const bulkDelete = async () => {
    const count = selectedIds.size;
    if (!window.confirm(`Delete ${count} selected task${count > 1 ? "s" : ""}? This cannot be undone.`)) return;
    const ids = Array.from(selectedIds);
    const eventTodoIds = ids.filter(id => id.startsWith("event_todo:")).map(id => {
      const t = todos.find(t => t.id === id);
      return (t as any)?._real_id || id.replace("event_todo:", "");
    });
    const regularIds = ids.filter(id => !id.startsWith("event_todo:"));
    if (regularIds.length > 0) {
      for (let i = 0; i < regularIds.length; i += 50) {
        await (supabase.from("todos" as any) as any).delete().in("id", regularIds.slice(i, i + 50));
      }
    }
    if (eventTodoIds.length > 0) {
      for (let i = 0; i < eventTodoIds.length; i += 50) {
        await (supabase.from("event_todos" as any) as any).delete().in("id", eventTodoIds.slice(i, i + 50));
      }
    }
    setSelectedIds(new Set());
    toast.success(`Deleted ${count} tasks`);
    fetchData();
  };

  const bulkReassign = async (staffId: string | null) => {
    const ids = Array.from(selectedIds);
    for (let i = 0; i < ids.length; i += 50) {
      await (supabase.from("todos" as any) as any).update({ assigned_to: staffId }).in("id", ids.slice(i, i + 50));
    }
    setSelectedIds(new Set());
    setReassignOpen(false);
    toast.success(`Reassigned ${ids.length} tasks`);
    fetchData();
  };

  const statCards = [
    { label: "Active", value: activeTodos.length, icon: ListTodo, onClick: () => setFilterStatus("active"), iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "Due Today", value: dueTodayTodos.length, icon: CalendarCheck, onClick: () => setFilterStatus("active"), iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { label: "Overdue", value: overdueTodos.length, icon: AlertTriangle, onClick: () => setFilterStatus("active"), accent: overdueTodos.length > 0, iconBg: "bg-icon-rose", iconColor: "text-destructive" },
    { label: "Completed", value: completedTodos.length, icon: CheckCircle2, onClick: () => setFilterStatus("done"), iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
  ];

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div>
      <AdminPageHeader title="To Do">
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
      </AdminPageHeader>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map(card => (
          <button
            key={card.label}
            onClick={card.onClick}
            className="rounded-xl border bg-card p-5 text-left transition-all hover:shadow-md group"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", card.accent ? "bg-destructive" : card.iconBg)}>
                <card.icon className={cn("w-5 h-5", card.accent ? "text-primary-foreground" : card.iconColor)} />
              </div>
            </div>
            <p className={cn("text-2xl font-semibold tabular-nums", card.accent && "text-destructive")}>{card.value}</p>
            <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{card.label}</p>
          </button>
        ))}
      </div>

      {/* Task Table */}
      {filtered.length === 0 ? (
        <div className="bg-background border border-border rounded-sm p-12 text-center">
          <Inbox className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">No tasks found.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(group => {
            const groupIds = group.items.map(t => t.id);
            const allGroupSelected = groupIds.length > 0 && groupIds.every(id => selectedIds.has(id));

            return (
              <div key={group.label}>
                <div className="flex items-center gap-3 mb-2">
                  <h2 className={cn("text-xs font-semibold uppercase tracking-widest", group.color)}>
                    {group.label} <span className="text-muted-foreground font-normal">({group.items.length})</span>
                  </h2>
                  <button
                    onClick={() => {
                      setSelectedIds(prev => {
                        const next = new Set(prev);
                        if (allGroupSelected) {
                          groupIds.forEach(id => next.delete(id));
                        } else {
                          groupIds.forEach(id => next.add(id));
                        }
                        return next;
                      });
                    }}
                    className="text-[10px] text-muted-foreground hover:text-foreground transition-colors underline"
                  >
                    {allGroupSelected ? "Deselect" : "Select all"}
                  </button>
                </div>

                <div className="border border-border rounded-lg bg-background overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted">
                        {selectedIds.size > 0 && (
                          <th className="px-3 py-3" style={{ width: 52, minWidth: 52 }}></th>
                        )}
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground">Task</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground hidden md:table-cell">Priority</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground hidden md:table-cell">Due Date</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground hidden lg:table-cell">Assigned To</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground hidden lg:table-cell">Contact</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground hidden md:table-cell">Status</th>
                        <th className="w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map(todo => {
                        const isOverdue = todo.due_date && todo.status !== "done" && todo.status !== "cancelled" && isPast(new Date(todo.due_date + "T23:59:59")) && !isToday(new Date(todo.due_date + "T00:00:00"));
                        const isDone = todo.status === "done";
                        const isCancelled = todo.status === "cancelled";
                        const isSelected = selectedIds.has(todo.id);
                        const si = statusInfo(todo.status);

                        return (
                          <tr
                            key={todo.id}
                            onClick={() => {
                              if (todo._source === "event_todo") return; // event todos don't have a detail page in admin todos
                              navigate(`/admin/todos/${todo.id}`);
                            }}
                            className={cn(
                              "border-b border-border last:border-0 hover:bg-muted/50 transition-colors cursor-pointer",
                              isSelected && "bg-primary/5",
                              isOverdue && "bg-destructive/5"
                            )}
                          >
                            {selectedIds.size > 0 && (
                              <td className="px-3 py-3">
                                <button
                                  onClick={(e) => { e.stopPropagation(); toggleSelect(todo.id); }}
                                  className={cn(
                                    "w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0",
                                    isSelected
                                      ? "bg-primary text-primary-foreground"
                                      : "border-2 border-muted-foreground/30 text-transparent hover:border-primary/50"
                                  )}
                                >
                                  {isSelected ? <Check className="w-4 h-4" /> : null}
                                </button>
                              </td>
                            )}
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                {isOverdue && <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />}
                                <span className={cn(
                                  "font-medium",
                                  (isDone || isCancelled) ? "line-through text-muted-foreground" : "text-foreground"
                                )}>
                                  {todo.title}
                                </span>
                                {todo._source === "event_todo" && todo._trip_name && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-accent/10 text-accent">
                                    {todo._trip_name}
                                  </span>
                                )}
                                {todo._category && todo._category !== "General" && todo._category !== "general" && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground">
                                    {todo._category}
                                  </span>
                                )}
                                {todo.batch_count && todo.batch_count > 1 && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground">
                                    {todo.batch_count} contacts
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 hidden md:table-cell">
                              <span className={cn(
                                "text-xs font-semibold tracking-widest uppercase",
                                priorityColor(todo.priority)
                              )}>
                                {todo.priority}
                              </span>
                            </td>
                            <td className="px-4 py-3 hidden md:table-cell">
                              {todo.due_date ? (
                                <span className={cn("text-muted-foreground", isOverdue && "text-destructive font-medium")}>
                                  {format(new Date(todo.due_date + "T00:00:00"), "MMM d, yyyy")}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell">
                              {getAssigneeName(todo.assigned_to) || "—"}
                            </td>
                            <td className="px-4 py-3 hidden lg:table-cell">
                              {todo.client_id ? (
                                <Link
                                  to={`/admin/clients/${todo.client_id}`}
                                  onClick={e => e.stopPropagation()}
                                  className="text-primary hover:underline"
                                >
                                  {getClientName(todo.client_id)}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 hidden md:table-cell">
                              <span className={cn(
                                "text-xs font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1",
                                isDone && "bg-green-100 text-green-700",
                                isCancelled && "bg-muted text-muted-foreground",
                                todo.status === "in_progress" && "bg-blue-100 text-blue-700",
                                todo.status === "open" && "bg-amber-100 text-amber-700"
                              )}>
                                <si.icon className="w-3 h-3" />
                                {si.label}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleComplete(e, todo);
                                }}
                                className="text-muted-foreground hover:text-primary transition-colors p-1"
                                title={isDone ? "Reopen" : "Complete"}
                              >
                                {isDone ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl rounded-xl border bg-card border-border shadow-lg px-4 py-3 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 mr-auto">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium text-foreground">
              {selectedIds.size} selected
            </span>
            {selectedIds.size < filtered.length && (
              <button onClick={toggleSelectAll} className="text-xs underline text-muted-foreground hover:text-foreground transition-colors">
                Select all {filtered.length}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={bulkComplete}>
              <CheckCircle2 className="w-3.5 h-3.5" /> Complete
            </Button>

            <Popover open={reassignOpen} onOpenChange={setReassignOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                  <UserPlus className="w-3.5 h-3.5" /> Reassign
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-2" align="center" side="top">
                <p className="text-xs font-medium text-muted-foreground px-2 py-1 mb-1">Assign to</p>
                <button
                  onClick={() => bulkReassign(null)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-muted-foreground"
                >
                  Unassigned
                </button>
                {staffMembers.map(s => (
                  <button
                    key={s.user_id}
                    onClick={() => bulkReassign(s.user_id)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-foreground"
                  >
                    {s.name}
                  </button>
                ))}
              </PopoverContent>
            </Popover>

            <Button size="sm" variant="outline" className="gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10" onClick={bulkDelete}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>

            <button onClick={() => setSelectedIds(new Set())} className="p-1.5 rounded-md text-muted-foreground hover:text-foreground transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminTodos;
