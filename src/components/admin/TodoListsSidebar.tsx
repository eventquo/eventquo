import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Inbox,
  CalendarCheck,
  List,
  MoreHorizontal,
  Trash2,
  Pencil,
  X,
  Check,
  ListTodo,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TodoList } from "@/types/todoList";

interface TodoListsSidebarProps {
  lists: TodoList[];
  selectedListId: string | null; // null = "All", "event_todos" = virtual
  onSelectList: (id: string | null) => void;
  onCreateList: (name: string) => void;
  onRenameList: (id: string, name: string) => void;
  onDeleteList: (id: string) => void;
  allCount: number;
  eventTodoCount: number;
  overdueCount: number;
  completedCount: number;
}

const ICON_MAP: Record<string, any> = {
  inbox: Inbox,
  "calendar-check": CalendarCheck,
  list: List,
};

const TodoListsSidebar = ({
  lists,
  selectedListId,
  onSelectList,
  onCreateList,
  onRenameList,
  onDeleteList,
  allCount,
  eventTodoCount,
  overdueCount,
  completedCount,
}: TodoListsSidebarProps) => {
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const handleCreate = () => {
    if (!newName.trim()) return;
    onCreateList(newName.trim());
    setNewName("");
    setShowNewForm(false);
  };

  const handleRename = (id: string) => {
    if (!editName.trim()) return;
    onRenameList(id, editName.trim());
    setEditingId(null);
  };

  const systemLists = lists.filter((l) => l.list_type === "system");
  const customLists = lists.filter((l) => l.list_type === "custom");
  const generalList = systemLists.find((l) => l.system_key === "general");
  const eventList = systemLists.find((l) => l.system_key === "event_todos");

  return (
    <div className="w-64 shrink-0 border-r border-border bg-muted/30 h-full overflow-y-auto flex flex-col">
      {/* Summary cards */}
      <div className="p-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => onSelectList(null)}
          className={cn(
            "rounded-xl p-3 text-left transition-all",
            selectedListId === null
              ? "bg-primary/10 border border-primary/20"
              : "bg-background border border-border hover:border-primary/30"
          )}
        >
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center mb-2">
            <ListTodo className="w-4 h-4 text-primary" />
          </div>
          <p className="text-lg font-semibold tabular-nums">{allCount}</p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">All</p>
        </button>
        <button
          onClick={() => onSelectList("__overdue__")}
          className={cn(
            "rounded-xl p-3 text-left transition-all",
            selectedListId === "__overdue__"
              ? "bg-destructive/10 border border-destructive/20"
              : "bg-background border border-border hover:border-destructive/30"
          )}
        >
          <div className="w-7 h-7 rounded-lg bg-destructive/10 flex items-center justify-center mb-2">
            <AlertTriangle className="w-4 h-4 text-destructive" />
          </div>
          <p className="text-lg font-semibold tabular-nums">{overdueCount}</p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Overdue</p>
        </button>
      </div>

      <div className="px-3 mb-1">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold px-2 mb-1">
          My Lists
        </p>
      </div>

      {/* System lists */}
      <div className="px-3 space-y-0.5">
        {generalList && (
          <SidebarListItem
            list={generalList}
            isSelected={selectedListId === generalList.id}
            onSelect={() => onSelectList(generalList.id)}
          />
        )}
        {eventList && (
          <SidebarListItem
            list={{ ...eventList, task_count: eventTodoCount }}
            isSelected={selectedListId === eventList.id}
            onSelect={() => onSelectList(eventList.id)}
          />
        )}
      </div>

      {/* Custom lists */}
      {customLists.length > 0 && (
        <div className="px-3 mt-4 space-y-0.5">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold px-2 mb-1">
            Custom Lists
          </p>
          {customLists.map((list) =>
            editingId === list.id ? (
              <div key={list.id} className="flex items-center gap-1 px-2 py-1">
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRename(list.id);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="h-7 text-sm flex-1"
                  autoFocus
                />
                <button onClick={() => handleRename(list.id)} className="p-1 text-primary"><Check className="w-3.5 h-3.5" /></button>
                <button onClick={() => setEditingId(null)} className="p-1 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              <SidebarListItem
                key={list.id}
                list={list}
                isSelected={selectedListId === list.id}
                onSelect={() => onSelectList(list.id)}
                onEdit={() => {
                  setEditingId(list.id);
                  setEditName(list.name);
                }}
                onDelete={() => onDeleteList(list.id)}
              />
            )
          )}
        </div>
      )}

      {/* New list form */}
      <div className="px-3 mt-3">
        {showNewForm ? (
          <div className="flex items-center gap-1 px-2 py-1">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
                if (e.key === "Escape") setShowNewForm(false);
              }}
              placeholder="List name…"
              className="h-7 text-sm flex-1"
              autoFocus
            />
            <button onClick={handleCreate} className="p-1 text-primary"><Check className="w-3.5 h-3.5" /></button>
            <button onClick={() => setShowNewForm(false)} className="p-1 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
          </div>
        ) : (
          <button
            onClick={() => setShowNewForm(true)}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5 w-full rounded-lg hover:bg-muted/50"
          >
            <Plus className="w-3.5 h-3.5" /> New List
          </button>
        )}
      </div>

      <div className="flex-1" />

      {/* Completed filter */}
      <div className="px-3 pb-3 mt-4">
        <button
          onClick={() => onSelectList(selectedListId === "__completed__" ? null : "__completed__")}
          className={cn(
            "flex items-center gap-2 text-xs px-2 py-1.5 w-full rounded-lg transition-colors",
            selectedListId === "__completed__"
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Completed
          <span className="ml-auto text-[10px] tabular-nums">{completedCount}</span>
        </button>
      </div>
    </div>
  );
};

const SidebarListItem = ({
  list,
  isSelected,
  onSelect,
  onEdit,
  onDelete,
}: {
  list: TodoList;
  isSelected: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) => {
  const Icon = ICON_MAP[list.icon] || List;
  const isCustom = list.list_type === "custom";

  return (
    <div
      className={cn(
        "group flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-sm",
        isSelected
          ? "bg-primary/10 text-foreground font-medium"
          : "text-foreground/80 hover:bg-muted/50"
      )}
      onClick={onSelect}
    >
      <div
        className="w-5 h-5 rounded flex items-center justify-center shrink-0"
        style={{ backgroundColor: list.color + "20" }}
      >
        <Icon className="w-3 h-3" style={{ color: list.color }} />
      </div>
      <span className="flex-1 truncate">{list.name}</span>
      <span className="text-[10px] tabular-nums text-muted-foreground">
        {list.task_count || 0}
      </span>
      {isCustom && (onEdit || onDelete) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              onClick={(e) => e.stopPropagation()}
              className="p-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            {onEdit && (
              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(); }}>
                <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
              </DropdownMenuItem>
            )}
            {onDelete && (
              <DropdownMenuItem
                onClick={(e) => { e.stopPropagation(); onDelete(); }}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};

export default TodoListsSidebar;
