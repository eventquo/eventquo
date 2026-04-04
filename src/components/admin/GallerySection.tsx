import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Images, Download, Heart, FolderOpen, Grid3x3, LayoutGrid, Loader2, ChevronDown, ChevronRight, Check, ArrowLeft, FolderPlus, Upload, Plus, Trash2, CheckSquare, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  thumbnailUrl: string | null;
  downloadUrl: string | null;
  width?: number;
  height?: number;
}

interface DriveFolder {
  id: string;
  name: string;
  thumbnailUrl?: string | null;
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

const GallerySection = ({ tripId }: { tripId: string }) => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<"grid" | "masonry">("grid");
  const [thumbSize, setThumbSize] = useState<"sm" | "md" | "lg">("md");
  const [connected, setConnected] = useState<boolean | null>(null);
  const [folderLinked, setFolderLinked] = useState(false);
  const [rootFolderId, setRootFolderId] = useState<string | null>(null);
  const [rootFolderName, setRootFolderName] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([]);
  const [subfolders, setSubfolders] = useState<DriveFolder[]>([]);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    checkSetup();
  }, [orgId, tripId]);

  const checkSetup = async () => {
    setLoading(true);
    try {
      const { data: conn } = await supabase
        .from("google_drive_connections")
        .select("id")
        .eq("org_id", orgId!)
        .maybeSingle();

      setConnected(!!conn);
      if (!conn) { setLoading(false); return; }

      const { data: folder } = await supabase
        .from("gallery_folders")
        .select("folder_id, folder_name")
        .eq("trip_id", tripId)
        .eq("org_id", orgId!)
        .maybeSingle();

      if (folder) {
        setFolderLinked(true);
        setRootFolderId(folder.folder_id);
        setRootFolderName(folder.folder_name);
        setCurrentFolderId(folder.folder_id);
        setBreadcrumb([{ id: folder.folder_id, name: folder.folder_name }]);
        await loadContents(folder.folder_id);
        await loadFavorites();
      } else {
        setLoading(false);
      }
    } catch (e) {
      console.error(e);
      setLoading(false);
    }
  };

  const loadContents = async (fId: string, pageToken?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_contents", org_id: orgId, folder_id: fId, page_token: pageToken },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (pageToken) {
        setFiles(prev => [...prev, ...(data.files || [])]);
      } else {
        setSubfolders(data.subfolders || []);
        setFiles(data.files || []);
      }
      setNextPageToken(data.nextPageToken || null);
    } catch (e: any) {
      toast.error(e.message || "Failed to load gallery");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const navigateToFolder = async (folder: DriveFolder) => {
    setLoading(true);
    setCurrentFolderId(folder.id);
    setBreadcrumb(prev => [...prev, { id: folder.id, name: folder.name }]);
    setFiles([]);
    setSubfolders([]);
    setNextPageToken(null);
    await loadContents(folder.id);
  };

  const navigateToBreadcrumb = async (index: number) => {
    const target = breadcrumb[index];
    if (target.id === currentFolderId) return;
    setLoading(true);
    setCurrentFolderId(target.id);
    setBreadcrumb(prev => prev.slice(0, index + 1));
    setFiles([]);
    setSubfolders([]);
    setNextPageToken(null);
    await loadContents(target.id);
  };

  const loadFavorites = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("gallery_favorites")
      .select("file_id")
      .eq("trip_id", tripId)
      .eq("user_id", user.id);
    if (data) setFavorites(new Set(data.map(f => f.file_id)));
  };

  const toggleFavorite = async (fileId: string) => {
    if (!user || !orgId) return;
    const isFav = favorites.has(fileId);
    const newFavs = new Set(favorites);
    if (isFav) {
      newFavs.delete(fileId);
      setFavorites(newFavs);
      await supabase
        .from("gallery_favorites")
        .delete()
        .eq("trip_id", tripId)
        .eq("file_id", fileId)
        .eq("user_id", user.id);
    } else {
      newFavs.add(fileId);
      setFavorites(newFavs);
      await supabase
        .from("gallery_favorites")
        .insert({ trip_id: tripId, org_id: orgId, file_id: fileId, user_id: user.id });
    }
  };

  const handleDownload = async (file: DriveFile) => {
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/google-drive-proxy`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({ action: "get_download_url", org_id: orgId, file_id: file.id, file_name: file.name }),
        }
      );
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e.message || "Failed to download file");
    }
  };

  const toggleFileSelection = (fileId: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId); else next.add(fileId);
      return next;
    });
  };

  const selectAllFiles = () => setSelectedFiles(new Set(files.map(f => f.id)));
  const clearSelection = () => setSelectedFiles(new Set());

  const handleDeleteSelected = async () => {
    if (selectedFiles.size === 0 || !orgId) return;
    if (!confirm(`Delete ${selectedFiles.size} file(s) from Google Drive? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "delete_files", org_id: orgId, file_ids: Array.from(selectedFiles) },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const failCount = data?.failed?.length || 0;
      toast.success(`Deleted ${selectedFiles.size - failCount} file(s)${failCount ? `, ${failCount} failed` : ""}`);
      setSelectedFiles(new Set());
      setLoading(true);
      await loadContents(currentFolderId!);
    } catch (e: any) {
      toast.error(e.message || "Failed to delete files");
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || !currentFolderId || !orgId) return;
    setCreatingFolder(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "create_folder", org_id: orgId, folder_id: currentFolderId, folder_name: newFolderName.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Folder "${newFolderName.trim()}" created`);
      setNewFolderName("");
      setShowNewFolder(false);
      // Refresh contents
      setLoading(true);
      await loadContents(currentFolderId);
    } catch (e: any) {
      toast.error(e.message || "Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !currentFolderId || !orgId) return;
    setUploading(true);
    const total = fileList.length;
    let uploaded = 0;
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const { data: { session } } = await supabase.auth.getSession();
      for (const file of Array.from(fileList)) {
        setUploadProgress(`Uploading ${++uploaded}/${total}: ${file.name}`);
        const formData = new FormData();
        formData.append("action", "upload_file");
        formData.append("org_id", orgId);
        formData.append("folder_id", currentFolderId);
        formData.append("file", file);
        const res = await fetch(
          `https://${projectId}.supabase.co/functions/v1/google-drive-proxy`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${session?.access_token}` },
            body: formData,
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Failed to upload ${file.name}`);
        }
      }
      toast.success(`${total} file${total > 1 ? "s" : ""} uploaded`);
      // Refresh contents
      setLoading(true);
      await loadContents(currentFolderId);
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress("");
      e.target.value = "";
    }
  };

  const openFolderPicker = async () => {
    setShowFolderPicker(true);
    setLoadingFolders(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_folders", org_id: orgId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setFolders(data.folders || []);
    } catch (e: any) {
      toast.error(e.message || "Failed to load folders");
    } finally {
      setLoadingFolders(false);
    }
  };

  const selectFolder = async (folder: DriveFolder) => {
    try {
      await supabase.from("gallery_folders").delete().eq("trip_id", tripId).eq("org_id", orgId!);
      const { error: insertErr } = await supabase.from("gallery_folders").insert({
        trip_id: tripId,
        org_id: orgId!,
        folder_id: folder.id,
        folder_name: folder.name,
      });
      if (insertErr) throw insertErr;
      setRootFolderId(folder.id);
      setRootFolderName(folder.name);
      setCurrentFolderId(folder.id);
      setBreadcrumb([{ id: folder.id, name: folder.name }]);
      setFolderLinked(true);
      setShowFolderPicker(false);
      setLoading(true);
      await loadContents(folder.id);
      await loadFavorites();
      toast.success(`Gallery linked to "${folder.name}"`);
    } catch (e: any) {
      toast.error(e.message || "Failed to link folder");
    }
  };

  // Not connected state
  if (connected === false) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Images className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">Gallery</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
          Connect your Google Drive in Settings → Integrations to display a photo gallery for this event.
        </p>
        <Button variant="outline" onClick={() => window.location.href = "/admin/settings?section=connections"}>
          Go to Settings
        </Button>
      </div>
    );
  }

  // Connected but no folder linked
  if (connected && !folderLinked && !loading) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <FolderOpen className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">Select a Gallery Folder</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
          Choose a Google Drive folder to display as the photo gallery for this event.
        </p>
        <Button onClick={openFolderPicker} className="gap-2">
          <FolderOpen className="w-4 h-4" /> Choose Folder
        </Button>

        {showFolderPicker && (
          <div className="mt-6 max-w-md mx-auto text-left border border-border rounded-xl p-4 bg-card">
            <h4 className="text-sm font-semibold mb-3">Your Google Drive Folders</h4>
            {loadingFolders ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading folders…
              </div>
            ) : folders.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No folders found in your Drive.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-1">
                {folders.map(f => (
                  <button
                    key={f.id}
                    onClick={() => selectFolder(f)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted transition-colors text-sm flex items-center gap-2"
                  >
                    <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Images className="w-5 h-5 text-primary" /> Gallery
          </h2>
          {/* Breadcrumb navigation */}
          <div className="flex items-center gap-1 mt-1 flex-wrap">
            {breadcrumb.map((crumb, idx) => (
              <span key={crumb.id} className="flex items-center gap-1 text-xs">
                {idx > 0 && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
                <button
                  onClick={() => navigateToBreadcrumb(idx)}
                  className={cn(
                    "hover:underline transition-colors",
                    idx === breadcrumb.length - 1
                      ? "text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {crumb.name}
                </button>
              </span>
            ))}
            <span className="text-xs text-muted-foreground ml-1">
              · {subfolders.length > 0 ? `${subfolders.length} folders, ` : ""}{files.length} photos
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setShowNewFolder(true)} className="gap-1.5 text-xs">
            <FolderPlus className="w-3.5 h-3.5" /> New Folder
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs relative" disabled={uploading}>
            <Upload className="w-3.5 h-3.5" /> {uploading ? uploadProgress : "Upload"}
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleUploadFiles}
              className="absolute inset-0 opacity-0 cursor-pointer"
              disabled={uploading}
            />
          </Button>
          <Button variant="outline" size="sm" onClick={openFolderPicker} className="gap-1.5 text-xs">
            <FolderOpen className="w-3.5 h-3.5" /> Change Root
          </Button>
          <div className="flex rounded-lg border border-border overflow-hidden text-xs">
            {(["sm", "md", "lg"] as const).map(size => (
              <button
                key={size}
                onClick={() => setThumbSize(size)}
                className={cn(
                  "px-2 py-1.5 transition-colors font-medium",
                  thumbSize === size ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                )}
              >
                {size === "sm" ? "S" : size === "md" ? "M" : "L"}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-border overflow-hidden">
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-1.5 transition-colors",
                viewMode === "grid" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("masonry")}
              className={cn(
                "p-1.5 transition-colors",
                viewMode === "masonry" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Back button when inside a subfolder */}
      {breadcrumb.length > 1 && (
        <button
          onClick={() => navigateToBreadcrumb(breadcrumb.length - 2)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {breadcrumb[breadcrumb.length - 2].name}
        </button>
      )}

      {/* New folder inline form */}
      {showNewFolder && (
        <div className="mb-4 flex items-center gap-2">
          <FolderPlus className="w-4 h-4 text-primary shrink-0" />
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
            placeholder="Folder name…"
            className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            autoFocus
          />
          <Button size="sm" onClick={handleCreateFolder} disabled={creatingFolder || !newFolderName.trim()} className="gap-1.5">
            {creatingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Create
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setShowNewFolder(false); setNewFolderName(""); }}>
            Cancel
          </Button>
        </div>
      )}

      {showFolderPicker && (
        <div className="mb-4 border border-border rounded-xl p-4 bg-card">
          <h4 className="text-sm font-semibold mb-3">Choose a different folder</h4>
          {loadingFolders ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading folders…
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1">
              {folders.map(f => (
                <button
                  key={f.id}
                  onClick={() => selectFolder(f)}
                  className={cn(
                    "w-full text-left px-3 py-2 rounded-lg hover:bg-muted transition-colors text-sm flex items-center gap-2",
                    f.id === rootFolderId && "bg-primary/10"
                  )}
                >
                  <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{f.name}</span>
                  {f.id === rootFolderId && <Check className="w-4 h-4 text-primary ml-auto" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subfolders grid */}
      {subfolders.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-6">
          {subfolders.map((sf) => (
            <button
              key={sf.id}
              onClick={() => navigateToFolder(sf)}
              className="group relative overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all text-center aspect-square"
            >
              {sf.thumbnailUrl ? (
                <img src={sf.thumbnailUrl} alt={sf.name} className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
              ) : (
                <div className="absolute inset-0 bg-primary/10 flex items-center justify-center">
                  <FolderOpen className="w-8 h-8 text-primary" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-3 flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-white/80 shrink-0" />
                <span className="text-sm font-medium text-white truncate">{sf.name}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {subfolders.length === 0 && files.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <Images className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No images or folders found here.</p>
        </div>
      )}

      {files.length > 0 && (
        <>
          {/* Selection bar */}
          <div className="flex items-center gap-3 mb-3">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={selectedFiles.size === files.length ? clearSelection : selectAllFiles}
            >
              {selectedFiles.size === files.length ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
              {selectedFiles.size === files.length ? "Deselect All" : "Select All"}
            </Button>
            {selectedFiles.size > 0 && (
              <>
                <span className="text-xs text-muted-foreground">{selectedFiles.size} selected</span>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={handleDeleteSelected}
                  disabled={deleting}
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  Delete
                </Button>
              </>
            )}
          </div>

          <div className={cn(
            viewMode === "grid"
              ? cn(
                  "grid gap-3",
                  thumbSize === "sm" ? "grid-cols-3 sm:grid-cols-5 md:grid-cols-6" :
                  thumbSize === "lg" ? "grid-cols-1 sm:grid-cols-2" :
                  "grid-cols-2 sm:grid-cols-3"
                )
              : cn(
                  "gap-3 space-y-3",
                  thumbSize === "sm" ? "columns-3 sm:columns-5" :
                  thumbSize === "lg" ? "columns-1 sm:columns-2" :
                  "columns-2 sm:columns-3"
                )
          )}>
            {files.map((img) => (
              <div
                key={img.id}
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-border/50 bg-muted cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5",
                  viewMode === "grid" ? "aspect-square" : "break-inside-avoid",
                  selectedFiles.has(img.id) && "ring-2 ring-primary"
                )}
                onClick={() => setSelectedFile(img)}
              >
                <img
                  src={img.thumbnailUrl || ""}
                  alt={img.name}
                  className={cn(
                    "w-full object-cover transition-transform duration-300 group-hover:scale-105",
                    viewMode === "grid" ? "h-full" : "h-auto"
                  )}
                  loading="lazy"
                />
                {/* Selection checkbox */}
                <button
                  onClick={(e) => { e.stopPropagation(); toggleFileSelection(img.id); }}
                  className={cn(
                    "absolute top-2 left-2 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all",
                    selectedFiles.has(img.id)
                      ? "bg-primary border-primary text-primary-foreground"
                      : "border-white/70 bg-black/30 text-transparent opacity-0 group-hover:opacity-100"
                  )}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                    <p className="text-white text-sm font-medium truncate">{img.name}</p>
                    <div className="flex gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleFavorite(img.id); }}
                        className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
                      >
                        <Heart className={cn("w-4 h-4", favorites.has(img.id) ? "fill-red-500 text-red-500" : "text-white")} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDownload(img); }}
                        className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
                      >
                        <Download className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  </div>
                </div>
                {favorites.has(img.id) && (
                  <div className="absolute top-2 right-2">
                    <Heart className="w-4 h-4 fill-red-500 text-red-500 drop-shadow" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {nextPageToken && (
            <div className="text-center mt-6">
              <Button
                variant="outline"
                onClick={() => {
                  setLoadingMore(true);
                  loadContents(currentFolderId!, nextPageToken);
                }}
                disabled={loadingMore}
                className="gap-2"
              >
                {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
                Load More
              </Button>
            </div>
          )}
        </>
      )}

      {/* Lightbox */}
      {selectedFile && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setSelectedFile(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <img
              src={selectedFile.thumbnailUrl?.replace("=s800", "=s1600") || ""}
              alt={selectedFile.name}
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
            />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => toggleFavorite(selectedFile.id)}
                className="gap-1.5"
              >
                <Heart className={cn("w-4 h-4", favorites.has(selectedFile.id) ? "fill-red-500 text-red-500" : "")} />
                {favorites.has(selectedFile.id) ? "Favorited" : "Favorite"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleDownload(selectedFile)}
                className="gap-1.5"
              >
                <Download className="w-4 h-4" /> Download
              </Button>
            </div>
            <button
              className="absolute top-2 right-2 text-white/80 hover:text-white text-2xl leading-none p-2"
              onClick={() => setSelectedFile(null)}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GallerySection;
