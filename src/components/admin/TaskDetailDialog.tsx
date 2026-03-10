import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CheckCircle2, Trash2, Pencil, MessageSquarePlus, Save, X,
  AlertTriangle, CalendarDays, Tag, User, Loader2,
} from "lucide-react";
import { format } from "date-fns";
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
import { type EventTodo, type ContactOption, type VendorOption, PRIORITIES, getInitials } from "./EventTodosSection";

interface TodoNote {
  id: string;
  content: string;
  user_id: string;
  created_at: string;
  profile_name?: string;
}

interface TaskDetailDialogProps {
  todo: EventTodo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (id: string, updates: Partial<EventTodo>) => Promise<void>;
  onDelete: (id: string) => void;
  onToggleComplete: () => void;
  getAssigneeInfo: (todo: EventTodo) => { name: string; initials: string; colorClass: string } | null;
  categories: string[];
  allContacts: ContactOption[];
  eventVendors: VendorOption[];
  plannerName?: string;
  getContactColor: (id: string) => string;
  orgId: string | null;
}

const PLANNER_COLOR = "bg-primary";
const VENDOR_COLOR = "bg-orange-500";

const TaskDetailDialog = ({
  todo, open, onOpenChange, onUpdate, onDelete, onToggleComplete,
  getAssigneeInfo, categories, allContacts, eventVendors, plannerName,
  getContactColor, orgId,
}: TaskDetailDialogProps) => {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState<TodoNote[]>([]);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(true);

  // Edit form
  const [editTitle, setEditTitle] = useState(todo.title);
  const [editDescription, setEditDescription] = useState(todo.description || "");
  const [editPriority, setEditPriority] = useState(todo.priority);
  const [editDueDate, setEditDueDate] = useState(todo.due_date || "");
  const [editCategory, setEditCategory] = useState(todo.category || "General");
  const [editAssignee, setEditAssignee] = useState(() => {
    if (todo.assigned_type === "planner") return "planner";
    if (todo.assigned_type === "vendor" && todo.assigned_vendor_id) return `vendor:${todo.assigned_vendor_id}`;
    if (todo.assigned_client_id) return `contact:${todo.assigned_client_id}`;
    return "unassigned";
  });

  // Reset edit state when todo changes
  useEffect(() => {
    setEditTitle(todo.title);
    setEditDescription(todo.description || "");
    setEditPriority(todo.priority);
    setEditDueDate(todo.due_date || "");
    setEditCategory(todo.category || "General");
    if (todo.assigned_type === "planner") setEditAssignee("planner");
    else if (todo.assigned_type === "vendor" && todo.assigned_vendor_id) setEditAssignee(`vendor:${todo.assigned_vendor_id}`);
    else if (todo.assigned_client_id) setEditAssignee(`contact:${todo.assigned_client_id}`);
    else setEditAssignee("unassigned");
    setEditing(false);
  }, [todo.id]);

  // Fetch notes
  const fetchNotes = async () => {
    setLoadingNotes(true);
    const { data } = await (supabase.from("event_todo_notes" as any) as any)
      .select("*")
      .eq("todo_id", todo.id)
      .order("created_at", { ascending: true });

    const noteItems = (data || []) as TodoNote[];
    // Fetch profile names
    const userIds = [...new Set(noteItems.map(n => n.user_id))];
    if (userIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("id, full_name, first_name, last_name").in("id", userIds);
      const profileMap: Record<string, string> = {};
      (profiles || []).forEach((p: any) => {
        profileMap[p.id] = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown";
      });
      noteItems.forEach(n => { n.profile_name = profileMap[n.user_id] || "Unknown"; });
    }
    setNotes(noteItems);
    setLoadingNotes(false);
  };

  useEffect(() => { if (open) fetchNotes(); }, [open, todo.id]);

  // Realtime notes
  useEffect(() => {
    if (!open) return;
    const channel = supabase
      .channel(`todo-detail-notes-${todo.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "event_todo_notes", filter: `todo_id=eq.${todo.id}` }, () => {
        fetchNotes();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [open, todo.id]);

  const handleSave = async () => {
    const updates: any = {
      title: editTitle.trim(),
      description: editDescription.trim() || null,
      priority: editPriority,
      due_date: editDueDate || null,
      category: editCategory,
    };

    if (editAssignee === "planner") {
      updates.assigned_type = "planner";
      updates.assigned_client_id = null;
      updates.assigned_vendor_id = null;
    } else if (editAssignee.startsWith("contact:")) {
      updates.assigned_type = "contact";
      updates.assigned_client_id = editAssignee.replace("contact:", "");
      updates.assigned_vendor_id = null;
    } else if (editAssignee.startsWith("vendor:")) {
      updates.assigned_type = "vendor";
      updates.assigned_vendor_id = editAssignee.replace("vendor:", "");
      updates.assigned_client_id = null;
    } else {
      updates.assigned_type = "contact";
      updates.assigned_client_id = null;
      updates.assigned_vendor_id = null;
    }

    await onUpdate(todo.id, updates);
    setEditing(false);
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !user || !orgId) return;
    setAddingNote(true);
    const { error } = await (supabase.from("event_todo_notes" as any) as any).insert({
      todo_id: todo.id,
      org_id: orgId,
      user_id: user.id,
      content: newNote.trim(),
    });
    setAddingNote(false);
    if (error) { toast.error("Failed to add note"); return; }
    setNewNote("");
    fetchNotes();
  };

  const assigneeInfo = getAssigneeInfo(todo);
  const isOverdue = todo.status !== "done" && todo.due_date && new Date(todo.due_date + "T23:59:59") < new Date();
  const isDone = todo.status === "done";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2 text-base">
            {isDone ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : null}
            Task Details
          </DialogTitle>
        </DialogHeader>

        <div className="px-6 pb-6 space-y-5 overflow-y-auto max-h-[calc(100vh-10rem)]">
          {/* ── View Mode ── */}
          {!editing ? (
            <div className="space-y-4">
              {/* Title + actions */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <h3 className={cn("text-lg font-semibold", isDone && "line-through text-muted-foreground")}>{todo.title}</h3>
                  {todo.description && <p className="text-sm text-muted-foreground mt-1">{todo.description}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditing(true)} title="Edit">
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => onDelete(todo.id)} title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Meta pills */}
              <div className="flex flex-wrap gap-2">
                {todo.category && todo.category !== "General" && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium bg-muted rounded-lg px-2.5 py-1.5">
                    <Tag className="w-3 h-3" /> {todo.category}
                  </span>
                )}
                <span className={cn("inline-flex items-center gap-1 text-xs font-medium rounded-lg px-2.5 py-1.5",
                  todo.priority === "urgent" ? "bg-destructive/10 text-destructive" :
                  todo.priority === "high" ? "bg-orange-500/10 text-orange-600" :
                  todo.priority === "medium" ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"
                )}>
                  {todo.priority.charAt(0).toUpperCase() + todo.priority.slice(1)}
                </span>
                {todo.due_date && (
                  <span className={cn("inline-flex items-center gap-1 text-xs font-medium rounded-lg px-2.5 py-1.5",
                    isOverdue ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
                  )}>
                    <CalendarDays className="w-3 h-3" />
                    {isOverdue && <AlertTriangle className="w-3 h-3" />}
                    {format(new Date(todo.due_date + "T00:00:00"), "MMM d, yyyy")}
                  </span>
                )}
                {assigneeInfo && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-muted rounded-lg px-2.5 py-1.5">
                    <span className={cn("w-5 h-5 rounded-full inline-flex items-center justify-center text-[9px] text-white font-semibold", assigneeInfo.colorClass)}>
                      {assigneeInfo.initials}
                    </span>
                    {assigneeInfo.name}
                  </span>
                )}
              </div>

              {/* Complete / Reopen */}
              <Button
                variant={isDone ? "outline" : "default"}
                size="sm"
                onClick={onToggleComplete}
                className="gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isDone ? "Reopen Task" : "Mark Complete"}
              </Button>
            </div>
          ) : (
            /* ── Edit Mode ── */
            <div className="space-y-3">
              <Input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="Task title" className="font-medium" />
              <Textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} placeholder="Description (optional)" rows={2} className="text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <Select value={editCategory} onValueChange={setEditCategory}>
                  <SelectTrigger className="text-sm"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={editPriority} onValueChange={setEditPriority}>
                  <SelectTrigger className="text-sm"><SelectValue placeholder="Priority" /></SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input type="date" value={editDueDate} onChange={e => setEditDueDate(e.target.value)} />
                <Select value={editAssignee} onValueChange={setEditAssignee}>
                  <SelectTrigger className="text-sm"><SelectValue placeholder="Assign to…" /></SelectTrigger>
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
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  <X className="w-3.5 h-3.5 mr-1" /> Cancel
                </Button>
                <Button size="sm" onClick={handleSave} disabled={!editTitle.trim()}>
                  <Save className="w-3.5 h-3.5 mr-1" /> Save
                </Button>
              </div>
            </div>
          )}

          {/* ── Notes Section ── */}
          <div className="border-t pt-4 space-y-3">
            <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-accent" />
              Notes
              {notes.length > 0 && (
                <span className="text-[10px] text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">{notes.length}</span>
              )}
            </h4>

            {loadingNotes ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 className="w-3 h-3 animate-spin" /> Loading notes…
              </div>
            ) : notes.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notes yet.</p>
            ) : (
              <div className="space-y-2">
                {notes.map(note => (
                  <div key={note.id} className="rounded-lg bg-muted/50 border px-3 py-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-foreground">{note.profile_name}</span>
                      <span className="text-[10px] text-muted-foreground">{format(new Date(note.created_at), "MMM d, h:mm a")}</span>
                    </div>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{note.content}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Add note form */}
            <div className="flex gap-2">
              <Textarea
                placeholder="Add a note…"
                value={newNote}
                onChange={e => setNewNote(e.target.value)}
                rows={2}
                className="text-sm flex-1 min-h-[60px]"
                onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleAddNote(); }}
              />
              <Button
                size="sm"
                onClick={handleAddNote}
                disabled={!newNote.trim() || addingNote}
                className="self-end"
              >
                {addingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TaskDetailDialog;
