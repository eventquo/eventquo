import { useEffect, useState } from "react";
import { Inbox, Send, FileText, Trash2, AlertOctagon, Archive, Star, Tag, RefreshCw, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { useEmailFolders, EmailFolder } from "@/hooks/useEmailFolders";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const TYPE_META: Record<string, { icon: any; label: string; order: number }> = {
  inbox:     { icon: Inbox,        label: "Inbox",      order: 0 },
  starred:   { icon: Star,         label: "Starred",    order: 1 },
  important: { icon: Tag,          label: "Important",  order: 2 },
  sent:      { icon: Send,         label: "Sent",       order: 3 },
  drafts:    { icon: FileText,     label: "Drafts",     order: 4 },
  archive:   { icon: Archive,      label: "Archive",    order: 5 },
  spam:      { icon: AlertOctagon, label: "Spam",       order: 6 },
  trash:     { icon: Trash2,       label: "Trash",      order: 7 },
  all:       { icon: Inbox,        label: "All Mail",   order: 8 },
};

interface Props {
  selectedFolderId: string | null;
  onSelect: (folder: EmailFolder | null) => void;
}

/**
 * Gmail-style left rail showing every folder/label from the connected
 * Gmail/Outlook inbox with live unread counts.
 */
export const EmailFolderRail = ({ selectedFolderId, onSelect }: Props) => {
  const { folders, loading } = useEmailFolders();
  const [syncing, setSyncing] = useState(false);
  const [customOpen, setCustomOpen] = useState(true);

  // Auto-select Inbox on first load so the main view is the inbox (not "all mail")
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

  const renderRow = (f: EmailFolder) => {
    const meta = TYPE_META[f.type];
    const Icon = meta?.icon || Tag;
    const label = meta?.label || f.display_name || f.name;
    const isActive = selectedFolderId === f.id;
    return (
      <button
        key={f.id}
        onClick={() => onSelect(f)}
        className={`group w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors ${
          isActive ? "bg-primary/10 text-primary font-medium" : "text-foreground hover:bg-muted"
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate flex-1 text-left">{label}</span>
        {f.unread_count > 0 && (
          <span className={`text-[10px] font-semibold tabular-nums ${isActive ? "text-primary" : "text-muted-foreground"}`}>
            {f.unread_count > 999 ? "999+" : f.unread_count}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="w-56 shrink-0 border-r border-border bg-card/40 flex flex-col h-full">
      <div className="p-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Folders</span>
        <button
          onClick={handleSync}
          disabled={syncing}
          title="Sync with Gmail/Outlook"
          className="p-1 rounded hover:bg-muted text-muted-foreground disabled:opacity-50"
        >
          {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
        {loading ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">Loading folders…</div>
        ) : folders.length === 0 ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">
            Connect Gmail or Outlook to see your folders here.
          </div>
        ) : (
          <>
            <button
              onClick={() => onSelect(null)}
              className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors ${
                selectedFolderId === null
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              <Inbox className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">All</span>
            </button>

            {system.map(renderRow)}

            {custom.length > 0 && (
              <div className="pt-2">
                <button
                  onClick={() => setCustomOpen((v) => !v)}
                  className="w-full flex items-center gap-1 px-3 py-1 text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
                >
                  {customOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  Labels
                </button>
                {customOpen && custom.map(renderRow)}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export default EmailFolderRail;
