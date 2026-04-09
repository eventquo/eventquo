import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import {
  Loader2, FolderOpen, FileText, Download, Upload, ArrowLeft,
  FolderPlus, File, Image, FileSpreadsheet, FileVideo, FileAudio,
  Trash2, MoreHorizontal,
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
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [files, setFiles] = useState<StorageFile[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [loadingContents, setLoadingContents] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);

  const proxyFn = provider === "dropbox" ? "dropbox-proxy" : "google-drive-proxy";
  const providerLabel = provider === "dropbox" ? "Dropbox" : "Google Drive";

  // Check connection
  useEffect(() => {
    if (!orgId) return;
    (async () => {
      setLoading(true);
      const { data: gConn } = await supabase
        .from("google_drive_connections")
        .select("id")
        .eq("org_id", orgId)
        .maybeSingle();
      if (gConn) {
        setConnected(true);
        setProvider("google_drive");
        setLoading(false);
        return;
      }
      const { data: dConn } = await supabase
        .from("dropbox_connections")
        .select("id")
        .eq("org_id", orgId)
        .maybeSingle();
      if (dConn) {
        setConnected(true);
        setProvider("dropbox");
        setLoading(false);
        return;
      }
      setConnected(false);
      setLoading(false);
    })();
  }, [orgId]);

  // Load root folders on connect
  useEffect(() => {
    if (connected && provider) loadRootFolders();
  }, [connected, provider]);

  const loadRootFolders = async () => {
    setLoadingContents(true);
    try {
      const { data } = await supabase.functions.invoke(proxyFn, {
        body: { action: "list_folders", org_id: orgId },
      });
      setFolders(data?.folders || []);
      setFiles([]);
      setBreadcrumbs([]);
      setCurrentFolderId(null);
    } catch {
      toast.error("Failed to load folders");
    } finally {
      setLoadingContents(false);
    }
  };

  const openFolder = async (folderId: string, folderName: string, pageToken?: string) => {
    setLoadingContents(true);
    try {
      const { data } = await supabase.functions.invoke(proxyFn, {
        body: { action: "list_all_contents", org_id: orgId, folder_id: folderId, page_token: pageToken || undefined },
      });
      if (!pageToken) {
        setFolders(data?.subfolders || []);
        setFiles(data?.files || []);
        setBreadcrumbs(prev => {
          const existing = prev.findIndex(b => b.id === folderId);
          if (existing >= 0) return prev.slice(0, existing + 1);
          return [...prev, { id: folderId, name: folderName }];
        });
        setCurrentFolderId(folderId);
      } else {
        setFiles(prev => [...prev, ...(data?.files || [])]);
      }
      setNextPageToken(data?.nextPageToken || null);
    } catch {
      toast.error("Failed to load folder contents");
    } finally {
      setLoadingContents(false);
    }
  };

  const goBack = () => {
    if (breadcrumbs.length <= 1) {
      loadRootFolders();
    } else {
      const parent = breadcrumbs[breadcrumbs.length - 2];
      setBreadcrumbs(prev => prev.slice(0, -1));
      openFolder(parent.id, parent.name);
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
      openFolder(currentFolderId, breadcrumbs[breadcrumbs.length - 1]?.name || "");
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDownload = async (file: StorageFile) => {
    setDownloading(file.id);
    try {
      const body: any = { action: "get_download_url", org_id: orgId, file_name: file.name };
      if (provider === "dropbox") {
        body.file_path = file.path_lower || file.id;
      } else {
        body.file_id = file.id;
      }
      const { data, error } = await supabase.functions.invoke(proxyFn, { body });
      if (error) throw error;
      // data is a Blob
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Download failed");
    } finally {
      setDownloading(null);
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      await supabase.functions.invoke(proxyFn, {
        body: { action: "create_folder", org_id: orgId, folder_id: currentFolderId || undefined, folder_name: newFolderName.trim() },
      });
      toast.success("Folder created");
      setNewFolderName("");
      setShowNewFolder(false);
      if (currentFolderId) {
        openFolder(currentFolderId, breadcrumbs[breadcrumbs.length - 1]?.name || "");
      } else {
        loadRootFolders();
      }
    } catch {
      toast.error("Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFile = async (file: StorageFile) => {
    if (!window.confirm(`Delete "${file.name}"? This cannot be undone.`)) return;
    try {
      if (provider === "dropbox") {
        await supabase.functions.invoke(proxyFn, {
          body: { action: "delete_files", org_id: orgId, file_paths: [file.path_lower || file.id] },
        });
      } else {
        await supabase.functions.invoke(proxyFn, {
          body: { action: "delete_files", org_id: orgId, file_ids: [file.id] },
        });
      }
      toast.success("File deleted");
      setFiles(prev => prev.filter(f => f.id !== file.id));
    } catch {
      toast.error("Delete failed");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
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

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {breadcrumbs.length > 0 && (
            <Button variant="ghost" size="sm" onClick={goBack} className="gap-1 -ml-2">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          )}
          <div className="flex items-center gap-1 text-sm">
            <button
              onClick={loadRootFolders}
              className="text-muted-foreground hover:text-foreground transition-colors font-medium"
            >
              {providerLabel}
            </button>
            {breadcrumbs.map((b, i) => (
              <span key={b.id} className="flex items-center gap-1">
                <span className="text-muted-foreground">/</span>
                <button
                  onClick={() => openFolder(b.id, b.name)}
                  className={cn(
                    "transition-colors",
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
        <div className="flex items-center gap-2">
          {currentFolderId && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowNewFolder(!showNewFolder)}
                className="gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                New Folder
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 relative"
                disabled={uploading}
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                Upload
                <input
                  type="file"
                  multiple
                  onChange={handleUpload}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  disabled={uploading}
                />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* New folder input */}
      {showNewFolder && (
        <div className="flex items-center gap-2 mb-4 px-1">
          <input
            type="text"
            value={newFolderName}
            onChange={e => setNewFolderName(e.target.value)}
            placeholder="Folder name…"
            className="flex-1 h-8 px-3 text-sm rounded-md border border-border bg-background text-foreground"
            onKeyDown={e => e.key === "Enter" && handleCreateFolder()}
            autoFocus
          />
          <Button size="sm" onClick={handleCreateFolder} disabled={creatingFolder || !newFolderName.trim()}>
            {creatingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Create"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setShowNewFolder(false); setNewFolderName(""); }}>Cancel</Button>
        </div>
      )}

      {loadingContents ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="border border-border rounded-lg divide-y divide-border bg-background">
          {/* Folders */}
          {folders.map(folder => (
            <button
              key={folder.id}
              onClick={() => openFolder(folder.id, folder.name)}
              className="flex items-center gap-3 w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-sm font-medium text-foreground truncate flex-1">{folder.name}</span>
            </button>
          ))}

          {/* Files */}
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
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDownload(file)}
                  disabled={downloading === file.id}
                  className="h-7 w-7 p-0"
                >
                  {downloading === file.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => handleDownload(file)}>
                      <Download className="w-3.5 h-3.5 mr-2" /> Download
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDeleteFile(file)} className="text-destructive">
                      <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}

          {/* Empty state */}
          {folders.length === 0 && files.length === 0 && (
            <div className="py-12 text-center">
              <FolderOpen className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                {currentFolderId ? "This folder is empty" : "No folders found"}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Load more */}
      {nextPageToken && !loadingContents && (
        <div className="text-center mt-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => openFolder(currentFolderId!, breadcrumbs[breadcrumbs.length - 1]?.name || "", nextPageToken)}
          >
            Load more files
          </Button>
        </div>
      )}
    </div>
  );
};

export default EventFilesStorage;
