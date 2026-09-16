import { useEffect, useState } from "react";
import { Inbox, Send, FileText, Trash2, AlertOctagon, Archive, Star, Tag, RefreshCw, Loader2, ChevronDown, ChevronRight, Pencil, Clock, CalendarClock, Users, Info, MessagesSquare, Percent, ShoppingBag, User, Mails, Plus } from "lucide-react";
import { useEmailFolders, EmailFolder } from "@/hooks/useEmailFolders";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TYPE_META: Record<string, { icon: any; label: string; order: number }> = {
  inbox:       { icon: Inbox,         label: "Inbox",      order: 0 },
  starred:     { icon: Star,          label: "Starred",    order: 1 },
  snoozed:     { icon: Clock,         label: "Snoozed",    order: 2 },
  sent:        { icon: Send,          label: "Sent",       order: 3 },
  drafts:      { icon: FileText,      label: "Drafts",     order: 4 },
  important:   { icon: Tag,           label: "Important",  order: 5 },
  scheduled:   { icon: CalendarClock, label: "Scheduled",  order: 6 },
  all:         { icon: Mails,         label: "All Mail",   order: 7 },
  archive:     { icon: Archive,       label: "Archive",    order: 8 },
  spam:        { icon: AlertOctagon,  label: "Spam",       order: 9 },
  trash:       { icon: Trash2,        label: "Trash",      order: 10 },
  social:      { icon: Users,         label: "Social",     order: 11 },
  updates:     { icon: Info,          label: "Updates",    order: 12 },
  forums:      { icon: MessagesSquare,label: "Forums",     order: 13 },
  promotions:  { icon: Percent,       label: "Promotions", order: 14 },
  purchases:   { icon: ShoppingBag,   label: "Purchases",  order: 15 },
  personal:    { icon: User,          label: "Personal",   order: 16 },
};

interface Props {
  selectedFolderId: string | null;
  onSelect: (folder: EmailFolder | null) => void;
  onCompose?: () => void;
  accentColor?: string | null;
  onDropEmails?: (folder: EmailFolder, emailIds: string[]) => void;
}

/**
 * EventQuo email rail: squared, on-brand Compose, system folders, and
 * custom labels that round-trip to the connected Gmail/Outlook mailbox.
 */
export const EmailFolderRail = ({ selectedFolderId, onSelect, onCompose, accentColor, onDropEmails }: Props) => {
  const { folders, loading, refetch } = useEmailFolders();
  const [syncing, setSyncing] = useState(false);
  const [customOpen, setCustomOpen] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newParent, setNewParent] = useState<string>("none");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (loading || selectedFolderId) return;
    const inbox = folders.find((f) => f.type === "inbox");
    if (inbox) onSelect(inbox);
  }, [loading, folders, selectedFolderId, onSelect]);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    const tid = toast.loading("Syncing all folders & messages from your provider…");
    try {
      const { error } = await supabase.functions.invoke("sync-inbox-incremental", { body: { full: true } });
      if (error) throw error;
      toast.success("Inbox in sync with your provider.", { id: tid });
      await refetch();
    } catch (e: any) {
      toast.error(`Sync failed: ${e?.message || "Unknown error"}`, { id: tid });
    } finally {
      setSyncing(false);
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    const tid = toast.loading("Creating label in your mailbox…");
    try {
      const { data, error } = await supabase.functions.invoke("create-email-folder", {
        body: {
          name,
          parent_folder_id: newParent !== "none" ? newParent : null,
        },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || error?.message || "Failed");
      toast.success("Label created and synced.", { id: tid });
      setNewOpen(false);
      setNewName("");
      setNewParent("none");
      await refetch();
    } catch (e: any) {
      toast.error(`Could not create label: ${e?.message || "Unknown error"}`, { id: tid });
    } finally {
      setCreating(false);
    }
  };

  const system = folders
    .filter((f) => f.is_system && TYPE_META[f.type])
    .sort((a, b) => (TYPE_META[a.type]?.order ?? 99) - (TYPE_META[b.type]?.order ?? 99));
  const custom = folders.filter((f) => !f.is_system);

  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Never leave a folder stuck in the "drop here" state after a drag ends.
  useEffect(() => {
    const clear = () => setDragOverId(null);
    window.addEventListener("dragend", clear);
    window.addEventListener("drop", clear);
    window.addEventListener("eventquo:email-drag-end", clear);
    return () => {
      window.removeEventListener("dragend", clear);
      window.removeEventListener("drop", clear);
      window.removeEventListener("eventquo:email-drag-end", clear);
    };
  }, []);


  const renderRow = (f: EmailFolder, depth = 0, overrideLabel?: string) => {
    const meta = TYPE_META[f.type];
    const Icon = meta?.icon || Tag;
    const label = overrideLabel || meta?.label || f.display_name || f.name;
    const isActive = selectedFolderId === f.id;
    const droppable = !!onDropEmails && !f.id.startsWith("synthetic:");
    const isDragOver = dragOverId === f.id;
    return (
      <button
        key={f.id}
        onClick={() => onSelect(f)}
        onDragOver={droppable ? (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (dragOverId !== f.id) setDragOverId(f.id); } : undefined}
        onDragLeave={droppable ? () => setDragOverId((id) => (id === f.id ? null : id)) : undefined}
        onDrop={droppable ? (e) => {
          e.preventDefault();
          setDragOverId(null);
          const raw = e.dataTransfer.getData("application/x-eventquo-emails") || e.dataTransfer.getData("text/plain");
          if (!raw) return;
          let ids: string[] = [];
          try { ids = JSON.parse(raw); } catch { ids = raw.split(",").filter(Boolean); }
          if (ids.length === 0) return;
          onDropEmails!(f, ids);
        } : undefined}
        className={`group w-full flex items-center gap-3 pr-4 h-9 text-[13px] transition-colors border-l-2 ${
          isActive
            ? "bg-primary/10 text-primary font-semibold border-l-primary ring-1 ring-inset ring-primary/25"
            : "text-foreground/80 hover:bg-muted/60 font-normal border-l-transparent"
        } ${isDragOver ? "ring-2 ring-inset ring-primary bg-primary/10" : ""}`}
        style={{
          paddingLeft: `${20 + depth * 16}px`,
          ...(isActive && accentColor ? {
            backgroundColor: `${accentColor}24`,
            color: accentColor,
            borderLeftColor: accentColor,
            boxShadow: `inset 0 0 0 1px ${accentColor}40`,
          } : {}),
        }}
      >
        <Icon className="w-[18px] h-[18px] shrink-0" />
        <span className="truncate flex-1 text-left">{label}</span>
        {f.unread_count > 0 && (
          <span className={`text-[11px] tabular-nums ${isActive ? "font-bold" : "font-semibold text-foreground/70"}`}>
            {f.unread_count > 999 ? "999+" : f.unread_count}
          </span>
        )}
      </button>
    );
  };

  // Build a hierarchical tree from "Parent/Child/Sub" label names.
  type Node = { folder?: EmailFolder; segment: string; children: Map<string, Node> };
  const root: Node = { segment: "", children: new Map() };
  for (const f of custom) {
    const path = (f.display_name || f.name).split("/").map((s) => s.trim()).filter(Boolean);
    let node = root;
    for (let i = 0; i < path.length; i++) {
      const seg = path[i];
      if (!node.children.has(seg)) node.children.set(seg, { segment: seg, children: new Map() });
      node = node.children.get(seg)!;
      if (i === path.length - 1) node.folder = f;
    }
  }
  const renderTree = (node: Node, depth: number): JSX.Element[] => {
    const rows: JSX.Element[] = [];
    for (const child of node.children.values()) {
      if (child.folder) {
        rows.push(renderRow(child.folder, depth, child.segment));
      } else {
        rows.push(
          <div key={`group-${depth}-${child.segment}`} className="flex items-center gap-3 h-9 text-[13px] text-foreground/60 border-l-2 border-l-transparent" style={{ paddingLeft: `${20 + depth * 16}px` }}>
            <Tag className="w-[18px] h-[18px] shrink-0 opacity-60" />
            <span className="truncate">{child.segment}</span>
          </div>
        );
      }
      rows.push(...renderTree(child, depth + 1));
    }
    return rows;
  };

  const composeBg = accentColor || "hsl(var(--navy))";
  const composeFg = accentColor ? "#fff" : "hsl(var(--gold-light))";

  return (
    <aside className="w-64 shrink-0 bg-card flex flex-col h-full border-r border-border">
      {/* Compose — squared, on-brand */}
      <div className="px-3 pt-3 pb-2">
        {onCompose ? (
          <button
            onClick={onCompose}
            className="group relative w-full flex items-center justify-center gap-2.5 h-11 px-4 rounded-none text-[13px] font-semibold tracking-[0.14em] uppercase transition-all duration-200 bg-navy text-gold-light border border-navy-light hover:bg-navy-light hover:shadow-[0_4px_16px_-6px_hsl(var(--navy)/0.6)] active:translate-y-px"
            style={accentColor ? { backgroundColor: composeBg, color: composeFg } : undefined}
          >
            <Pencil className="w-4 h-4 transition-transform duration-200 group-hover:-rotate-12" />
            <span>Compose</span>
            <span className="pointer-events-none absolute inset-x-4 bottom-1.5 h-px bg-gold/40 scale-x-0 group-hover:scale-x-100 origin-center transition-transform duration-300" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto pb-3">
        {loading ? (
          <div className="px-5 py-2 text-xs text-muted-foreground">Loading folders…</div>
        ) : folders.length === 0 ? (
          <div className="px-5 py-2 text-xs text-muted-foreground">
            Connect Gmail or Outlook to see your folders here.
          </div>
        ) : (
          <>
            {system.map((f) => renderRow(f))}

            <div className="pt-3 flex items-center justify-between pl-5 pr-3">
              <button
                onClick={() => setCustomOpen((v) => !v)}
                className="flex items-center gap-1 py-1 text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
              >
                {customOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                Labels
              </button>
              <button
                onClick={() => setNewOpen(true)}
                title="New label"
                className="flex items-center justify-center w-5 h-5 text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {customOpen && (
              <div>
                {custom.length > 0 ? (
                  renderTree(root, 0)
                ) : (
                  <div className="px-5 py-2 text-[11px] text-muted-foreground">No labels yet.</div>
                )}
              </div>
            )}

            <div className="pt-3 px-5">
              <button
                onClick={handleSync}
                disabled={syncing}
                className="flex items-center gap-2 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                {syncing ? "Syncing…" : "Sync all folders"}
              </button>
            </div>
          </>
        )}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-md rounded-none">
          <DialogHeader>
            <DialogTitle>New label</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Name</label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Clients / 2026"
                className="rounded-none"
                autoFocus
                onKeyDown={(e) => { if (e.key === "Enter" && newName.trim() && !creating) handleCreate(); }}
              />
            </div>
            {custom.length > 0 && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Nest under (optional)</label>
                <Select value={newParent} onValueChange={setNewParent}>
                  <SelectTrigger className="rounded-none">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {custom.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.display_name || f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              This creates the label in your connected mailbox and syncs it back here.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)} className="rounded-none">Cancel</Button>
            <Button onClick={handleCreate} disabled={creating || !newName.trim()} className="rounded-none">
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
};

export default EmailFolderRail;
