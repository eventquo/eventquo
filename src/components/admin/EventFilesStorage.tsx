import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Loader2, FolderOpen, Folder as FolderIcon, FileText, Download, Upload, ChevronRight, ChevronDown,
  FolderPlus, File, Image, FileSpreadsheet, FileVideo, FileAudio,
  Trash2, MoreHorizontal, Plus, LayoutGrid, List as ListIcon, ArrowUpDown, Eye, Pencil, UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFileVisibility } from "@/hooks/useFileVisibility";
import { Send, Mail } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import CreateDriveDocumentDialog from "@/components/admin/CreateDriveDocumentDialog";

interface NotifyContact { id: string; first_name: string | null; last_name: string | null; email: string | null; isPrimary?: boolean; }

type StorageProvider = "google_drive" | "dropbox" | null;

interface StorageFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  modifiedTime: string | null;
  downloadUrl: string | null;
  path_lower?: string;
}

interface StorageFolder {
  id: string;
  name: string;
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

interface FileFolderRecord {
  id: string;
  folder_id: string;
  folder_name: string | null;
  created_at: string;
  provider?: string;
}

function getFileIcon(name: string, mimeType: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "heic"].includes(ext) || mimeType.startsWith("image/"))
    return <Image className="w-4 h-4 text-[hsl(var(--icon-sky))]" />;
  if (["mp4", "mov", "avi", "mkv", "webm"].includes(ext) || mimeType.startsWith("video/"))
    return <FileVideo className="w-4 h-4 text-purple-500" />;
  if (["mp3", "wav", "flac", "aac", "ogg"].includes(ext) || mimeType.startsWith("audio/"))
    return <FileAudio className="w-4 h-4 text-orange-500" />;
  if (["xls", "xlsx", "csv"].includes(ext) || mimeType.includes("spreadsheet"))
    return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  if (["pdf"].includes(ext) || mimeType === "application/pdf")
    return <FileText className="w-4 h-4 text-red-500" />;
  return <File className="w-4 h-4 text-muted-foreground" />;
}

function formatBytes(bytes: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const EventFilesStorage = ({ tripId, tripName }: { tripId: string; tripName?: string }) => {
  const { orgId } = useOrgId();
  const [provider, setProvider] = useState<StorageProvider>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);

  // The single event folder record
  const [eventFolder, setEventFolder] = useState<FileFolderRecord | null>(null);
  const [creating, setCreating] = useState(false);

  // Folder browser
  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [files, setFiles] = useState<StorageFile[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [loadingContents, setLoadingContents] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [creatingSubfolder, setCreatingSubfolder] = useState(false);
  const [newSubfolderName, setNewSubfolderName] = useState("");
  const [showNewSubfolder, setShowNewSubfolder] = useState(false);
  const [showCreateDoc, setShowCreateDoc] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<"name" | "modified" | "size">("name");
  const [treeChildren, setTreeChildren] = useState<Record<string, StorageFolder[]>>({});
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [loadingTree, setLoadingTree] = useState<Set<string>>(new Set());
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string; isFolder: boolean } | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const visibilityScope = orgId ? { kind: "trip" as const, tripId, orgId } : null;
  const { visibleIds, toggle: toggleVisibility } = useFileVisibility(visibilityScope, provider);

  // Notify clients of new files
  const [pendingNotifyFiles, setPendingNotifyFiles] = useState<Array<{ id: string; name: string }>>([]);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyContacts, setNotifyContacts] = useState<NotifyContact[]>([]);
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifySending, setNotifySending] = useState(false);
  const [notifySelected, setNotifySelected] = useState<Set<string>>(new Set());
  const [notifyNote, setNotifyNote] = useState("");

  const handleVisibilityToggle = useCallback(async (file: { id: string; name: string; mimeType: string }, next: boolean) => {
    try {
      await toggleVisibility(file.id, next, { name: file.name, mimeType: file.mimeType });
      if (next) {
        setPendingNotifyFiles((prev) => prev.some((f) => f.id === file.id) ? prev : [...prev, { id: file.id, name: file.name }]);
      } else {
        setPendingNotifyFiles((prev) => prev.filter((f) => f.id !== file.id));
      }
    } catch {
      toast.error("Failed to update visibility");
    }
  }, [toggleVisibility]);

  const openNotifyDialog = useCallback(async () => {
    setNotifyOpen(true);
    setNotifyLoading(true);
    setNotifyNote("");
    try {
      const { data: trip } = await supabase.from("trips").select("client_id").eq("id", tripId).maybeSingle();
      const primaryId = trip?.client_id as string | undefined;
      const ids = new Set<string>();
      if (primaryId) ids.add(primaryId);
      const { data: tc } = await supabase.from("trip_clients").select("client_id").eq("trip_id", tripId);
      (tc || []).forEach((r: any) => r.client_id && ids.add(r.client_id));
      const idArr = Array.from(ids);
      let contacts: NotifyContact[] = [];
      if (idArr.length) {
        const { data: cs } = await supabase.from("clients").select("id, first_name, last_name, email").in("id", idArr);
        contacts = (cs || []).map((c: any) => ({ ...c, isPrimary: c.id === primaryId }));
        contacts.sort((a, b) => (a.isPrimary ? -1 : b.isPrimary ? 1 : 0));
      }
      setNotifyContacts(contacts);
      setNotifySelected(new Set(primaryId && contacts.some(c => c.id === primaryId && c.email) ? [primaryId] : []));
    } catch {
      toast.error("Failed to load contacts");
    } finally {
      setNotifyLoading(false);
    }
  }, [tripId]);

  const sendNotify = useCallback(async () => {
    const recipientIds = Array.from(notifySelected);
    if (recipientIds.length === 0) { toast.error("Select at least one recipient"); return; }
    setNotifySending(true);
    try {
      const { data, error } = await supabase.functions.invoke("notify-client-files", {
        body: { tripId, recipientIds, note: notifyNote || null, fileNames: pendingNotifyFiles.map(f => f.name) },
      });
      if (error) throw error;
      const sent = (data as any)?.sent ?? 0;
      toast.success(`Notified ${sent} ${sent === 1 ? "client" : "clients"}`);
      setPendingNotifyFiles([]);
      setNotifyOpen(false);
    } catch (e: any) {
      toast.error(e?.message || "Failed to send notification");
    } finally {
      setNotifySending(false);
    }
  }, [notifySelected, notifyNote, pendingNotifyFiles, tripId]);

  const sortedFiles = useMemo(() => {
    const arr = [...files];
    arr.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "size") return (b.size || 0) - (a.size || 0);
      const ta = a.modifiedTime ? new Date(a.modifiedTime).getTime() : 0;
      const tb = b.modifiedTime ? new Date(b.modifiedTime).getTime() : 0;
      return tb - ta;
    });
    return arr;
  }, [files, sortBy]);

  const proxyFn = provider === "dropbox" ? "dropbox-proxy" : "google-drive-proxy";
  const providerLabel = provider === "dropbox" ? "Dropbox" : "Google Drive";

  useEffect(() => {
    if (!orgId) return;
    checkConnection();
  }, [orgId, tripId]);

  const checkConnection = async () => {
    setLoadingInit(true);
    try {
      const { data: gConn } = await supabase
        .from("google_drive_connections").select("id").eq("org_id", orgId!).maybeSingle();
      if (gConn) { setConnected(true); setProvider("google_drive"); await loadEventFolder("google_drive"); return; }
      const { data: dConn } = await supabase
        .from("dropbox_connections").select("id").eq("org_id", orgId!).maybeSingle();
      if (dConn) { setConnected(true); setProvider("dropbox"); await loadEventFolder("dropbox"); return; }
      setConnected(false);
    } catch { /* ignore */ } finally { setLoadingInit(false); }
  };

  const loadEventFolder = async (prov: string) => {
    const { data } = await supabase
      .from("trip_file_folders" as any)
      .select("id, folder_id, folder_name, created_at, provider")
      .eq("trip_id", tripId)
      .eq("org_id", orgId!)
      .limit(1)
      .maybeSingle();
    const record = data as unknown as FileFolderRecord | null;
    setEventFolder(record);
    if (record) {
      // Auto-open into the event folder
      setCurrentFolderId(record.folder_id);
      setBreadcrumbs([{ id: record.folder_id, name: record.folder_name || "Files" }]);
      loadFolderContents(record.folder_id, undefined, prov === "dropbox" ? "dropbox-proxy" : "google-drive-proxy");
    }
  };

  // Find or create the "Events" parent folder, then create the event subfolder
  const handleCreateEventFolder = async () => {
    if (!orgId) return;
    setCreating(true);
    const fn = proxyFn;
    const eventName = tripName || "Untitled Event";

    try {
      // Step 1: List root folders to find "Events"
      const { data: rootData, error: rootErr } = await supabase.functions.invoke(fn, {
        body: { action: "list_folders", org_id: orgId },
      });
      if (rootErr) throw rootErr;
      if (rootData?.error) throw new Error(rootData.error);

      const rootFolders: StorageFolder[] = rootData?.folders || [];
      let eventsFolder = rootFolders.find(
        (f) => f.name.toLowerCase() === "events"
      );

      // Step 2: Create "Events" folder if it doesn't exist
      if (!eventsFolder) {
        const { data: createData, error: createErr } = await supabase.functions.invoke(fn, {
          body: { action: "create_folder", org_id: orgId, folder_name: "Events" },
        });
        if (createErr) throw createErr;
        if (createData?.error) throw new Error(createData.error);
        eventsFolder = { id: createData.id, name: createData.name || "Events" };
      }

      // Step 3: Create the event-named subfolder inside "Events"
      const { data: eventData, error: eventErr } = await supabase.functions.invoke(fn, {
        body: { action: "create_folder", org_id: orgId, folder_id: eventsFolder!.id, folder_name: eventName },
      });
      if (eventErr) throw eventErr;
      if (eventData?.error) throw new Error(eventData.error);

      // Step 4: Save the reference to the event subfolder
      await supabase.from("trip_file_folders" as any).insert({
        trip_id: tripId,
        org_id: orgId,
        folder_id: eventData.id,
        folder_name: eventName,
        provider: provider || "google_drive",
      } as any);

      toast.success(`Folder "${eventName}" created in ${providerLabel}`);
      await loadEventFolder(provider || "google_drive");
      // Auto-share with all event clients (Google Drive only — Dropbox doesn't apply)
      if ((provider || "google_drive") === "google_drive") {
        shareFolderWithClients(eventData.id, { silent: true });
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to create event folder");
    } finally {
      setCreating(false);
    }
  };

  const [sharing, setSharing] = useState(false);
  const shareFolderWithClients = useCallback(async (folderIdToShare?: string, opts?: { silent?: boolean }) => {
    if (provider && provider !== "google_drive") return;
    const fid = folderIdToShare || eventFolder?.folder_id;
    if (!fid || !orgId) return;
    setSharing(true);
    try {
      // Gather all client emails linked to this trip (primary + additional)
      const { data: trip } = await supabase.from("trips").select("client_id").eq("id", tripId).maybeSingle();
      const ids = new Set<string>();
      if (trip?.client_id) ids.add(trip.client_id as string);
      const { data: tc } = await supabase.from("trip_clients").select("client_id").eq("trip_id", tripId);
      (tc || []).forEach((r: any) => r.client_id && ids.add(r.client_id));
      if (ids.size === 0) {
        if (!opts?.silent) toast.info("No clients linked to this event yet");
        return;
      }
      const { data: cs } = await supabase.from("clients").select("email").in("id", Array.from(ids));
      const emails = (cs || []).map((c: any) => c.email).filter((e: string | null) => e && e.includes("@"));
      if (emails.length === 0) {
        if (!opts?.silent) toast.info("Linked clients don't have email addresses");
        return;
      }
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "share_folder", org_id: orgId, folder_id: fid, emails, role: "writer", notify: false },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const shared = (data as any)?.shared ?? 0;
      if (!opts?.silent) toast.success(`Shared folder with ${shared} ${shared === 1 ? "client" : "clients"} as Editor`);
    } catch (e: any) {
      if (!opts?.silent) toast.error(e?.message || "Failed to share folder");
    } finally {
      setSharing(false);
    }
  }, [provider, eventFolder?.folder_id, orgId, tripId]);

  const loadFolderContents = async (folderId: string, pageToken?: string, overrideFn?: string) => {
    setLoadingContents(true);
    try {
      const { data } = await supabase.functions.invoke(overrideFn || proxyFn, {
        body: { action: "list_all_contents", org_id: orgId, folder_id: folderId, page_token: pageToken || undefined },
      });
      if (!pageToken) {
        setFolders(data?.subfolders || []);
        setFiles(data?.files || []);
      } else {
        setFiles(prev => [...prev, ...(data?.files || [])]);
      }
      setNextPageToken(data?.nextPageToken || null);
    } catch { toast.error("Failed to load folder contents"); }
    finally { setLoadingContents(false); }
  };

  const navigateToSubfolder = (folderId: string, folderName: string) => {
    setBreadcrumbs(prev => [...prev, { id: folderId, name: folderName }]);
    setCurrentFolderId(folderId);
    loadFolderContents(folderId);
  };

  const navigateBreadcrumb = (index: number) => {
    const target = breadcrumbs[index];
    setBreadcrumbs(prev => prev.slice(0, index + 1));
    setCurrentFolderId(target.id);
    loadFolderContents(target.id);
  };

  const buildBreadcrumbsTo = (folderId: string, folderName: string, parentChain: BreadcrumbItem[]) => {
    setBreadcrumbs([...parentChain, { id: folderId, name: folderName }]);
    setCurrentFolderId(folderId);
    loadFolderContents(folderId);
  };

  // Load children for a folder in the sidebar tree (subfolders only).
  const loadTreeChildren = useCallback(async (folderId: string) => {
    if (treeChildren[folderId] || loadingTree.has(folderId)) return;
    setLoadingTree(prev => { const n = new Set(prev); n.add(folderId); return n; });
    try {
      const { data } = await supabase.functions.invoke(proxyFn, {
        body: { action: "list_all_contents", org_id: orgId, folder_id: folderId },
      });
      setTreeChildren(prev => ({ ...prev, [folderId]: data?.subfolders || [] }));
    } catch { /* ignore */ }
    finally {
      setLoadingTree(prev => { const n = new Set(prev); n.delete(folderId); return n; });
    }
  }, [proxyFn, orgId, treeChildren, loadingTree]);

  const toggleExpand = (folderId: string) => {
    setExpandedFolders(prev => {
      const n = new Set(prev);
      if (n.has(folderId)) n.delete(folderId);
      else { n.add(folderId); loadTreeChildren(folderId); }
      return n;
    });
  };

  // When current folder loads, mirror its subfolders into the tree cache so the sidebar stays accurate.
  useEffect(() => {
    if (currentFolderId) {
      setTreeChildren(prev => ({ ...prev, [currentFolderId]: folders }));
    }
  }, [currentFolderId, folders]);

  // Auto-expand event root in the sidebar tree once it's set.
  useEffect(() => {
    if (eventFolder?.folder_id) {
      setExpandedFolders(prev => {
        if (prev.has(eventFolder.folder_id)) return prev;
        const n = new Set(prev);
        n.add(eventFolder.folder_id);
        return n;
      });
    }
  }, [eventFolder?.folder_id]);

  const handleMoveFile = async (file: StorageFile, targetFolderId: string, targetFolderName: string) => {
    try {
      if (provider === "dropbox") {
        await supabase.functions.invoke(proxyFn, {
          body: {
            action: "move_file", org_id: orgId,
            file_path: file.path_lower || file.id,
            new_parent_id: targetFolderId,
            file_name: file.name,
          },
        });
      } else {
        await supabase.functions.invoke(proxyFn, {
          body: {
            action: "move_file", org_id: orgId,
            file_id: file.id,
            new_parent_id: targetFolderId,
            old_parent_id: currentFolderId,
          },
        });
      }
      toast.success(`Moved "${file.name}" to ${targetFolderName}`);
      setFiles(prev => prev.filter(f => f.id !== file.id));
    } catch (e: any) {
      toast.error(e?.message || "Move failed");
    }
  };

  const handleRename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    const newName = renameValue.trim();
    try {
      if (renameTarget.isFolder) {
        await supabase.functions.invoke(proxyFn, {
          body: { action: "rename_folder", org_id: orgId, folder_id: renameTarget.id, new_name: newName },
        });
        // Update local caches
        setFolders(prev => prev.map(f => f.id === renameTarget.id ? { ...f, name: newName } : f));
        setTreeChildren(prev => {
          const out: typeof prev = {};
          for (const [k, list] of Object.entries(prev)) {
            out[k] = list.map(f => f.id === renameTarget.id ? { ...f, name: newName } : f);
          }
          return out;
        });
        setBreadcrumbs(prev => prev.map(b => b.id === renameTarget.id ? { ...b, name: newName } : b));
      } else {
        const body: any = { action: "rename_file", org_id: orgId, new_name: newName };
        if (provider === "dropbox") body.file_path = renameTarget.id;
        else body.file_id = renameTarget.id;
        await supabase.functions.invoke(proxyFn, { body });
        setFiles(prev => prev.map(f => f.id === renameTarget.id ? { ...f, name: newName } : f));
      }
      toast.success("Renamed");
      setRenameTarget(null); setRenameValue("");
    } catch (e: any) {
      toast.error(e?.message || "Rename failed");
    }
  };

  const handleDeleteFolder = async (folderId: string, folderName: string) => {
    if (!window.confirm(`Delete folder "${folderName}" and all its contents? This cannot be undone.`)) return;
    try {
      await supabase.functions.invoke(proxyFn, {
        body: { action: "delete_folder", org_id: orgId, folder_id: folderId },
      });
      toast.success(`Deleted "${folderName}"`);
      setFolders(prev => prev.filter(f => f.id !== folderId));
      setTreeChildren(prev => {
        const out: typeof prev = {};
        for (const [k, list] of Object.entries(prev)) out[k] = list.filter(f => f.id !== folderId);
        delete out[folderId];
        return out;
      });
      // If we deleted the currently open folder or a parent, navigate up
      const idx = breadcrumbs.findIndex(b => b.id === folderId);
      if (idx >= 0) {
        if (idx === 0) {
          // root deleted - reset
          setBreadcrumbs([]); setCurrentFolderId(null); setFolders([]); setFiles([]);
        } else {
          navigateBreadcrumb(idx - 1);
        }
      }
    } catch (e: any) {
      toast.error(e?.message || "Delete failed");
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !currentFolderId) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const formData = new FormData();
        formData.append("action", "upload_file");
        formData.append("org_id", orgId!);
        formData.append("folder_id", currentFolderId);
        formData.append("file", file);
        await supabase.functions.invoke(proxyFn, { body: formData });
      }
      toast.success(`${fileList.length} file(s) uploaded`);
      loadFolderContents(currentFolderId);
    } catch { toast.error("Upload failed"); }
    finally { setUploading(false); e.target.value = ""; }
  };

  const handleDownload = async (file: StorageFile) => {
    setDownloading(file.id);
    try {
      const body: any = { action: "get_download_url", org_id: orgId, file_name: file.name };
      if (provider === "dropbox") body.file_path = file.path_lower || file.id;
      else body.file_id = file.id;
      const { data, error } = await supabase.functions.invoke(proxyFn, { body });
      if (error) throw error;
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error("Download failed"); }
    finally { setDownloading(null); }
  };

  const handleCreateSubfolder = async () => {
    if (!newSubfolderName.trim() || !currentFolderId) return;
    setCreatingSubfolder(true);
    try {
      await supabase.functions.invoke(proxyFn, {
        body: { action: "create_folder", org_id: orgId, folder_id: currentFolderId, folder_name: newSubfolderName.trim() },
      });
      toast.success("Folder created");
      setNewSubfolderName("");
      setShowNewSubfolder(false);
      loadFolderContents(currentFolderId);
    } catch { toast.error("Failed to create folder"); }
    finally { setCreatingSubfolder(false); }
  };

  const handleDeleteFile = async (file: StorageFile) => {
    if (!window.confirm(`Delete "${file.name}"? This cannot be undone.`)) return;
    try {
      if (provider === "dropbox") {
        await supabase.functions.invoke(proxyFn, { body: { action: "delete_files", org_id: orgId, file_paths: [file.path_lower || file.id] } });
      } else {
        await supabase.functions.invoke(proxyFn, { body: { action: "delete_files", org_id: orgId, file_ids: [file.id] } });
      }
      toast.success("File deleted");
      setFiles(prev => prev.filter(f => f.id !== file.id));
    } catch { toast.error("Delete failed"); }
  };

  // --- Renders ---

  if (loadingInit) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  if (!connected) {
    return (
      <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
        <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">No storage integration connected</p>
        <p className="text-xs text-muted-foreground">Connect Google Drive or Dropbox in Settings → Integrations to use cloud file storage.</p>
      </div>
    );
  }

  // --- No event folder yet: show "Create Event Folder" button ---
  if (!eventFolder) {
    return (
      <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
        <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">No file folder for this event</p>
        <p className="text-xs text-muted-foreground mb-4">
          Create an event folder in {providerLabel} to start organizing files. This will create an "Events/{tripName || "Event"}" folder automatically.
        </p>
        <Button size="sm" onClick={handleCreateEventFolder} disabled={creating} className="gap-1.5">
          {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Create Event Folder
        </Button>
      </div>
    );
  }

  // --- Sidebar tree node renderer ---
  const renderFolderNode = (folder: StorageFolder, parentChain: BreadcrumbItem[], depth: number) => {
    const isExpanded = expandedFolders.has(folder.id);
    const isActive = currentFolderId === folder.id;
    const isDragOver = dragOverFolder === folder.id;
    const children = treeChildren[folder.id] || [];
    const isLoadingKids = loadingTree.has(folder.id);
    const nextChain = [...parentChain, { id: folder.id, name: folder.name }];

    return (
      <div key={folder.id}>
        <div
          className={cn(
            "group flex items-center gap-1 pr-1 rounded-md transition-colors",
            isActive && "bg-primary/10",
            isDragOver && "bg-primary/20 ring-1 ring-primary",
            !isActive && !isDragOver && "hover:bg-muted/60",
          )}
          style={{ paddingLeft: `${depth * 12}px` }}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverFolder(folder.id); }}
          onDragLeave={() => setDragOverFolder(prev => prev === folder.id ? null : prev)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverFolder(null);
            const fileId = e.dataTransfer.getData("application/x-file-id");
            if (!fileId || folder.id === currentFolderId) return;
            const file = files.find(f => f.id === fileId);
            if (file) handleMoveFile(file, folder.id, folder.name);
          }}
        >
          <button
            onClick={() => toggleExpand(folder.id)}
            className="p-0.5 hover:bg-muted rounded shrink-0"
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
          <button
            onClick={() => buildBreadcrumbsTo(folder.id, folder.name, parentChain)}
            className="flex items-center gap-1.5 flex-1 min-w-0 py-1 text-left"
          >
            <FolderIcon className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-primary" : "text-amber-500")} />
            <span className={cn("text-xs truncate", isActive ? "font-semibold text-foreground" : "text-foreground")}>{folder.name}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-muted rounded shrink-0" onClick={(e) => e.stopPropagation()}>
                <MoreHorizontal className="w-3 h-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setRenameTarget({ id: folder.id, name: folder.name, isFolder: true }); setRenameValue(folder.name); }}>
                <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleDeleteFolder(folder.id, folder.name)} className="text-destructive">
                <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {isExpanded && (
          <div>
            {isLoadingKids && <div className="pl-6 py-1"><Loader2 className="w-3 h-3 animate-spin text-muted-foreground" /></div>}
            {children.map(child => renderFolderNode(child, nextChain, depth + 1))}
            {!isLoadingKids && children.length === 0 && (
              <div className="text-[11px] text-muted-foreground italic" style={{ paddingLeft: `${(depth + 1) * 12 + 16}px` }}>
                No subfolders
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // --- Event folder browser: sidebar + content ---
  return (
    <div className="flex flex-col md:flex-row gap-4 min-h-[400px]">
      {/* Sidebar: persistent folder tree */}
      <aside className="w-full md:w-64 shrink-0 border border-border rounded-lg bg-background p-2 max-h-[600px] overflow-y-auto">
        <div className="flex items-center justify-between mb-2 px-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Folders</p>
          <Button variant="ghost" size="sm" className="h-6 px-1.5 gap-1" onClick={() => setShowNewSubfolder(!showNewSubfolder)} title="New subfolder in current folder">
            <FolderPlus className="w-3 h-3" />
          </Button>
        </div>
        {eventFolder && renderFolderNode({ id: eventFolder.folder_id, name: eventFolder.folder_name || "Files" }, [], 0)}
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <div className="flex items-center gap-1 text-sm min-w-0 overflow-x-auto scrollbar-hide">
            {breadcrumbs.map((b, i) => (
              <span key={b.id} className="flex items-center gap-1 shrink-0">
                {i > 0 && <span className="text-muted-foreground">/</span>}
                <button
                  onClick={() => navigateBreadcrumb(i)}
                  className={cn(
                    "transition-colors whitespace-nowrap",
                    i === breadcrumbs.length - 1
                      ? "text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {b.name}
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pendingNotifyFiles.length > 0 && (
              <Button
                size="sm"
                onClick={openNotifyDialog}
                className="gap-1.5 bg-[#e2dad4] text-[#131919] hover:bg-[#d4c9c1] border border-[#c9bdb4]"
              >
                <Mail className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Notify Clients of New Files</span>
                <span className="sm:hidden">Notify</span>
                <span className="ml-1 inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-[#131919] text-white text-[10px] font-semibold">{pendingNotifyFiles.length}</span>
              </Button>
            )}
            <div className="inline-flex rounded-md border border-border overflow-hidden">
              <button
                onClick={() => setViewMode("list")}
                className={cn("p-1.5 transition-colors", viewMode === "list" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50")}
                aria-label="List view"
              ><ListIcon className="w-3.5 h-3.5" /></button>
              <button
                onClick={() => setViewMode("grid")}
                className={cn("p-1.5 transition-colors border-l border-border", viewMode === "grid" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50")}
                aria-label="Grid view"
              ><LayoutGrid className="w-3.5 h-3.5" /></button>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sort: {sortBy === "name" ? "Name" : sortBy === "modified" ? "Modified" : "Size"}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setSortBy("name")}>Name</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSortBy("modified")}>Modified</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setSortBy("size")}>Size</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" size="sm" onClick={() => setShowNewSubfolder(!showNewSubfolder)} className="gap-1.5">
              <FolderPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Folder</span>
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" disabled={!currentFolderId} onClick={() => setShowCreateDoc(true)}>
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Document</span>
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5 relative" disabled={uploading}>
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Upload</span>
              <input type="file" multiple onChange={handleUpload} className="absolute inset-0 opacity-0 cursor-pointer" disabled={uploading} />
            </Button>
            {provider === "google_drive" && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={sharing || !eventFolder?.folder_id}
                onClick={() => shareFolderWithClients(undefined, { silent: false })}
                title="Grant Editor access to all clients linked to this event"
              >
                {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Share with Clients</span>
              </Button>
            )}
          </div>
        </div>

        {showNewSubfolder && (
          <div className="flex items-center gap-2 mb-3 px-1">
            <input
              type="text"
              value={newSubfolderName}
              onChange={e => setNewSubfolderName(e.target.value)}
              placeholder="Folder name…"
              className="flex-1 h-8 px-3 text-sm rounded-md border border-border bg-background text-foreground"
              onKeyDown={e => e.key === "Enter" && handleCreateSubfolder()}
              autoFocus
            />
            <Button size="sm" onClick={handleCreateSubfolder} disabled={creatingSubfolder || !newSubfolderName.trim()}>
              {creatingSubfolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Create"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setShowNewSubfolder(false); setNewSubfolderName(""); }}>Cancel</Button>
          </div>
        )}

        {loadingContents ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : viewMode === "list" ? (
          <div className="border border-border rounded-lg divide-y divide-border bg-background">
            {folders.map(folder => (
              <div
                key={folder.id}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group",
                  dragOverFolder === folder.id && "bg-primary/10 ring-1 ring-primary"
                )}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverFolder(folder.id); }}
                onDragLeave={() => setDragOverFolder(prev => prev === folder.id ? null : prev)}
                onDrop={(e) => {
                  e.preventDefault(); setDragOverFolder(null);
                  const fileId = e.dataTransfer.getData("application/x-file-id");
                  const file = files.find(f => f.id === fileId);
                  if (file) handleMoveFile(file, folder.id, folder.name);
                }}
              >
                <button onClick={() => navigateToSubfolder(folder.id, folder.name)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="text-sm font-medium text-foreground truncate">{folder.name}</span>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer" title="Show this entire folder in the client portal">
                    <Eye className="w-3 h-3" />
                    <span className="hidden md:inline">All visible</span>
                    <Switch
                      checked={visibleIds.has(folder.id)}
                      onCheckedChange={(v) => handleVisibilityToggle({ id: folder.id, name: folder.name, mimeType: "application/vnd.google-apps.folder" }, v)}
                    />
                  </label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"><MoreHorizontal className="w-3.5 h-3.5" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => { setRenameTarget({ id: folder.id, name: folder.name, isFolder: true }); setRenameValue(folder.name); }}>
                        <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDeleteFolder(folder.id, folder.name)} className="text-destructive">
                        <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
            {sortedFiles.map(file => (
              <div
                key={file.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group"
                draggable
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("application/x-file-id", file.id); }}
              >
                {getFileIcon(file.name, file.mimeType)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatBytes(file.size)}
                    {file.modifiedTime && ` · ${format(parseISO(file.modifiedTime), "MMM d, yyyy")}`}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer" title="Show this file in the client portal">
                    <Eye className="w-3 h-3" />
                    <span className="hidden md:inline">Visible to client</span>
                    <Switch
                      checked={visibleIds.has(file.id)}
                      onCheckedChange={(v) => handleVisibilityToggle(file, v)}
                    />
                  </label>
                  <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="sm" onClick={() => handleDownload(file)} disabled={downloading === file.id} className="h-7 w-7 p-0">
                      {downloading === file.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0"><MoreHorizontal className="w-3.5 h-3.5" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleDownload(file)}><Download className="w-3.5 h-3.5 mr-2" /> Download</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setRenameTarget({ id: provider === "dropbox" ? (file.path_lower || file.id) : file.id, name: file.name, isFolder: false }); setRenameValue(file.name); }}>
                          <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteFile(file)} className="text-destructive"><Trash2 className="w-3.5 h-3.5 mr-2" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            ))}
            {folders.length === 0 && files.length === 0 && (
              <div className="py-12 text-center">
                <FolderOpen className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">This folder is empty</p>
                <p className="text-xs text-muted-foreground mt-1">Upload files or create subfolders to get started · Drag files onto a folder in the sidebar to move them</p>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {folders.map(folder => (
              <div
                key={folder.id}
                className={cn(
                  "group relative flex flex-col items-center justify-center p-4 rounded-lg border border-border bg-background hover:bg-muted/50 transition-colors aspect-square",
                  dragOverFolder === folder.id && "ring-2 ring-primary bg-primary/10"
                )}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverFolder(folder.id); }}
                onDragLeave={() => setDragOverFolder(prev => prev === folder.id ? null : prev)}
                onDrop={(e) => {
                  e.preventDefault(); setDragOverFolder(null);
                  const fileId = e.dataTransfer.getData("application/x-file-id");
                  const file = files.find(f => f.id === fileId);
                  if (file) handleMoveFile(file, folder.id, folder.name);
                }}
              >
                <button onClick={() => navigateToSubfolder(folder.id, folder.name)} className="flex flex-col items-center w-full">
                  <FolderOpen className="w-10 h-10 text-amber-500 mb-2" />
                  <span className="text-xs font-medium text-foreground text-center line-clamp-2">{folder.name}</span>
                </button>
                <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between px-1">
                  <span className="text-[9px] text-muted-foreground" title="All visible">All</span>
                  <Switch
                    checked={visibleIds.has(folder.id)}
                    onCheckedChange={(v) => handleVisibilityToggle({ id: folder.id, name: folder.name, mimeType: "application/vnd.google-apps.folder" }, v)}
                    className="scale-75"
                  />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-1 hover:bg-muted rounded transition-opacity"><MoreHorizontal className="w-3 h-3" /></button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => { setRenameTarget({ id: folder.id, name: folder.name, isFolder: true }); setRenameValue(folder.name); }}>
                      <Pencil className="w-3.5 h-3.5 mr-2" /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDeleteFolder(folder.id, folder.name)} className="text-destructive">
                      <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {sortedFiles.map(file => (
              <div
                key={file.id}
                draggable
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("application/x-file-id", file.id); }}
                className="group relative flex flex-col rounded-lg border border-border bg-background hover:shadow-sm transition-all overflow-hidden cursor-move"
              >
                <div className="flex items-center justify-center bg-muted/30 aspect-square">
                  <div className="scale-[2.5]">{getFileIcon(file.name, file.mimeType)}</div>
                </div>
                <div className="p-2 border-t border-border">
                  <p className="text-xs font-medium text-foreground truncate" title={file.name}>{file.name}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-[10px] text-muted-foreground">{formatBytes(file.size)}</span>
                    <Switch
                      checked={visibleIds.has(file.id)}
                      onCheckedChange={(v) => handleVisibilityToggle(file, v)}
                      className="scale-75"
                    />
                  </div>
                </div>
                <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                  <Button variant="secondary" size="sm" onClick={() => handleDownload(file)} disabled={downloading === file.id} className="h-6 w-6 p-0">
                    {downloading === file.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => { setRenameTarget({ id: provider === "dropbox" ? (file.path_lower || file.id) : file.id, name: file.name, isFolder: false }); setRenameValue(file.name); }} className="h-6 w-6 p-0">
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleDeleteFile(file)} className="h-6 w-6 p-0 text-destructive">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))}
            {folders.length === 0 && files.length === 0 && (
              <div className="col-span-full py-12 text-center">
                <FolderOpen className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">This folder is empty</p>
              </div>
            )}
          </div>
        )}

        {nextPageToken && !loadingContents && (
          <div className="text-center mt-3">
            <Button variant="outline" size="sm" onClick={() => loadFolderContents(currentFolderId!, nextPageToken)}>
              Load more files
            </Button>
          </div>
        )}
      </div>

      {/* Rename dialog */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" onClick={() => setRenameTarget(null)}>
          <div className="bg-card border border-border rounded-lg p-5 w-full max-w-sm mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-foreground mb-3">Rename {renameTarget.isFolder ? "folder" : "file"}</h3>
            <input
              type="text"
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") handleRename(); if (e.key === "Escape") setRenameTarget(null); }}
              className="w-full h-9 px-3 text-sm rounded-md border border-border bg-background text-foreground"
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="ghost" size="sm" onClick={() => setRenameTarget(null)}>Cancel</Button>
              <Button size="sm" onClick={handleRename} disabled={!renameValue.trim() || renameValue.trim() === renameTarget.name}>Save</Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Notify clients of new files</DialogTitle>
            <DialogDescription>
              {pendingNotifyFiles.length === 0
                ? "Select recipients below."
                : `${pendingNotifyFiles.length} file${pendingNotifyFiles.length === 1 ? "" : "s"} newly visible to clients.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Recipients</p>
              {notifyLoading ? (
                <div className="flex items-center justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
              ) : notifyContacts.length === 0 ? (
                <p className="text-sm text-muted-foreground py-2">No contacts linked to this event.</p>
              ) : (
                <div className="border border-border rounded-md divide-y divide-border max-h-56 overflow-y-auto">
                  {notifyContacts.map((c) => {
                    const name = `${c.first_name || ""} ${c.last_name || ""}`.trim() || c.email || "Unnamed";
                    const disabled = !c.email;
                    return (
                      <label key={c.id} className={cn("flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/50", disabled && "opacity-50 cursor-not-allowed")}>
                        <Checkbox
                          checked={notifySelected.has(c.id)}
                          disabled={disabled}
                          onCheckedChange={(v) => {
                            setNotifySelected((prev) => {
                              const s = new Set(prev);
                              if (v) s.add(c.id); else s.delete(c.id);
                              return s;
                            });
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate flex items-center gap-2">
                            {name}
                            {c.isPrimary && <span className="text-[10px] uppercase tracking-wide bg-muted px-1.5 py-0.5 rounded text-muted-foreground">Primary</span>}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{c.email || "No email on file"}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Personal note (optional)</p>
              <Textarea
                value={notifyNote}
                onChange={(e) => setNotifyNote(e.target.value)}
                placeholder="Add a short message…"
                rows={3}
                className="text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setNotifyOpen(false)} disabled={notifySending}>Cancel</Button>
            <Button size="sm" onClick={sendNotify} disabled={notifySending || notifySelected.size === 0} className="gap-1.5">
              {notifySending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CreateDriveDocumentDialog
        open={showCreateDoc}
        onOpenChange={setShowCreateDoc}
        orgId={orgId}
        destinationFolderId={currentFolderId}
        onCreated={() => currentFolderId && loadFolderContents(currentFolderId)}
      />
    </div>
  );
};

export default EventFilesStorage;
