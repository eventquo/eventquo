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
}

/**
 * Gmail-style left rail: prominent Compose pill at the top, pill-shaped
 * folder rows with tinted-accent active state, bold unread counts on the right.
 */
export const EmailFolderRail = ({ selectedFolderId, onSelect, onCompose, accentColor }: Props) => {
  const { folders, loading } = useEmailFolders();
  const [syncing, setSyncing] = useState(false);
  const [customOpen, setCustomOpen] = useState(true);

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
    } catch (e: any) {
      toast.error(`Sync failed: ${e?.message || "Unknown error"}`, { id: tid });
    } finally {
      setSyncing(false);
    }
  };

  const system = folders
    .filter((f) => f.is_system && TYPE_META[f.type])
    .sort((a, b) => (TYPE_META[a.type]?.order ?? 99) - (TYPE_META[b.type]?.order ?? 99));
  const custom = folders.filter((f) => !f.is_system);

  const renderRow = (f: EmailFolder, depth = 0, overrideLabel?: string) => {
    const meta = TYPE_META[f.type];
    const Icon = meta?.icon || Tag;
    const label = overrideLabel || meta?.label || f.display_name || f.name;
    const isActive = selectedFolderId === f.id;
    return (
      <button
        key={f.id}
        onClick={() => onSelect(f)}
        className={`group w-full flex items-center gap-3 pr-4 h-8 rounded-r-full text-[13px] transition-colors -ml-2 ${
          isActive
            ? "bg-accent/15 text-foreground font-bold"
            : "text-foreground/80 hover:bg-muted font-normal"
        }`}
        style={{
          paddingLeft: `${24 + depth * 16}px`,
          ...(isActive && accentColor ? { backgroundColor: `${accentColor}22`, color: accentColor } : {}),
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
          <div key={`group-${depth}-${child.segment}`} className="flex items-center gap-3 h-8 text-[13px] text-foreground/60" style={{ paddingLeft: `${24 + depth * 16}px` }}>
            <Tag className="w-[18px] h-[18px] shrink-0 opacity-60" />
            <span className="truncate">{child.segment}</span>
          </div>
        );
      }
      rows.push(...renderTree(child, depth + 1));
    }
    return rows;
  };

  return (
    <aside className="w-64 shrink-0 bg-card flex flex-col h-full">
      {/* Compose pill — the signature Gmail entry point */}
      <div className="px-4 pt-4 pb-3">
        {onCompose ? (
          <button
            onClick={onCompose}
            className="group flex items-center gap-3 h-14 pl-4 pr-6 rounded-2xl bg-card border border-border shadow-md hover:shadow-lg transition-all text-foreground font-medium text-sm"
            style={accentColor ? { backgroundColor: `${accentColor}1a`, borderColor: `${accentColor}40` } : undefined}
          >
            <span
              className="flex items-center justify-center w-9 h-9 rounded-full"
              style={accentColor ? { backgroundColor: accentColor, color: "#fff" } : { backgroundColor: "hsl(var(--primary))", color: "hsl(var(--primary-foreground))" }}
            >
              <Pencil className="w-4 h-4" />
            </span>
            <span>Compose</span>
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto pr-2 pb-3 space-y-0.5">
        {loading ? (
          <div className="px-6 py-2 text-xs text-muted-foreground">Loading folders…</div>
        ) : folders.length === 0 ? (
          <div className="px-6 py-2 text-xs text-muted-foreground">
            Connect Gmail or Outlook to see your folders here.
          </div>
        ) : (
          <>
            {system.map((f) => renderRow(f))}

            {custom.length > 0 && (
              <div className="pt-3">
                <button
                  onClick={() => setCustomOpen((v) => !v)}
                  className="w-full flex items-center gap-1 pl-6 pr-4 py-1 text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
                >
                  {customOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  Labels
                </button>
                {customOpen && renderTree(root, 0)}
              </div>
            )}

            <div className="pt-3 px-6">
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
    </aside>
  );
};

export default EmailFolderRail;
