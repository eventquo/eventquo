import { useEffect, useState } from "react";
import { Mail, MessageSquare, Tag, Download, X, CheckSquare, Trash2, Eye, GitMerge, Building2, UserCog, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import BulkEmailDialog from "./BulkEmailDialog";
import BulkSmsDialog from "./BulkSmsDialog";

interface TagOption {
  id: string;
  name: string;
  color: string;
}

interface BulkActionBarProps {
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  selectedEmails: string[];
  selectedIds: string[];
  selectedPhones?: string[];
  tags: TagOption[];
  tagConfig: { table: string; fkColumn: string };
  csvData: Record<string, string>[];
  csvFilename?: string;
  onTagsAdded?: () => void;
  dark?: boolean;
  /** Current user ID for note logging */
  userId: string;
  /** Callback after email notes logged */
  onEmailSent?: () => void;
  /** Callback to delete all selected records */
  onDeleteSelected?: () => void;
  /** Callback to mark all selected records as read */
  onMarkAsRead?: () => void;
  /** Whether Twilio SMS is available */
  hasSms?: boolean;
  /** Open Merge Contacts dialog (only enabled when 2+ selected) */
  onMergeContacts?: (ids: string[]) => void;
  /** Open Create Vendor From Contacts dialog */
  onCreateVendor?: (ids: string[]) => void;
  /** Enable Assign Owner action — table to update (e.g. "clients") with column "owner_user_id" updated for selected ids */
  assignOwnerTable?: string;
  /** Callback after owner assignment */
  onOwnerAssigned?: () => void;
  /** Contact type options — enables the Change Type action */
  contactTypes?: { key: string; label: string; color?: string }[];
  /** Callback after contact type change */
  onTypeChanged?: () => void;
}

const BulkActionBar = ({
  selectedCount,
  totalCount,
  onSelectAll,
  onClearSelection,
  selectedEmails,
  selectedIds,
  selectedPhones = [],
  tags,
  tagConfig,
  csvData,
  csvFilename = "contacts-export.csv",
  onTagsAdded,
  dark = false,
  userId,
  onEmailSent,
  onDeleteSelected,
  onMarkAsRead,
  hasSms = false,
  onMergeContacts,
  onCreateVendor,
  assignOwnerTable,
  onOwnerAssigned,
  contactTypes,
  onTypeChanged,
}: BulkActionBarProps) => {
  const [typeOpen, setTypeOpen] = useState(false);
  const [changingType, setChangingType] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [tagOpen, setTagOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [assigningOwner, setAssigningOwner] = useState(false);
  const [orgMembers, setOrgMembers] = useState<{ user_id: string; full_name: string; email: string | null; avatar_url: string | null }[]>([]);

  useEffect(() => {
    if (!assignOwnerTable) return;
    let cancelled = false;
    (async () => {
      const { data: orgId } = await supabase.rpc("get_user_org_id");
      if (!orgId) return;
      const { data: roles } = await (supabase.from("user_roles" as any).select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"]) as any);
      const userIds = [...new Set((roles || []).map((r: any) => r.user_id))] as string[];
      if (userIds.length === 0) return;
      const { data: profiles } = await supabase.from("profiles").select("id, full_name, first_name, last_name, email, avatar_url").in("id", userIds);
      if (cancelled) return;
      setOrgMembers((profiles || []).map((p: any) => ({
        user_id: p.id,
        full_name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown",
        email: p.email,
        avatar_url: p.avatar_url,
      })));
    })();
    return () => { cancelled = true; };
  }, [assignOwnerTable]);

  if (selectedCount === 0) return null;

  const handleAddTag = async (tagId: string) => {
    setApplying(true);
    const rows = selectedIds.map(id => ({
      [tagConfig.fkColumn]: id,
      tag_id: tagId,
    }));
    const { error } = await (supabase.from(tagConfig.table as any) as any).upsert(rows, {
      onConflict: `${tagConfig.fkColumn},tag_id`,
      ignoreDuplicates: true,
    });
    setApplying(false);
    if (error) {
      let added = 0;
      for (const row of rows) {
        const { error: e } = await (supabase.from(tagConfig.table as any) as any).insert(row);
        if (!e) added++;
      }
      toast.success(`Tag applied to ${added} contacts`);
    } else {
      toast.success(`Tag applied to ${selectedIds.length} contacts`);
    }
    setTagOpen(false);
    onTagsAdded?.();
    // Trigger flow processing in case a tag-based flow exists (org-scoped)
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    if (orgId) {
      try { await supabase.functions.invoke("process-flows", { body: { org_id: orgId } }); } catch (_) { /* best-effort */ }
    }
  };

  const handleExportCsv = () => {
    if (csvData.length === 0) return;
    const headers = Object.keys(csvData[0]);
    const csvContent = [
      headers.join(","),
      ...csvData.map(row =>
        headers.map(h => {
          const val = row[h] || "";
          return val.includes(",") || val.includes('"') || val.includes("\n")
            ? `"${val.replace(/"/g, '""')}"`
            : val;
        }).join(",")
      ),
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${csvData.length} contacts`);
  };

  const handleAssignOwner = async (ownerUserId: string | null) => {
    if (!assignOwnerTable || selectedIds.length === 0) return;
    setAssigningOwner(true);
    const { error } = await (supabase.from(assignOwnerTable as any) as any)
      .update({ owner_user_id: ownerUserId })
      .in("id", selectedIds);
    setAssigningOwner(false);
    if (error) {
      toast.error("Failed to assign owner");
      return;
    }
    toast.success(
      ownerUserId
        ? `Assigned owner to ${selectedIds.length} contact${selectedIds.length === 1 ? "" : "s"}`
        : `Cleared owner on ${selectedIds.length} contact${selectedIds.length === 1 ? "" : "s"}`
    );
    setOwnerOpen(false);
    setOwnerSearch("");
    onOwnerAssigned?.();
  };

  const handleChangeType = async (typeKey: string) => {
    if (selectedIds.length === 0) return;
    setChangingType(true);
    let updated = 0;
    let failed = false;
    for (let i = 0; i < selectedIds.length; i += 50) {
      const batch = selectedIds.slice(i, i + 50);
      const { error } = await (supabase.from("clients") as any)
        .update({ client_type: typeKey })
        .in("id", batch);
      if (error) failed = true;
      else updated += batch.length;
    }
    setChangingType(false);
    setTypeOpen(false);
    if (failed && updated === 0) {
      toast.error("Failed to change contact type");
      return;
    }
    toast.success(`Changed type on ${updated} contact${updated === 1 ? "" : "s"}`);
    onTypeChanged?.();
  };

  const filteredTags = tags.filter(t =>
    t.name.toLowerCase().includes(tagSearch.toLowerCase())
  );

  const bg = dark
    ? "bg-[hsl(220,15%,13%)] border-[hsl(220,15%,22%)]"
    : "bg-card border-border";
  const text = dark ? "text-white" : "text-foreground";
  const mutedText = dark ? "text-[hsl(220,10%,55%)]" : "text-muted-foreground";

  return (
    <>
      <div className={`fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] sm:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1rem)] sm:w-auto sm:max-w-[calc(100vw-2rem)] rounded-xl border ${bg} shadow-lg px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3`}>
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:mr-auto">
          <div className="flex items-center gap-2 min-w-0">
            <CheckSquare className={`w-4 h-4 shrink-0 ${dark ? "text-[hsl(210,100%,55%)]" : "text-primary"}`} />
            <span className={`text-sm font-medium ${text} whitespace-nowrap`}>
              {selectedCount} selected
            </span>
            {selectedCount < totalCount && (
              <button onClick={onSelectAll} className={`text-xs underline ${mutedText} hover:${text} transition-colors whitespace-nowrap`}>
                Select all {totalCount}
              </button>
            )}
          </div>
          <button onClick={onClearSelection} className={`sm:hidden p-1.5 rounded-md ${mutedText} hover:${text} transition-colors shrink-0`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 sm:gap-2 sm:flex-nowrap">
          <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center" onClick={() => setEmailOpen(true)}>
            <Mail className="w-3.5 h-3.5" /> Email All
          </Button>

          {hasSms && selectedPhones.length > 0 && (
            <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center" onClick={() => setSmsOpen(true)}>
              <MessageSquare className="w-3.5 h-3.5" /> Message All
            </Button>
          )}

          {assignOwnerTable && (
            <Popover open={ownerOpen} onOpenChange={setOwnerOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center">
                  <UserCog className="w-3.5 h-3.5" /> Assign Owner
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-2" align="center" side="top">
                <Input
                  placeholder="Search users…"
                  value={ownerSearch}
                  onChange={(e) => setOwnerSearch(e.target.value)}
                  className="h-8 text-xs mb-2"
                />
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  <button
                    onClick={() => handleAssignOwner(null)}
                    disabled={assigningOwner}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-muted-foreground disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="flex-1">No Owner</span>
                  </button>
                  {orgMembers
                    .filter((m) => m.full_name.toLowerCase().includes(ownerSearch.toLowerCase()))
                    .map((m) => {
                      const initials = m.full_name.split(" ").map((n) => n[0]).filter(Boolean).join("").toUpperCase().slice(0, 2);
                      return (
                        <button
                          key={m.user_id}
                          onClick={() => handleAssignOwner(m.user_id)}
                          disabled={assigningOwner}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-foreground disabled:opacity-50"
                        >
                          {m.avatar_url ? (
                            <img src={m.avatar_url} alt={m.full_name} className="w-6 h-6 rounded-full object-cover shrink-0" />
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-semibold shrink-0">
                              {initials || "?"}
                            </span>
                          )}
                          <span className="truncate flex-1">{m.full_name}</span>
                        </button>
                      );
                    })}
                  {orgMembers.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-2">No team members found</p>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}

          {contactTypes && contactTypes.length > 0 && (
            <Popover open={typeOpen} onOpenChange={setTypeOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center">
                  <Shuffle className="w-3.5 h-3.5" /> Change Type
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-56 p-2" align="center" side="top">
                <p className="text-xs text-muted-foreground px-1 pb-1.5">Set contact type</p>
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {contactTypes.map((t) => (
                    <button
                      key={t.key}
                      onClick={() => handleChangeType(t.key)}
                      disabled={changingType}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-foreground disabled:opacity-50"
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: t.color || "#6b7280" }}
                      />
                      <span className="truncate flex-1">{t.label}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}

          <Popover open={tagOpen} onOpenChange={setTagOpen}>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center">
                <Tag className="w-3.5 h-3.5" /> Add Tag
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-2" align="center" side="top">
              <Input
                placeholder="Search tags…"
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                className="h-8 text-xs mb-2"
              />
              {filteredTags.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No tags found</p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {filteredTags.map(tag => (
                    <button
                      key={tag.id}
                      onClick={() => handleAddTag(tag.id)}
                      disabled={applying}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted text-foreground disabled:opacity-50"
                    >
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                      <span className="truncate flex-1">{tag.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </PopoverContent>
          </Popover>

          <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5" /> Export CSV
          </Button>

          {onMarkAsRead && (
            <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center" onClick={onMarkAsRead}>
              <Eye className="w-3.5 h-3.5" /> Mark Read
            </Button>
          )}

          {onCreateVendor && (
            <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center" onClick={() => onCreateVendor(selectedIds)}>
              <Building2 className="w-3.5 h-3.5" /> Create Company
            </Button>
          )}

          {onMergeContacts && (
            <Button
              size="sm"
              variant="outline"
              disabled={selectedCount < 2}
              className="gap-1.5 text-xs w-full sm:w-auto justify-center"
              onClick={() => onMergeContacts(selectedIds)}
              title={selectedCount < 2 ? "Select 2 or more to merge" : "Merge selected contacts"}
            >
              <GitMerge className="w-3.5 h-3.5" /> Merge
            </Button>
          )}

          {onDeleteSelected && (
            <Button size="sm" variant="outline" className="gap-1.5 text-xs w-full sm:w-auto justify-center text-destructive hover:text-destructive hover:bg-destructive/10" onClick={onDeleteSelected}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
          )}

          <button onClick={onClearSelection} className={`hidden sm:block p-1.5 rounded-md ${mutedText} hover:${text} transition-colors`}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <BulkEmailDialog
        open={emailOpen}
        onOpenChange={setEmailOpen}
        selectedEmails={selectedEmails}
        selectedIds={selectedIds}
        userId={userId}
        onComplete={onEmailSent}
      />

      {hasSms && (
        <BulkSmsDialog
          open={smsOpen}
          onOpenChange={setSmsOpen}
          selectedIds={selectedIds}
          selectedPhones={selectedPhones}
          userId={userId}
          onComplete={onEmailSent}
        />
      )}
    </>
  );
};

export default BulkActionBar;
