import { useEffect, useState, useCallback, useMemo } from "react";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { useTodoLists } from "@/hooks/useTodoLists";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, Loader2, CalendarIcon, CheckCircle2, Circle, Clock, XCircle,
  AlertTriangle, Send, Trash2, User, MessageSquare, Flag, UserCircle, Link2,
  Mail, Phone, MessageCircle, Copy, Split, List,
} from "lucide-react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { copyAndOpenMailto } from "@/lib/clipboard-email";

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
  action_type?: string;
  action_subject?: string;
  action_body?: string;
  action_recipient?: string;
  batch_count?: number;
  parent_todo_id?: string | null;
  flow_step_id?: string | null;
}

interface TodoNote {
  id: string;
  todo_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface ClientOption { id: string; first_name: string; last_name: string; }
interface StaffOption { user_id: string; name: string; }

const PRIORITIES = [
  { value: "low", label: "Low", color: "bg-muted/60 text-muted-foreground border-border" },
  { value: "medium", label: "Medium", color: "bg-blue-500/10 text-blue-600 border-blue-200" },
  { value: "high", label: "High", color: "bg-orange-500/10 text-orange-600 border-orange-200" },
  { value: "urgent", label: "Urgent", color: "bg-destructive/10 text-destructive border-destructive/20" },
];

const STATUSES = [
  { value: "open", label: "Open", icon: Circle, color: "bg-muted/60 text-muted-foreground" },
  { value: "in_progress", label: "In Progress", icon: Clock, color: "bg-blue-500/10 text-blue-600" },
  { value: "done", label: "Done", icon: CheckCircle2, color: "bg-emerald-500/10 text-emerald-600" },
  { value: "cancelled", label: "Cancelled", icon: XCircle, color: "bg-muted/60 text-muted-foreground" },
];

const AdminTodoDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addons } = useOrgAddons();
  const { user } = useAuth();

  const [todo, setTodo] = useState<Todo | null>(null);
  const [notes, setNotes] = useState<TodoNote[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffOption[]>([]);
  const [profileMap, setProfileMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [exploding, setExploding] = useState(false);

  // Editable fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [status, setStatus] = useState("open");
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [assignedTo, setAssignedTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [completionNotes, setCompletionNotes] = useState("");
  const [listId, setListId] = useState("");
  const { lists } = useTodoLists();

  const fetchTodo = useCallback(async () => {
    if (!id) return;
    const { data } = await (supabase.from("todos" as any).select("*").eq("id", id).limit(1) as any);
    if (!data || data.length === 0) { navigate("/admin/todos"); return; }
    const t = data[0] as Todo;
    setTodo(t);
    setTitle(t.title);
    setDescription(t.description || "");
    setPriority(t.priority);
    setStatus(t.status);
    setDueDate(t.due_date ? new Date(t.due_date + "T00:00:00") : null);
    setAssignedTo(t.assigned_to || "");
    setClientId(t.client_id || "");
    setCompletionNotes(t.completion_notes || "");
    setListId((t as any).list_id || "");
  }, [id, navigate]);

  const fetchNotes = useCallback(async () => {
    if (!id) return;
    const { data } = await (supabase.from("todo_notes" as any).select("*").eq("todo_id", id).order("created_at", { ascending: true }) as any);
    setNotes((data as TodoNote[]) || []);
  }, [id]);

  const fetchSupport = useCallback(async () => {
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    const [{ data: clientData }, { data: orgRoles }] = await Promise.all([
      supabase.from("clients").select("id, first_name, last_name").order("first_name").limit(10000),
      orgId
        ? supabase.from("user_roles").select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"] as any[])
        : Promise.resolve({ data: [] }),
    ]);
    setClients((clientData as ClientOption[]) || []);
    const orgUserIds = [...new Set((orgRoles || []).map((r: any) => r.user_id))];
    if (orgUserIds.length > 0) {
      const { data: profileData } = await supabase.from("profiles").select("id, full_name, first_name, last_name").in("id", orgUserIds);
      const staff: StaffOption[] = [];
      const pMap: Record<string, string> = {};
      (profileData || []).forEach((p: any) => {
        const name = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown";
        staff.push({ user_id: p.id, name });
        pMap[p.id] = name;
      });
      setStaffMembers(staff);
      setProfileMap(pMap);
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchTodo(), fetchNotes(), fetchSupport()]).then(() => setLoading(false));
  }, [fetchTodo, fetchNotes, fetchSupport]);

  const handleSave = async () => {
    if (!title.trim() || !todo) return;
    setSaving(true);
    const payload: any = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      status,
      due_date: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
      assigned_to: assignedTo || null,
      client_id: clientId || null,
      completion_notes: completionNotes.trim() || null,
      completed_at: status === "done" && todo.status !== "done" ? new Date().toISOString() : (status === "done" ? todo.completed_at : null),
      list_id: listId || null,
    };

    const { error } = await (supabase.from("todos" as any) as any).update(payload).eq("id", todo.id);
    if (error) { toast.error("Failed to save"); setSaving(false); return; }

    if (status === "done" && todo.status !== "done" && clientId && user) {
      await supabase.from("client_comments").insert({
        client_id: clientId,
        user_id: user.id,
        comm_type: "other" as any,
        subject: `Task Completed: ${title}`,
        content: completionNotes.trim() || `Task "${title}" was completed.`,
      } as any);
    }

    toast.success("Task saved");
    setSaving(false);
    fetchTodo();
  };

  const handleDelete = async () => {
    if (!todo) return;
    if (!confirm("Delete this task permanently?")) return;
    setDeleting(true);
    await (supabase.from("todos" as any) as any).delete().eq("id", todo.id);
    toast.success("Task deleted");
    navigate("/admin/todos");
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !id || !user) return;
    setAddingNote(true);
    const { error } = await (supabase.from("todo_notes" as any) as any).insert({
      todo_id: id,
      user_id: user.id,
      content: newNote.trim(),
    });
    if (error) { toast.error("Failed to add note"); setAddingNote(false); return; }
    setNewNote("");
    setAddingNote(false);
    fetchNotes();
  };

  const handleQuickStatus = async (newStatus: string) => {
    if (!todo) return;
    setStatus(newStatus);
    const payload: any = {
      status: newStatus,
      completed_at: newStatus === "done" ? new Date().toISOString() : null,
    };
    await (supabase.from("todos" as any) as any).update(payload).eq("id", todo.id);
    toast.success(`Marked as ${STATUSES.find(s => s.value === newStatus)?.label}`);
    fetchTodo();
  };

  const handleExplode = async () => {
    if (!todo || !todo.flow_step_id) return;
    setExploding(true);
    try {
      // Find all enrollments linked to this batch todo via flow_step_runs
      const { data: stepRuns } = await (supabase.from("flow_step_runs" as any).select("enrollment_id").eq("created_todo_id", todo.id) as any);
      if (!stepRuns || stepRuns.length === 0) {
        toast.error("No linked contacts found to explode");
        setExploding(false);
        return;
      }

      const enrollmentIds = stepRuns.map((r: any) => r.enrollment_id);
      const { data: enrollments } = await (supabase.from("flow_enrollments" as any).select("entity_id").in("id", enrollmentIds) as any);
      if (!enrollments || enrollments.length === 0) {
        toast.error("No linked contacts found");
        setExploding(false);
        return;
      }

      const contactIds = [...new Set(enrollments.map((e: any) => e.entity_id))] as string[];
      const { data: contactData } = await supabase.from("clients").select("id, first_name, last_name, email, phone").in("id", contactIds);

      // Create individual todos for each contact
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      for (const contact of (contactData || [])) {
        const tokenReplace = (text: string) =>
          text
            .replace(/\{\{first_name\}\}/g, contact.first_name || "")
            .replace(/\{\{last_name\}\}/g, contact.last_name || "")
            .replace(/\{\{email\}\}/g, contact.email || "")
            .replace(/\{\{full_name\}\}/g, `${contact.first_name || ""} ${contact.last_name || ""}`.trim());

        const childTitle = tokenReplace(todo.action_subject || todo.title || "Task");
        const childBody = todo.action_body ? tokenReplace(todo.action_body) : todo.description ? tokenReplace(todo.description) : null;

        await (supabase.from("todos" as any) as any).insert({
          title: todo.action_type && todo.action_type !== "todo"
            ? `${todo.action_type === "email" ? "Email" : todo.action_type === "sms" ? "Message" : todo.action_type === "phone" ? "Call" : "Task"}: ${childTitle}`
            : childTitle,
          description: childBody,
          org_id: orgId,
          created_by: user?.id,
          client_id: contact.id,
          source: "flow",
          flow_step_id: todo.flow_step_id,
          priority: todo.priority,
          status: "open",
          parent_todo_id: todo.id,
          action_type: todo.action_type || "todo",
          action_subject: todo.action_subject ? tokenReplace(todo.action_subject) : null,
          action_body: childBody,
          action_recipient: todo.action_type === "email" ? contact.email : (todo.action_type === "sms" || todo.action_type === "phone") ? contact.phone : null,
        });
      }

      // Mark parent as done
      await (supabase.from("todos" as any) as any).update({ status: "done", completed_at: new Date().toISOString(), completion_notes: `Exploded into ${contactData?.length || 0} individual tasks` }).eq("id", todo.id);

      toast.success(`Created ${contactData?.length || 0} individual tasks`);
      navigate("/admin/todos");
    } catch (e: any) {
      toast.error("Failed to explode: " + e.message);
    }
    setExploding(false);
  };

  const getClientName = (cid: string | null) => {
    if (!cid) return null;
    const c = clients.find(c => c.id === cid);
    return c ? `${c.first_name} ${c.last_name}` : null;
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );
  if (!todo) return null;

  const isOverdue = todo.due_date && todo.status !== "done" && todo.status !== "cancelled" && new Date(todo.due_date + "T23:59:59") < new Date();
  const statusInfo = STATUSES.find(s => s.value === status) || STATUSES[0];
  const priorityInfo = PRIORITIES.find(p => p.value === priority) || PRIORITIES[1];
  const StatusIcon = statusInfo.icon;
  const assignedName = assignedTo ? profileMap[assignedTo] : null;
  const linkedClientName = getClientName(clientId);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={title || "Task"}
        backTo="/admin/todos"
        backLabel="Tasks"
      />

      <div className="flex gap-6 items-start">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-4">

          {/* Task Identity Card */}
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <div className="flex items-start gap-3">
              {/* Status icon */}
              <button
                onClick={() => handleQuickStatus(status === "done" ? "open" : "done")}
                className={cn("w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-1.5 transition-all border-2", 
                  status === "done" ? "bg-emerald-500 border-emerald-500 text-white" : "border-border hover:border-emerald-500"
                )}
                title={status === "done" ? "Reopen" : "Mark complete"}
              >
                {status === "done" && <CheckCircle2 className="w-3.5 h-3.5" />}
              </button>

              <div className="flex-1 min-w-0 space-y-1">
                <input
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Task title…"
                  className={cn(
                    "w-full text-xl font-semibold bg-transparent border-none outline-none focus:ring-0 placeholder:text-muted-foreground/40",
                    status === "done" && "line-through text-muted-foreground"
                  )}
                />
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Add a description…"
                  rows={2}
                  className="w-full text-sm text-muted-foreground bg-transparent border-none outline-none focus:ring-0 placeholder:text-muted-foreground/30 resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* Status / Priority chips */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
              {/* Status select */}
              <Select value={status} onValueChange={v => setStatus(v)}>
                <SelectTrigger className="h-7 w-auto text-xs border-dashed gap-1.5 px-2.5 rounded-full">
                  <StatusIcon className="w-3 h-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => {
                    const Icon = s.icon;
                    return (
                      <SelectItem key={s.value} value={s.value}>
                        <div className="flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5" />
                          {s.label}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>

              {/* Priority select */}
              <Select value={priority} onValueChange={v => setPriority(v)}>
                <SelectTrigger className={cn("h-7 w-auto text-xs border gap-1.5 px-2.5 rounded-full", priorityInfo.color)}>
                  <Flag className="w-3 h-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map(p => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Due date */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn(
                    "h-7 text-xs gap-1.5 px-2.5 rounded-full border-dashed font-normal",
                    isOverdue && "border-destructive/60 text-destructive bg-destructive/5",
                    !dueDate && "text-muted-foreground"
                  )}>
                    <CalendarIcon className="w-3 h-3" />
                    {dueDate ? format(dueDate, "MMM d, yyyy") : "Due date"}
                    {isOverdue && <AlertTriangle className="w-3 h-3" />}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={dueDate || undefined} onSelect={(d) => setDueDate(d || null)} initialFocus className="p-3 pointer-events-auto" />
                  {dueDate && (
                    <div className="px-3 pb-3">
                      <button onClick={() => setDueDate(null)} className="text-xs text-muted-foreground hover:text-destructive transition-colors w-full text-center">
                        Clear date
                      </button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              {/* Assigned to */}
              <Select value={assignedTo || "__none__"} onValueChange={v => setAssignedTo(v === "__none__" ? "" : v)}>
                <SelectTrigger className="h-7 w-auto text-xs border-dashed gap-1.5 px-2.5 rounded-full">
                  <UserCircle className="w-3 h-3" />
                  <SelectValue placeholder="Assign" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Unassigned</SelectItem>
                  {staffMembers.map(s => <SelectItem key={s.user_id} value={s.user_id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>

              {/* Linked contact – searchable combobox */}
              {(() => {
                const selectedClient = clients.find(c => c.id === clientId);
                const contactLabel = selectedClient
                  ? `${selectedClient.first_name} ${selectedClient.last_name || ""}`.trim()
                  : "No contact";
                return (
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7 text-xs border-dashed gap-1.5 px-2.5 rounded-full font-normal">
                        <Link2 className="w-3 h-3" />
                        {contactLabel}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-0" align="start">
                      <Command>
                        <CommandInput placeholder="Search contacts…" />
                        <CommandList>
                          <CommandEmpty>No contacts found.</CommandEmpty>
                          <CommandGroup>
                            <CommandItem
                              value="__none__"
                              onSelect={() => setClientId("")}
                            >
                              <span className={cn("text-sm", !clientId && "font-semibold")}>No contact</span>
                            </CommandItem>
                            {clients.map(c => {
                              const name = `${c.first_name} ${c.last_name || ""}`.trim();
                              return (
                                <CommandItem
                                  key={c.id}
                                  value={name}
                                  onSelect={() => setClientId(c.id)}
                                >
                                  <span className={cn("text-sm", clientId === c.id && "font-semibold")}>{name}</span>
                                </CommandItem>
                              );
                            })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                );
              })()}

              {clientId && (
                <Link to={`/admin/clients/${clientId}`} className="text-xs text-primary hover:underline">
                  View →
                </Link>
              )}

              {/* List selector */}
              <Select value={listId || "__none__"} onValueChange={v => setListId(v === "__none__" ? "" : v)}>
                <SelectTrigger className="h-7 w-auto text-xs border-dashed gap-1.5 px-2.5 rounded-full">
                  <List className="w-3 h-3" />
                  <SelectValue placeholder="No list" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No List</SelectItem>
                  {lists.filter(l => l.system_key !== "event_todos").map(l => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Action buttons for flow-generated tasks */}
            {todo.action_type && todo.action_type !== "todo" && status !== "done" && (
              <div className="pt-3 border-t border-border space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Quick Action</p>
                {todo.action_type === "email" && (
                  <>
                    {/* Single compose for individual todos */}
                    {(!todo.batch_count || todo.batch_count <= 1) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={async () => {
                          await copyAndOpenMailto({
                            to: todo.action_recipient || undefined,
                            subject: todo.action_subject || "",
                            htmlBody: todo.action_body || "",
                          });
                          toast.success("Email content copied — paste into your email client");
                        }}
                      >
                        <Mail className="w-4 h-4" />
                        Compose Email
                      </Button>
                    )}
                    {/* Group email for batch todos */}
                    {todo.batch_count && todo.batch_count > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={async () => {
                          try {
                            // Fetch all enrolled contacts' emails via step runs
                            const { data: stepRuns } = await (supabase.from("flow_step_runs" as any).select("enrollment_id").eq("created_todo_id", todo.id) as any);
                            if (!stepRuns || stepRuns.length === 0) {
                              toast.error("No linked contacts found");
                              return;
                            }
                            const enrollmentIds = stepRuns.map((r: any) => r.enrollment_id);
                            const { data: enrollments } = await (supabase.from("flow_enrollments" as any).select("entity_id").in("id", enrollmentIds) as any);
                            if (!enrollments || enrollments.length === 0) {
                              toast.error("No linked contacts found");
                              return;
                            }
                            const contactIds = [...new Set(enrollments.map((e: any) => e.entity_id))] as string[];
                            const { data: contacts } = await supabase.from("clients").select("email").in("id", contactIds);
                            const emails = (contacts || []).map((c: any) => c.email).filter(Boolean);
                            if (emails.length === 0) {
                              toast.error("No email addresses found for linked contacts");
                              return;
                            }
                            await copyAndOpenMailto({
                              bcc: emails,
                              subject: todo.action_subject || "",
                              htmlBody: todo.action_body || "",
                            });
                            toast.success(`Email content copied — ${emails.length} recipients in BCC`);
                          } catch (e: any) {
                            toast.error("Failed to load contacts: " + e.message);
                          }
                        }}
                      >
                        <Mail className="w-4 h-4" />
                        Group Email ({todo.batch_count} contacts)
                      </Button>
                    )}
                  </>
                )}
                {todo.action_type === "sms" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={async () => {
                      if (addons.communication_hub && todo.action_recipient && todo.action_body) {
                        try {
                          const { data, error } = await supabase.functions.invoke("send-sms", {
                            body: { to: todo.action_recipient, body: todo.action_body },
                          });
                          if (error) throw error;
                          if (data?.error) throw new Error(data.error);
                          toast.success("Message sent via Twilio!");
                        } catch (e: any) {
                          toast.error(e.message || "Failed to send message");
                        }
                      } else {
                        try {
                          await navigator.clipboard.writeText(todo.action_body || "");
                          toast.success("Message copied to clipboard");
                        } catch { toast.error("Failed to copy"); }
                        if (todo.action_recipient) {
                          window.open(`sms:${todo.action_recipient}`, "_blank");
                        }
                      }
                    }}
                  >
                    <MessageCircle className="w-4 h-4" />
                    {addons.communication_hub ? "Send Message" : "Copy & Open Messages"}
                  </Button>
                )}
                {todo.action_type === "phone" && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={() => {
                      if (todo.action_recipient) {
                        window.open(`tel:${todo.action_recipient}`, "_blank");
                      } else {
                        toast.error("No phone number on file");
                      }
                    }}
                  >
                    <Phone className="w-4 h-4" />
                    Call {todo.action_recipient || "Contact"}
                  </Button>
                )}
              </div>
            )}

            {/* Batch explode option */}
            {todo.batch_count && todo.batch_count > 1 && status !== "done" && status !== "cancelled" && (
              <div className="pt-3 border-t border-border space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {todo.batch_count} contacts
                  </Badge>
                  <p className="text-xs text-muted-foreground">This is a batch task covering multiple contacts</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={handleExplode}
                  disabled={exploding}
                >
                  {exploding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Split className="w-4 h-4" />}
                  Explode into {todo.batch_count} individual tasks
                </Button>
              </div>
            )}

            {/* Completion notes (when done) */}
            {(status === "done") && (
              <div className="pt-3 border-t border-border space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Completion notes</p>
                <textarea
                  value={completionNotes}
                  onChange={e => setCompletionNotes(e.target.value)}
                  placeholder="Notes about how this was completed…"
                  rows={2}
                  className="w-full text-sm text-foreground bg-transparent border-none outline-none focus:ring-0 placeholder:text-muted-foreground/30 resize-none"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <p className="text-xs text-muted-foreground">
                Created {format(new Date(todo.created_at), "MMM d, yyyy")}
                {todo.created_by && profileMap[todo.created_by] ? ` · ${profileMap[todo.created_by]}` : ""}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="h-7 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 gap-1.5 px-2.5"
                >
                  {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                  Delete
                </Button>
                <Button onClick={handleSave} disabled={saving} size="sm" className="h-7 text-xs px-3">
                  {saving && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
                  Save
                </Button>
              </div>
            </div>
          </div>

          {/* Notes / Activity */}
          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center">
                <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">Notes</p>
                <p className="text-xs text-muted-foreground">{notes.length} note{notes.length !== 1 ? "s" : ""}</p>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {notes.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">No notes yet.</p>
              ) : (
                <div className="space-y-4">
                  {notes.map(note => (
                    <div key={note.id} className="flex gap-3">
                      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-3.5 h-3.5 text-muted-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-foreground">
                            {profileMap[note.user_id] || "Team Member"}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {formatDistanceToNow(new Date(note.created_at), { addSuffix: true })}
                          </span>
                        </div>
                        <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{note.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Add note */}
              <div className="flex gap-2 pt-2 border-t border-border">
                <Textarea
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Write a note…"
                  rows={2}
                  className="resize-none flex-1 text-sm"
                  onKeyDown={e => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleAddNote();
                  }}
                />
                <Button
                  size="sm"
                  onClick={handleAddNote}
                  disabled={addingNote || !newNote.trim()}
                  className="self-end"
                >
                  {addingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar — quick actions */}
        <div className="w-56 shrink-0 space-y-4 hidden lg:block">
          {/* Quick complete */}
          {todo.status !== "done" ? (
            <Button
              onClick={() => handleQuickStatus("done")}
              className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
              size="sm"
            >
              <CheckCircle2 className="w-4 h-4" /> Mark Complete
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => handleQuickStatus("open")}
              className="w-full gap-2"
              size="sm"
            >
              <Circle className="w-4 h-4" /> Reopen Task
            </Button>
          )}

          {/* Summary card */}
          <div className="rounded-xl border bg-card p-4 space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Details</p>

            <div className="space-y-2.5">
              {/* Status */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Status</span>
                <Badge variant="outline" className={cn("text-xs gap-1", statusInfo.color)}>
                  <StatusIcon className="w-3 h-3" />
                  {statusInfo.label}
                </Badge>
              </div>

              {/* Priority */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Priority</span>
                <Badge variant="outline" className={cn("text-xs", priorityInfo.color)}>
                  {priorityInfo.label}
                </Badge>
              </div>

              {/* Due date */}
              {dueDate && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Due</span>
                  <span className={cn("text-xs font-medium", isOverdue ? "text-destructive" : "text-foreground")}>
                    {format(dueDate, "MMM d")}
                    {isOverdue && " · overdue"}
                  </span>
                </div>
              )}

              {/* Assigned */}
              {assignedName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Assigned</span>
                  <span className="text-xs font-medium text-foreground truncate">{assignedName}</span>
                </div>
              )}

              {/* Linked contact */}
              {linkedClientName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Contact</span>
                  <Link to={`/admin/clients/${clientId}`} className="text-xs font-medium text-primary hover:underline truncate">
                    {linkedClientName}
                  </Link>
                </div>
              )}

              {/* Completed */}
              {todo.completed_at && (
                <div className="pt-2 border-t border-border">
                  <span className="text-xs text-muted-foreground block">Completed</span>
                  <span className="text-xs font-medium text-emerald-600">
                    {format(new Date(todo.completed_at), "MMM d, yyyy")}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminTodoDetail;
