import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import {
  CheckCircle2, Plus, AlertTriangle, Loader2, Trash2,
  ChevronDown, ChevronUp, ListChecks, ArrowRight,
  Pencil, MessageSquarePlus, FolderOpen, CalendarDays, FileText,
} from "lucide-react";
import { format, isToday, isTomorrow, isPast, startOfDay, subDays, addDays, isBefore } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import TaskDetailDialog from "@/components/admin/TaskDetailDialog";

/* ── Types ── */
export interface EventTodo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
  assigned_client_id: string | null;
  assigned_type: string;
  assigned_vendor_id: string | null;
  category: string;
  created_at: string;
}

export interface ContactOption { id: string; first_name: string; last_name: string | null; }
export interface VendorOption { id: string; name: string; }
interface PrimaryContact { id: string; first_name: string; last_name: string | null; }

interface EventTodosSectionProps {
  tripId: string;
  clientId: string;
  primaryContact?: PrimaryContact | null;
  associatedContacts: ContactOption[];
  eventVendors: VendorOption[];
  plannerName?: string;
  eventStartDate?: string | null;
}

/* ── Constants ── */
export const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];
const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const DEFAULT_CATEGORIES = ["General", "Planning", "Logistics", "Design", "Communication", "Budget", "Companies"];

const DEFAULT_CONTACT_COLORS = [
  "bg-sky-500", "bg-violet-500", "bg-rose-500", "bg-emerald-500",
  "bg-amber-500", "bg-pink-500", "bg-teal-500", "bg-indigo-500",
];
const VENDOR_COLOR = "bg-orange-500";
const PLANNER_COLOR = "bg-primary";

const COLOR_OPTIONS = [
  { value: "bg-sky-500", label: "Sky" },
  { value: "bg-violet-500", label: "Violet" },
  { value: "bg-rose-500", label: "Rose" },
  { value: "bg-emerald-500", label: "Emerald" },
  { value: "bg-amber-500", label: "Amber" },
  { value: "bg-pink-500", label: "Pink" },
  { value: "bg-teal-500", label: "Teal" },
  { value: "bg-indigo-500", label: "Indigo" },
  { value: "bg-red-500", label: "Red" },
  { value: "bg-blue-500", label: "Blue" },
];

/* ── Helpers ── */
export function getInitials(name: string): string {
  return name.split(" ").filter(Boolean).map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

function priorityDotColor(p: string) {
  return p === "urgent" ? "bg-destructive" : p === "high" ? "bg-orange-500" : p === "medium" ? "bg-accent" : "bg-muted-foreground/40";
}

type GroupMode = "none" | "category" | "due_date" | "priority";

/* ── Component ── */
const EventTodosSection = ({ tripId, clientId, primaryContact, associatedContacts, eventVendors, plannerName, eventStartDate }: EventTodosSectionProps) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [todos, setTodos] = useState<EventTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showColorSettings, setShowColorSettings] = useState(false);
  const [groupMode, setGroupMode] = useState<GroupMode>("none");
  const [detailTodo, setDetailTodo] = useState<EventTodo | null>(null);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);

  // Contact colors
  const colorKey = `event_todo_colors_${tripId}`;
  const [contactColors, setContactColors] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(colorKey) || "{}"); } catch { return {}; }
  });
  const saveColors = (colors: Record<string, string>) => {
    setContactColors(colors);
    localStorage.setItem(colorKey, JSON.stringify(colors));
  };

  // New task form
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState("medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCategory, setNewCategory] = useState("General");

  // Apply Template state
  interface TemplateData { id: string; name: string; }
  interface TemplateItemData { id: string; title: string; description: string | null; assignee_label: string; days_before_event: number; relative_to: string; priority: string; category: string; sort_order: number; }
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [templates, setTemplates] = useState<TemplateData[]>([]);
  const [templateItems, setTemplateItems] = useState<TemplateItemData[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [showTemplateMapping, setShowTemplateMapping] = useState(false);
  const [roleMapping, setRoleMapping] = useState<Record<string, string>>({});
  const [applyingSaving, setApplyingSaving] = useState(false);

  const fetchTemplates = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("event_task_templates" as any).select("*").eq("org_id", orgId).order("name") as any);
    setTemplates((data as TemplateData[]) || []);
  }, [orgId]);

  const selectTemplate = async (templateId: string) => {
    setSelectedTemplateId(templateId);
    const { data } = await (supabase.from("event_task_template_items" as any).select("*").eq("template_id", templateId).order("sort_order") as any);
    const items = (data as TemplateItemData[]) || [];
    setTemplateItems(items);
    // Pre-fill role mapping
    const uniqueLabels = [...new Set(items.map(i => i.assignee_label))];
    const mapping: Record<string, string> = {};
    uniqueLabels.forEach(label => {
      if (label.toLowerCase() === "planner") mapping[label] = "planner";
      else mapping[label] = "";
    });
    setRoleMapping(mapping);
    setShowTemplatePicker(false);
    setShowTemplateMapping(true);
  };

  const applyTemplate = async () => {
    if (!user || !orgId || templateItems.length === 0) return;
    setApplyingSaving(true);
    const today = startOfDay(new Date());
    const eventDate = eventStartDate ? startOfDay(new Date(eventStartDate + "T00:00:00")) : null;

    const rows = templateItems.map(item => {
      const { assigned_type, assigned_client_id, assigned_vendor_id } = parseAssignee(roleMapping[item.assignee_label] || "planner");
      let dueDate: string;
      const useCreationDate = item.relative_to === "creation_date";
      const referenceDate = useCreationDate ? today : eventDate;

      if (item.days_before_event === -1) {
        dueDate = format(today, "yyyy-MM-dd");
      } else if (item.days_before_event <= -1000) {
        const daysAfter = -(item.days_before_event + 1000);
        if (referenceDate) {
          const computed = addDays(referenceDate, daysAfter);
          dueDate = format(computed, "yyyy-MM-dd");
        } else {
          dueDate = format(today, "yyyy-MM-dd");
        }
      } else if (referenceDate) {
        const computed = subDays(referenceDate, item.days_before_event);
        dueDate = isBefore(computed, today) ? format(today, "yyyy-MM-dd") : format(computed, "yyyy-MM-dd");
      } else {
        dueDate = format(today, "yyyy-MM-dd");
      }
      return {
        trip_id: tripId,
        title: item.title,
        description: item.description,
        priority: item.priority,
        category: item.category,
        due_date: dueDate,
        assigned_type,
        assigned_client_id,
        assigned_vendor_id,
        created_by: user.id,
        org_id: orgId,
      };
    });

    const { error } = await (supabase.from("event_todos" as any).insert(rows) as any);
    setApplyingSaving(false);
    if (error) { toast.error("Failed to apply template"); return; }
    toast.success(`${rows.length} tasks added from template`);
    setShowTemplateMapping(false);
    setSelectedTemplateId(null);
    setTemplateItems([]);
    setRoleMapping({});
    fetchTodos();
  };

  const allContacts: ContactOption[] = [
    ...(primaryContact ? [primaryContact] : []),
    ...associatedContacts.filter(c => c.id !== clientId),
  ];

  const getContactColor = (contactId: string): string => {
    if (contactColors[contactId]) return contactColors[contactId];
    const idx = allContacts.findIndex(c => c.id === contactId);
    return DEFAULT_CONTACT_COLORS[idx % DEFAULT_CONTACT_COLORS.length];
  };

  const fetchTodos = async () => {
    const { data } = await (supabase.from("event_todos" as any) as any)
      .select("*")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false });
    const items = (data || []) as EventTodo[];
    setTodos(items);
    // Collect unique categories
    const usedCats = [...new Set(items.map(t => t.category || "General"))];
    setCategories([...new Set([...DEFAULT_CATEGORIES, ...usedCats])]);
    setLoading(false);
  };

  useEffect(() => { fetchTodos(); }, [tripId]);

  // Realtime: listen for new notes to show alerts
  useEffect(() => {
    const channel = supabase
      .channel(`todo-notes-${tripId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "event_todo_notes" }, (payload: any) => {
        const noteData = payload.new;
        if (noteData && noteData.user_id !== user?.id) {
          const todo = todos.find(t => t.id === noteData.todo_id);
          toast.info(`New note on "${todo?.title || "a task"}"`, { description: noteData.content?.slice(0, 80) });
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [tripId, todos, user?.id]);

  const parseAssignee = (val: string) => {
    let assigned_type = "contact";
    let assigned_client_id: string | null = null;
    let assigned_vendor_id: string | null = null;
    if (val.startsWith("contact:")) { assigned_type = "contact"; assigned_client_id = val.replace("contact:", ""); }
    else if (val.startsWith("vendor:")) { assigned_type = "vendor"; assigned_vendor_id = val.replace("vendor:", ""); }
    else if (val === "planner") { assigned_type = "planner"; }
    return { assigned_type, assigned_client_id, assigned_vendor_id };
  };

  const handleAdd = async () => {
    if (!newTitle.trim() || !user) return;
    setSaving(true);
    const { assigned_type, assigned_client_id, assigned_vendor_id } = parseAssignee(newAssignee);
    const { error } = await (supabase.from("event_todos" as any) as any).insert({
      trip_id: tripId, title: newTitle.trim(), description: newDescription.trim() || null,
      priority: newPriority, due_date: newDueDate || null, category: newCategory,
      assigned_client_id, assigned_vendor_id, assigned_type, created_by: user.id,
    });
    setSaving(false);
    if (error) { toast.error("Failed to add task"); return; }
    toast.success("Task added");
    setNewTitle(""); setNewDescription(""); setNewPriority("medium"); setNewDueDate(""); setNewAssignee(""); setNewCategory("General");
    setShowAddForm(false);
    fetchTodos();
  };

  const toggleComplete = async (todo: EventTodo) => {
    const newStatus = todo.status === "done" ? "open" : "done";
    await (supabase.from("event_todos" as any) as any)
      .update({ status: newStatus, completed_at: newStatus === "done" ? new Date().toISOString() : null })
      .eq("id", todo.id);
    fetchTodos();
  };

  const deleteTodo = async (id: string) => {
    await (supabase.from("event_todos" as any) as any).delete().eq("id", id);
    fetchTodos();
  };

  const handleUpdateTodo = async (id: string, updates: Partial<EventTodo>) => {
    const { error } = await (supabase.from("event_todos" as any) as any).update(updates).eq("id", id);
    if (error) { toast.error("Failed to update"); return; }
    toast.success("Task updated");
    fetchTodos();
    // Update detail view
    setDetailTodo(prev => prev ? { ...prev, ...updates } : null);
  };

  /* ── Assignee resolution ── */
  const getAssigneeInfo = (todo: EventTodo): { name: string; initials: string; colorClass: string } | null => {
    if (todo.assigned_type === "planner") {
      const name = plannerName || "Planner";
      return { name, initials: getInitials(name), colorClass: PLANNER_COLOR };
    }
    if (todo.assigned_type === "vendor" && todo.assigned_vendor_id) {
      const vendor = eventVendors.find(v => v.id === todo.assigned_vendor_id);
      const name = vendor?.name || "Company";
      return { name, initials: getInitials(name), colorClass: VENDOR_COLOR };
    }
    if (todo.assigned_client_id) {
      const contact = allContacts.find(c => c.id === todo.assigned_client_id);
      const name = contact ? `${contact.first_name} ${contact.last_name || ""}`.trim() : "Contact";
      return { name, initials: getInitials(name), colorClass: getContactColor(todo.assigned_client_id) };
    }
    return null;
  };

  const active = todos.filter(t => t.status === "open" || t.status === "in_progress");
  const completed = todos.filter(t => t.status === "done" || t.status === "cancelled");

  const sortedActive = [...active].sort((a, b) => {
    const aOverdue = a.due_date && new Date(a.due_date + "T23:59:59") < new Date() ? 0 : 1;
    const bOverdue = b.due_date && new Date(b.due_date + "T23:59:59") < new Date() ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    return (PRIORITY_ORDER[a.priority] ?? 3) - (PRIORITY_ORDER[b.priority] ?? 3);
  });

  const overdueCount = active.filter(t => t.due_date && new Date(t.due_date + "T23:59:59") < new Date()).length;
  const previewTasks = sortedActive.slice(0, 3);

  /* ── Grouping ── */
  const groupTasks = (tasks: EventTodo[]): { label: string; tasks: EventTodo[] }[] => {
    if (groupMode === "category") {
      const groups: Record<string, EventTodo[]> = {};
      tasks.forEach(t => {
        const cat = t.category || "General";
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(t);
      });
      return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([label, tasks]) => ({ label, tasks }));
    }
    if (groupMode === "due_date") {
      const overdue: EventTodo[] = [];
      const today: EventTodo[] = [];
      const tomorrow: EventTodo[] = [];
      const upcoming: EventTodo[] = [];
      const noDue: EventTodo[] = [];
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
      const groups: Record<string, EventTodo[]> = {};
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

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-4">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks…
      </div>
    );
  }

  /* ── Todo row ── */
  const TodoRow = ({ todo, isDone = false }: { todo: EventTodo; isDone?: boolean }) => {
    const isOverdue = !isDone && todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
    const assigneeInfo = getAssigneeInfo(todo);

    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-xl border px-4 py-3 group transition-all hover:shadow-sm cursor-pointer",
          isDone ? "border-border/50 bg-muted/30" : isOverdue ? "border-destructive/30 bg-destructive/5" : "border-border bg-card hover:border-primary/20"
        )}
        onClick={() => setDetailTodo(todo)}
      >
        <button
          onClick={e => { e.stopPropagation(); toggleComplete(todo); }}
          className="shrink-0"
          title={isDone ? "Reopen" : "Mark complete"}
        >
          {isDone ? (
            <CheckCircle2 className="w-5 h-5 text-green-500" />
          ) : (
            <div className="w-5 h-5 rounded-full border-2 border-muted-foreground/30 hover:border-green-500 hover:bg-green-500/10 transition-all" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className={cn("text-sm font-medium truncate", isDone ? "text-muted-foreground line-through" : "text-foreground")}>
              {todo.title}
            </span>
            {!isDone && <span className={cn("w-2 h-2 rounded-full shrink-0", priorityDotColor(todo.priority))} />}
            {isOverdue && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-destructive bg-destructive/10 rounded-full px-1.5 py-0.5">
                <AlertTriangle className="w-2.5 h-2.5" /> Late
              </span>
            )}
          </div>
          {(assigneeInfo || todo.due_date || todo.category !== "General" || (isDone && todo.completed_at)) && (
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {todo.category && todo.category !== "General" && groupMode !== "category" && (
                <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-2 py-0.5">{todo.category}</span>
              )}
              {assigneeInfo && !isDone && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground bg-muted rounded-full pl-0.5 pr-2 py-0.5">
                  <span className={cn("w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] text-white font-semibold", assigneeInfo.colorClass)}>
                    {assigneeInfo.initials}
                  </span>
                  {assigneeInfo.name}
                </span>
              )}
              {isDone && todo.completed_at && (
                <span className="text-[11px] text-muted-foreground">Done {format(new Date(todo.completed_at), "MMM d")}</span>
              )}
              {!isDone && todo.due_date && (
                <span className={cn("text-[11px]", isOverdue ? "text-destructive font-medium" : "text-muted-foreground")}>
                  Due {format(new Date(todo.due_date + "T00:00:00"), "MMM d")}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isDone && assigneeInfo && (
            <span className={cn("w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] text-white font-semibold shadow-sm", assigneeInfo.colorClass)}>
              {assigneeInfo.initials}
            </span>
          )}
          <button
            onClick={e => { e.stopPropagation(); deleteTodo(todo.id); }}
            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1 rounded-md hover:bg-destructive/10"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  /* ── Assign select ── */
  const AssigneeSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="text-sm bg-muted/50 border-0"><SelectValue placeholder="Assign to…" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="unassigned">Unassigned</SelectItem>
        <SelectItem value="planner">
          <span className="flex items-center gap-2">
            <span className={cn("w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] text-white font-bold", PLANNER_COLOR)}>
              {getInitials(plannerName || "P")}
            </span>
            {plannerName || "Planner"} (Me)
          </span>
        </SelectItem>
        {allContacts.map(c => {
          const name = `${c.first_name} ${c.last_name || ""}`.trim();
          return (
            <SelectItem key={`contact:${c.id}`} value={`contact:${c.id}`}>
              <span className="flex items-center gap-2">
                <span className={cn("w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] text-white font-bold", getContactColor(c.id))}>
                  {getInitials(name)}
                </span>
                {name}
              </span>
            </SelectItem>
          );
        })}
        {eventVendors.map(v => (
          <SelectItem key={`vendor:${v.id}`} value={`vendor:${v.id}`}>
            <span className="flex items-center gap-2">
              <span className={cn("w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] text-white font-bold", VENDOR_COLOR)}>
                {getInitials(v.name)}
              </span>
              {v.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const grouped = groupTasks(sortedActive);

  return (
    <>
      {/* ── Summary Card ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-accent" /> Event To-Do List
            {active.length > 0 && (
              <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">{active.length}</span>
            )}
          </h2>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => { fetchTemplates(); setShowTemplatePicker(true); }} className="gap-1.5 text-xs">
              <FileText className="w-3.5 h-3.5" /> Apply Template
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setShowAddForm(true); setPanelOpen(true); }} className="gap-1.5 text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Task
            </Button>
          </div>
        </div>

        {active.length === 0 && completed.length === 0 && (
          <p className="text-muted-foreground text-sm py-2">No tasks yet. Add a task to get started.</p>
        )}

        {previewTasks.length > 0 && (
          <div className="space-y-2">
            {previewTasks.map(todo => <TodoRow key={todo.id} todo={todo} />)}
          </div>
        )}

        {(active.length > 3 || completed.length > 0 || overdueCount > 0) && (
          <button
            onClick={() => setPanelOpen(true)}
            className="mt-3 w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors py-1.5 px-1"
          >
            <span className="flex items-center gap-3">
              {active.length > 3 && <span>+{active.length - 3} more</span>}
              {overdueCount > 0 && <span className="text-destructive font-medium">{overdueCount} overdue</span>}
              {completed.length > 0 && <span>{completed.length} done</span>}
            </span>
            <span className="flex items-center gap-1 font-medium text-primary">View all <ArrowRight className="w-3 h-3" /></span>
          </button>
        )}
      </div>

      {/* ── Full Task Panel ── */}
      <Dialog open={panelOpen} onOpenChange={setPanelOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-accent" /> Event To-Do List
              {active.length > 0 && (
                <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">{active.length}</span>
              )}
            </DialogTitle>
          </DialogHeader>

          <div className="px-6 pb-6 space-y-4 overflow-y-auto max-h-[calc(100vh-10rem)]">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setGroupMode(groupMode === "category" ? "none" : "category")}
                  className={cn("inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border transition-all",
                    groupMode === "category" ? "border-primary bg-primary/5 text-primary font-medium" : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FolderOpen className="w-3 h-3" /> Category
                </button>
                <button
                  onClick={() => setGroupMode(groupMode === "due_date" ? "none" : "due_date")}
                  className={cn("inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border transition-all",
                    groupMode === "due_date" ? "border-primary bg-primary/5 text-primary font-medium" : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  <CalendarDays className="w-3 h-3" /> Due Date
                </button>
                <button
                  onClick={() => setGroupMode(groupMode === "priority" ? "none" : "priority")}
                  className={cn("inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border transition-all",
                    groupMode === "priority" ? "border-primary bg-primary/5 text-primary font-medium" : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  <AlertTriangle className="w-3 h-3" /> Priority
                </button>
                <button
                  onClick={() => setShowColorSettings(!showColorSettings)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5"
                >
                  Colors
                </button>
              </div>
              {!showAddForm && (
                <Button variant="ghost" size="sm" onClick={() => setShowAddForm(true)} className="gap-1.5 text-xs">
                  <Plus className="w-3.5 h-3.5" /> Add Task
                </Button>
              )}
            </div>

            {/* Color settings */}
            {showColorSettings && (
              <div className="rounded-xl border bg-card p-4 space-y-3">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wider">Contact Colors</p>
                {allContacts.map(c => {
                  const name = `${c.first_name} ${c.last_name || ""}`.trim();
                  const currentColor = getContactColor(c.id);
                  return (
                    <div key={c.id} className="flex items-center gap-3">
                      <span className={cn("w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] text-white font-semibold shadow-sm", currentColor)}>
                        {getInitials(name)}
                      </span>
                      <span className="text-sm text-foreground flex-1 font-medium">{name}</span>
                      <div className="flex gap-1.5">
                        {COLOR_OPTIONS.map(opt => (
                          <button
                            key={opt.value}
                            onClick={() => saveColors({ ...contactColors, [c.id]: opt.value })}
                            className={cn("w-5 h-5 rounded-full border-2 transition-all", opt.value, currentColor === opt.value ? "border-foreground scale-110 shadow-sm" : "border-transparent opacity-50 hover:opacity-100 hover:scale-105")}
                            title={opt.label}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add form */}
            {showAddForm && (
              <div className="rounded-xl border border-primary/20 bg-card p-4 space-y-3 shadow-sm">
                <Input
                  placeholder="What needs to be done?"
                  value={newTitle} onChange={e => setNewTitle(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleAdd()}
                  className="border-0 bg-muted/50 focus-visible:ring-1 font-medium" autoFocus
                />
                <Input
                  placeholder="Add a note (optional)"
                  value={newDescription} onChange={e => setNewDescription(e.target.value)}
                  className="border-0 bg-muted/50 focus-visible:ring-1 text-sm"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Select value={newCategory} onValueChange={setNewCategory}>
                    <SelectTrigger className="text-sm bg-muted/50 border-0"><SelectValue placeholder="Category" /></SelectTrigger>
                    <SelectContent>
                      {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={newPriority} onValueChange={setNewPriority}>
                    <SelectTrigger className="text-sm bg-muted/50 border-0"><SelectValue placeholder="Priority" /></SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input type="date" value={newDueDate} onChange={e => setNewDueDate(e.target.value)} className="bg-muted/50 border-0" />
                  <AssigneeSelect value={newAssignee} onChange={setNewAssignee} />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>Cancel</Button>
                  <Button size="sm" onClick={handleAdd} disabled={!newTitle.trim() || saving}>
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add Task"}
                  </Button>
                </div>
              </div>
            )}

            {/* Active tasks */}
            {active.length === 0 && completed.length === 0 && !showAddForm && (
              <p className="text-muted-foreground text-sm py-4 text-center">No tasks yet.</p>
            )}

            {grouped.map((group, gi) => (
              <div key={gi}>
                {group.label && (
                  <div className="flex items-center gap-2 mb-2 mt-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{group.label}</span>
                    <span className="text-[10px] text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">{group.tasks.length}</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                )}
                <div className="space-y-2">
                  {group.tasks.map(todo => <TodoRow key={todo.id} todo={todo} />)}
                </div>
              </div>
            ))}

            {/* Completed tasks */}
            {completed.length > 0 && (
              <div>
                <button
                  onClick={() => setShowCompleted(!showCompleted)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 flex items-center gap-1"
                >
                  {showCompleted ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {showCompleted ? "Hide" : "Show"} {completed.length} completed
                </button>
                {showCompleted && (
                  <div className="space-y-2">
                    {completed.map(todo => <TodoRow key={todo.id} todo={todo} isDone />)}
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Task Detail Dialog ── */}
      {detailTodo && (
        <TaskDetailDialog
          todo={detailTodo}
          open={!!detailTodo}
          onOpenChange={open => { if (!open) setDetailTodo(null); }}
          onUpdate={handleUpdateTodo}
          onDelete={id => { deleteTodo(id); setDetailTodo(null); }}
          onToggleComplete={() => { toggleComplete(detailTodo); setDetailTodo(null); }}
          getAssigneeInfo={getAssigneeInfo}
          categories={categories}
          allContacts={allContacts}
          eventVendors={eventVendors}
          plannerName={plannerName}
          getContactColor={getContactColor}
          orgId={orgId}
        />
      )}

      {/* ── Template Picker Dialog ── */}
      <Dialog open={showTemplatePicker} onOpenChange={setShowTemplatePicker}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Apply Task Template</DialogTitle>
          </DialogHeader>
          {templates.length === 0 ? (
            <div className="py-6 text-center">
              <FileText className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No templates yet. Create one in Settings → Task Templates.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {templates.map(t => (
                <button
                  key={t.id}
                  onClick={() => selectTemplate(t.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-lg border border-border bg-card hover:border-primary/30 hover:bg-primary/5 transition-all text-left"
                >
                  <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium text-foreground">{t.name}</span>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Template Mapping Dialog ── */}
      <Dialog open={showTemplateMapping} onOpenChange={setShowTemplateMapping}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">Assign Template Roles</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground -mt-2">Map each role in the template to a real person on this event.</p>
          <div className="space-y-4 mt-2">
            {[...new Set(templateItems.map(i => i.assignee_label))].map(label => (
              <div key={label} className="flex items-center gap-3">
                <span className="text-sm font-medium text-foreground min-w-[100px] shrink-0">👤 {label}</span>
                <Select value={roleMapping[label] || ""} onValueChange={v => setRoleMapping(prev => ({ ...prev, [label]: v }))}>
                  <SelectTrigger className="text-sm flex-1"><SelectValue placeholder="Assign to…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planner">{plannerName || "Planner"} (Me)</SelectItem>
                    {allContacts.map(c => (
                      <SelectItem key={`contact:${c.id}`} value={`contact:${c.id}`}>
                        {c.first_name} {c.last_name || ""}
                      </SelectItem>
                    ))}
                    {eventVendors.map(v => (
                      <SelectItem key={`vendor:${v.id}`} value={`vendor:${v.id}`}>
                        {v.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border bg-muted/30 p-3">
            <p className="text-xs font-medium text-foreground mb-2">Tasks to be created ({templateItems.length})</p>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {templateItems.map(item => {
                const eventDate = eventStartDate ? startOfDay(new Date(eventStartDate + "T00:00:00")) : null;
                const today = startOfDay(new Date());
                const useCreationDate = item.relative_to === "creation_date";
                const refDate = useCreationDate ? today : eventDate;
                const refLabel = useCreationDate ? "creation" : "event";
                let dueDateLabel: string;
                if (item.days_before_event === -1) {
                  dueDateLabel = "Due immediately";
                } else if (item.days_before_event <= -1000) {
                  const daysAfter = -(item.days_before_event + 1000);
                  if (refDate) {
                    const computed = addDays(refDate, daysAfter);
                    dueDateLabel = format(computed, "MMM d, yyyy");
                  } else {
                    dueDateLabel = `${daysAfter} day${daysAfter !== 1 ? "s" : ""} after ${refLabel}`;
                  }
                } else if (refDate) {
                  const computed = subDays(refDate, item.days_before_event);
                  dueDateLabel = isBefore(computed, today) ? "Due today (adjusted)" : format(computed, "MMM d, yyyy");
                } else {
                  dueDateLabel = "Due today (no event date)";
                }
                return (
                  <div key={item.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-foreground truncate mr-2">{item.title}</span>
                    <span className="text-muted-foreground shrink-0">{dueDateLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" size="sm" onClick={() => setShowTemplateMapping(false)}>Cancel</Button>
            <Button size="sm" onClick={applyTemplate} disabled={applyingSaving}>
              {applyingSaving ? "Applying…" : `Apply ${templateItems.length} Tasks`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default EventTodosSection;
