import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Loader2, FolderOpen, FileText, Download, Upload, ArrowLeft,
  FolderPlus, File, Image, FileSpreadsheet, FileVideo, FileAudio,
  Trash2, MoreHorizontal, Plus, LayoutGrid, List as ListIcon, ArrowUpDown, Eye, UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFileVisibility } from "@/hooks/useFileVisibility";
import CreateDriveDocumentDialog from "@/components/admin/CreateDriveDocumentDialog";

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

const ContactFilesStorage = ({ clientId, contactName }: { clientId: string; contactName?: string }) => {
  const { orgId } = useOrgId();
  const [provider, setProvider] = useState<StorageProvider>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);

  const [contactFolder, setContactFolder] = useState<FileFolderRecord | null>(null);
  const [creating, setCreating] = useState(false);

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

  const visibilityScope = orgId ? { kind: "client" as const, clientId, orgId } : null;
  const { visibleIds, toggle: toggleVisibility } = useFileVisibility(visibilityScope, provider);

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
  }, [orgId, clientId]);

  const checkConnection = async () => {
    setLoadingInit(true);
    try {
      const { data: gConn } = await supabase
        .from("google_drive_connections").select("id").eq("org_id", orgId!).maybeSingle();
      if (gConn) { setConnected(true); setProvider("google_drive"); await loadContactFolder("google_drive"); return; }
      const { data: dConn } = await supabase
        .from("dropbox_connections").select("id").eq("org_id", orgId!).maybeSingle();
      if (dConn) { setConnected(true); setProvider("dropbox"); await loadContactFolder("dropbox"); return; }
      setConnected(false);
    } catch { /* ignore */ } finally { setLoadingInit(false); }
  };

  const loadContactFolder = async (prov: string) => {
    const { data } = await supabase
      .from("client_file_folders" as any)
      .select("id, folder_id, folder_name, created_at, provider")
      .eq("client_id", clientId)
      .eq("org_id", orgId!)
      .limit(1)
      .maybeSingle();
    const record = data as unknown as FileFolderRecord | null;
    setContactFolder(record);
    if (record) {
      setCurrentFolderId(record.folder_id);
      setBreadcrumbs([{ id: record.folder_id, name: record.folder_name || "Files" }]);
      loadFolderContents(record.folder_id, undefined, prov === "dropbox" ? "dropbox-proxy" : "google-drive-proxy");
    }
  };

  const handleCreateContactFolder = async () => {
    if (!orgId) return;
    setCreating(true);
    const fn = proxyFn;
    const folderName = contactName || "Untitled Contact";

    try {
      // Step 1: List root folders to find "Contacts"
      const { data: rootData, error: rootErr } = await supabase.functions.invoke(fn, {
        body: { action: "list_folders", org_id: orgId },
      });
      if (rootErr) throw rootErr;
      if (rootData?.error) throw new Error(rootData.error);

      const rootFolders: StorageFolder[] = rootData?.folders || [];
      let contactsFolder = rootFolders.find(
        (f) => f.name.toLowerCase() === "contacts"
      );

      // Step 2: Create "Contacts" folder if it doesn't exist
      if (!contactsFolder) {
        const { data: createData, error: createErr } = await supabase.functions.invoke(fn, {
          body: { action: "create_folder", org_id: orgId, folder_name: "Contacts" },
        });
        if (createErr) throw createErr;
        if (createData?.error) throw new Error(createData.error);
        contactsFolder = { id: createData.id, name: createData.name || "Contacts" };
      }

      // Step 3: Create the contact-named subfolder inside "Contacts"
      const { data: contactData, error: contactErr } = await supabase.functions.invoke(fn, {
        body: { action: "create_folder", org_id: orgId, folder_id: contactsFolder!.id, folder_name: folderName },
      });
      if (contactErr) throw contactErr;
      if (contactData?.error) throw new Error(contactData.error);

      // Step 4: Save the reference
      await supabase.from("client_file_folders" as any).insert({
        client_id: clientId,
        org_id: orgId,
        folder_id: contactData.id,
        folder_name: folderName,
        provider: provider || "google_drive",
      } as any);

      toast.success(`Folder "${folderName}" created in ${providerLabel}`);
      await loadContactFolder(provider || "google_drive");
      if ((provider || "google_drive") === "google_drive") {
        shareFolderWithContact(contactData.id, { silent: true });
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to create contact folder");
    } finally {
      setCreating(false);
    }
  };

  const [sharing, setSharing] = useState(false);
  const shareFolderWithContact = useCallback(async (folderIdToShare?: string, opts?: { silent?: boolean }) => {
    if (provider && provider !== "google_drive") return;
    const fid = folderIdToShare || contactFolder?.folder_id;
    if (!fid || !orgId) return;
    setSharing(true);
    try {
      const { data: c } = await supabase.from("clients").select("email").eq("id", clientId).maybeSingle();
      const email = (c as any)?.email as string | null;
      if (!email || !email.includes("@")) {
        if (!opts?.silent) toast.info("This contact has no email address");
        return;
      }
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "share_folder", org_id: orgId, folder_id: fid, emails: [email], role: "writer", notify: false },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const shared = (data as any)?.shared ?? 0;
      if (!opts?.silent) toast.success(shared > 0 ? `Shared folder with ${email} as Editor` : "Failed to share with contact");
    } catch (e: any) {
      if (!opts?.silent) toast.error(e?.message || "Failed to share folder");
    } finally {
      setSharing(false);
    }
  }, [provider, contactFolder?.folder_id, orgId, clientId]);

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

  const goBackFolder = () => {
    if (breadcrumbs.length <= 1) return;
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

  if (!contactFolder) {
    return (
      <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
        <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">No file folder for this contact</p>
        <p className="text-xs text-muted-foreground mb-4">
          Create a contact folder in {providerLabel} to start organizing files. This will create a "Contacts/{contactName || "Contact"}" folder automatically.
        </p>
        <Button size="sm" onClick={handleCreateContactFolder} disabled={creating} className="gap-1.5">
          {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Create Contact Folder
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 min-w-0">
          {breadcrumbs.length > 1 && (
            <Button variant="ghost" size="sm" onClick={goBackFolder} className="gap-1 -ml-2 shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          )}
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
              disabled={sharing || !contactFolder?.folder_id}
              onClick={() => shareFolderWithContact(undefined, { silent: false })}
              title="Grant Editor access to this contact"
            >
              {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Share with Contact</span>
            </Button>
          )}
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
      ) : viewMode === "list" ? (
        <div className="border border-border rounded-lg divide-y divide-border bg-background">
          {folders.map(folder => (
            <div key={folder.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group">
              <button
                onClick={() => navigateToSubfolder(folder.id, folder.name)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left"
              >
                <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-sm font-medium text-foreground truncate">{folder.name}</span>
              </button>
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer shrink-0" title="Show this entire folder in the client portal">
                <Eye className="w-3 h-3" />
                <span className="hidden md:inline">All visible</span>
                <Switch
                  checked={visibleIds.has(folder.id)}
                  onCheckedChange={(v) => toggleVisibility(folder.id, v, { name: folder.name, mimeType: "application/vnd.google-apps.folder" }).catch(() => toast.error("Failed to update visibility"))}
                />
              </label>
            </div>
          ))}
          {sortedFiles.map(file => (
            <div key={file.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group">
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
                    onCheckedChange={(v) => toggleVisibility(file.id, v, { name: file.name, mimeType: file.mimeType }).catch(() => toast.error("Failed to update visibility"))}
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
              <p className="text-xs text-muted-foreground mt-1">Upload files or create subfolders to get started</p>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {folders.map(folder => (
            <div
              key={folder.id}
              className="group relative flex flex-col items-center justify-center p-4 rounded-lg border border-border bg-background hover:bg-muted/50 transition-colors aspect-square"
            >
              <button onClick={() => navigateToSubfolder(folder.id, folder.name)} className="flex flex-col items-center w-full">
                <FolderOpen className="w-10 h-10 text-amber-500 mb-2" />
                <span className="text-xs font-medium text-foreground text-center line-clamp-2">{folder.name}</span>
              </button>
              <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between px-1">
                <span className="text-[9px] text-muted-foreground">All</span>
                <Switch
                  checked={visibleIds.has(folder.id)}
                  onCheckedChange={(v) => toggleVisibility(folder.id, v, { name: folder.name, mimeType: "application/vnd.google-apps.folder" }).catch(() => toast.error("Failed to update visibility"))}
                  className="scale-75"
                />
              </div>
            </div>
          ))}
          {sortedFiles.map(file => (
            <div key={file.id} className="group relative flex flex-col rounded-lg border border-border bg-background hover:shadow-sm transition-all overflow-hidden">
              <div className="flex items-center justify-center bg-muted/30 aspect-square">
                <div className="scale-[2.5]">{getFileIcon(file.name, file.mimeType)}</div>
              </div>
              <div className="p-2 border-t border-border">
                <p className="text-xs font-medium text-foreground truncate" title={file.name}>{file.name}</p>
                <div className="flex items-center justify-between mt-1.5">
                  <span className="text-[10px] text-muted-foreground">{formatBytes(file.size)}</span>
                  <Switch
                    checked={visibleIds.has(file.id)}
                    onCheckedChange={(v) => toggleVisibility(file.id, v, { name: file.name, mimeType: file.mimeType }).catch(() => toast.error("Failed to update visibility"))}
                    className="scale-75"
                  />
                </div>
              </div>
              <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                <Button variant="secondary" size="sm" onClick={() => handleDownload(file)} disabled={downloading === file.id} className="h-6 w-6 p-0">
                  {downloading === file.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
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

export default ContactFilesStorage;
