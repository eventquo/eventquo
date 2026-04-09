import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { CalendarIcon, Loader2, User, Link2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ClientOption { id: string; first_name: string; last_name: string; }
interface StaffOption { user_id: string; name: string; }

interface NewTaskSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listId: string | null;
  clients: ClientOption[];
  staffMembers: StaffOption[];
  onCreated: () => void;
}

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const NewTaskSheet = ({ open, onOpenChange, listId, clients, staffMembers, onCreated }: NewTaskSheetProps) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [assignedTo, setAssignedTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [creating, setCreating] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [clientPickerOpen, setClientPickerOpen] = useState(false);

  // Reset form when opened
  useEffect(() => {
    if (open) {
      setTitle("");
      setDescription("");
      setPriority("medium");
      setDueDate(null);
      setAssignedTo("");
      setClientId("");
      setClientSearch("");
    }
  }, [open]);

  const handleCreate = async () => {
    if (!title.trim() || !user || !orgId) return;
    setCreating(true);
    const { error } = await (supabase.from("todos" as any) as any).insert({
      title: title.trim(),
      description: description.trim() || null,
      priority,
      status: "open",
      due_date: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
      assigned_to: assignedTo || null,
      client_id: clientId || null,
      created_by: user.id,
      org_id: orgId,
      list_id: listId,
    });
    setCreating(false);
    if (error) { toast.error("Failed to create task"); return; }
    toast.success("Task created");
    onOpenChange(false);
    onCreated();
  };

  const selectedClient = clients.find(c => c.id === clientId);
  const filteredClients = clients.filter(c => {
    if (!clientSearch) return true;
    const name = `${c.first_name} ${c.last_name}`.toLowerCase();
    return name.includes(clientSearch.toLowerCase());
  }).slice(0, 20);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New Task</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 mt-6">
          {/* Title */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Title</label>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Task title…"
              autoFocus
              onKeyDown={e => { if (e.key === "Enter" && title.trim()) handleCreate(); }}
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Description</label>
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Optional details…"
              rows={3}
            />
          </div>

          {/* Priority */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Priority</label>
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map(p => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Due Date */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Due Date</label>
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dueDate && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dueDate ? format(dueDate, "MMM d, yyyy") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dueDate || undefined}
                  onSelect={(d) => { setDueDate(d || null); setCalendarOpen(false); }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Assigned To */}
          {staffMembers.length > 0 && (
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Assign To</label>
              <Select value={assignedTo} onValueChange={setAssignedTo}>
                <SelectTrigger className="w-full">
                  <User className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {staffMembers.map(s => (
                    <SelectItem key={s.user_id} value={s.user_id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Contact */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Contact</label>
            <Popover open={clientPickerOpen} onOpenChange={setClientPickerOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !clientId && "text-muted-foreground")}>
                  <Link2 className="mr-2 h-4 w-4" />
                  {selectedClient ? `${selectedClient.first_name} ${selectedClient.last_name}` : "Link a contact"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-0" align="start">
                <Command>
                  <CommandInput placeholder="Search contacts…" value={clientSearch} onValueChange={setClientSearch} />
                  <CommandList>
                    <CommandEmpty>No contacts found.</CommandEmpty>
                    <CommandGroup>
                      {clientId && (
                        <CommandItem value="__clear__" onSelect={() => { setClientId(""); setClientPickerOpen(false); }}>
                          <span className="text-muted-foreground">Remove contact</span>
                        </CommandItem>
                      )}
                      {filteredClients.map(c => (
                        <CommandItem key={c.id} value={`${c.first_name} ${c.last_name}`} onSelect={() => { setClientId(c.id); setClientPickerOpen(false); }}>
                          {c.first_name} {c.last_name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2">
            <Button onClick={handleCreate} disabled={creating || !title.trim()} className="flex-1">
              {creating ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Creating…</> : "Create Task"}
            </Button>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default NewTaskSheet;
