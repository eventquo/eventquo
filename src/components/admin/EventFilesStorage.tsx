import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import {
  Loader2, FolderOpen, FileText, Download, Upload, ArrowLeft,
  FolderPlus, File, Image, FileSpreadsheet, FileVideo, FileAudio,
  Trash2, MoreHorizontal, Plus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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

const EventFilesStorage = ({ tripId }: { tripId: string }) => {
  const { orgId } = useOrgId();
  const [provider, setProvider] = useState<StorageProvider>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);

  // Event folder records
  const [fileFolders, setFileFolders] = useState<FileFolderRecord[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creating, setCreating] = useState(false);

  // Existing folder picker
  const [showExistingPicker, setShowExistingPicker] = useState(false);
  const [existingFolders, setExistingFolders] = useState<StorageFolder[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Active folder browser
  const [activeFolder, setActiveFolder] = useState<FileFolderRecord | null>(null);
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
      if (gConn) { setConnected(true); setProvider("google_drive"); await loadFileFolders(); return; }
      const { data: dConn } = await supabase
        .from("dropbox_connections").select("id").eq("org_id", orgId!).maybeSingle();
      if (dConn) { setConnected(true); setProvider("dropbox"); await loadFileFolders(); return; }
      setConnected(false);
    } catch { /* ignore */ } finally { setLoadingInit(false); }
  };

  const loadFileFolders = async () => {
    const { data } = await supabase
      .from("trip_file_folders" as any)
      .select("id, folder_id, folder_name, created_at, provider")
      .eq("trip_id", tripId)
      .eq("org_id", orgId!)
      .order("created_at", { ascending: false });
    setFileFolders((data as any[]) || []);
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || !orgId) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke(proxyFn, {
        body: { action: "create_folder", org_id: orgId, folder_name: newFolderName.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      await supabase.from("trip_file_folders" as any).insert({
        trip_id: tripId,
        org_id: orgId,
        folder_id: data.id,
        folder_name: newFolderName.trim(),
        provider: provider || "google_drive",
      } as any);
      toast.success(`Folder "${newFolderName.trim()}" created`);
      setNewFolderName("");
      setShowCreate(false);
      await loadFileFolders();
    } catch (e: any) {
      toast.error(e.message || "Failed to create folder");
    } finally { setCreating(false); }
  };

  const handleLinkExisting = async (folder: StorageFolder) => {
    try {
      await supabase.from("trip_file_folders" as any).insert({
        trip_id: tripId,
        org_id: orgId,
        folder_id: folder.id,
        folder_name: folder.name,
        provider: provider || "google_drive",
      } as any);
      toast.success(`Folder "${folder.name}" linked`);
      setShowExistingPicker(false);
      await loadFileFolders();
    } catch {
      toast.error("Failed to link folder");
    }
  };

  const loadExistingFolders = async () => {
    setLoadingExisting(true);
    try {
      const { data } = await supabase.functions.invoke(proxyFn, {
        body: { action: "list_folders", org_id: orgId },
      });
      setExistingFolders(data?.folders || []);
    } catch {
      toast.error("Failed to load folders");
    } finally { setLoadingExisting(false); }
  };

  const unlinkFolder = async (record: FileFolderRecord) => {
    if (!window.confirm(`Unlink "${record.folder_name}"? Files remain in ${providerLabel}.`)) return;
    await supabase.from("trip_file_folders" as any).delete().eq("id", record.id);
    toast.success("Folder unlinked");
    await loadFileFolders();
  };

  // --- Folder browser (drill-in) ---
  const openFileFolder = (record: FileFolderRecord) => {
    setActiveFolder(record);
    setCurrentFolderId(record.folder_id);
    setBreadcrumbs([{ id: record.folder_id, name: record.folder_name || "Files" }]);
    loadFolderContents(record.folder_id);
  };

  const loadFolderContents = async (folderId: string, pageToken?: string) => {
    setLoadingContents(true);
    try {
      const { data } = await supabase.functions.invoke(proxyFn, {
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

  const goBackFolder = () => {
    if (breadcrumbs.length <= 1) {
      setActiveFolder(null);
      return;
    }
    const parent = breadcrumbs[breadcrumbs.length - 2];
    setBreadcrumbs(prev => prev.slice(0, -1));
    setCurrentFolderId(parent.id);
    loadFolderContents(parent.id);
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

  // --- Active folder browser ---
  if (activeFolder) {
    return (
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="sm" onClick={goBackFolder} className="gap-1 -ml-2 shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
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
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => setShowNewSubfolder(!showNewSubfolder)} className="gap-1.5">
              <FolderPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Folder</span>
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5 relative" disabled={uploading}>
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Upload</span>
              <input type="file" multiple onChange={handleUpload} className="absolute inset-0 opacity-0 cursor-pointer" disabled={uploading} />
            </Button>
          </div>
        </div>

        {showNewSubfolder && (
          <div className="flex items-center gap-2 mb-4 px-1">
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
        ) : (
          <div className="border border-border rounded-lg divide-y divide-border bg-background">
            {folders.map(folder => (
              <button
                key={folder.id}
                onClick={() => navigateToSubfolder(folder.id, folder.name)}
                className="flex items-center gap-3 w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-sm font-medium text-foreground truncate flex-1">{folder.name}</span>
              </button>
            ))}
            {files.map(file => (
              <div key={file.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group">
                {getFileIcon(file.name, file.mimeType)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatBytes(file.size)}
                    {file.modifiedTime && ` · ${format(parseISO(file.modifiedTime), "MMM d, yyyy")}`}
                  </p>
                </div>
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
                      <DropdownMenuItem onClick={() => handleDeleteFile(file)} className="text-destructive"><Trash2 className="w-3.5 h-3.5 mr-2" /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
            {folders.length === 0 && files.length === 0 && (
              <div className="py-12 text-center">
                <FolderOpen className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">This folder is empty</p>
                <p className="text-xs text-muted-foreground mt-1">Upload files or create subfolders to get started</p>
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
    );
  }

  // --- Folder list (gallery-style) ---
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-foreground">Event Files</h3>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => { setShowExistingPicker(true); loadExistingFolders(); }} className="gap-1.5">
            <FolderOpen className="w-3.5 h-3.5" /> Link Existing
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Create Event Folder
          </Button>
        </div>
      </div>

      {/* Create new folder input */}
      {showCreate && (
        <div className="flex items-center gap-2 mb-4 p-3 rounded-lg border border-border bg-muted/30">
          <FolderPlus className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            type="text"
            value={newFolderName}
            onChange={e => setNewFolderName(e.target.value)}
            placeholder="Event folder name…"
            className="flex-1 h-8 px-3 text-sm rounded-md border border-border bg-background text-foreground"
            onKeyDown={e => e.key === "Enter" && handleCreateFolder()}
            autoFocus
          />
          <Button size="sm" onClick={handleCreateFolder} disabled={creating || !newFolderName.trim()}>
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Create"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setShowCreate(false); setNewFolderName(""); }}>Cancel</Button>
        </div>
      )}

      {/* Existing folder picker */}
      {showExistingPicker && (
        <div className="mb-4 p-3 rounded-lg border border-border bg-muted/30">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-foreground">Select a folder from {providerLabel}</p>
            <Button size="sm" variant="ghost" onClick={() => setShowExistingPicker(false)}>Cancel</Button>
          </div>
          {loadingExisting ? (
            <div className="flex items-center justify-center py-6"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
          ) : existingFolders.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">No folders found</p>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-background divide-y divide-border">
              {existingFolders.map(f => (
                <button
                  key={f.id}
                  onClick={() => handleLinkExisting(f)}
                  className="flex items-center gap-3 w-full px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                >
                  <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="text-sm text-foreground truncate">{f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Folder cards */}
      {fileFolders.length === 0 && !showCreate && !showExistingPicker ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No file folders yet</p>
          <p className="text-xs text-muted-foreground mb-4">Create an event folder in {providerLabel} to start organizing files for this event.</p>
          <Button size="sm" onClick={() => setShowCreate(true)} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Create Event Folder
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fileFolders.map(record => (
            <button
              key={record.id}
              onClick={() => openFileFolder(record)}
              className="group relative flex items-center gap-3 p-4 rounded-xl border border-border bg-card hover:bg-muted/50 transition-colors text-left"
            >
              <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center shrink-0">
                <FolderOpen className="w-5 h-5 text-amber-500" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{record.folder_name || "Untitled"}</p>
                <p className="text-[11px] text-muted-foreground">{format(parseISO(record.created_at), "MMM d, yyyy")}</p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
                  <div className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-muted transition-colors opacity-0 group-hover:opacity-100 shrink-0">
                    <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onClick={e => e.stopPropagation()}>
                  <DropdownMenuItem onClick={() => unlinkFolder(record)} className="text-destructive">
                    <Trash2 className="w-3.5 h-3.5 mr-2" /> Unlink Folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default EventFilesStorage;
